import { BUILDING_TYPES, getCountryById, getPlotIncome } from "./worldData.js";

const WORLD_TOPO_URLS = [
  "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json",
  "https://unpkg.com/world-atlas@2/countries-110m.json",
  "https://fastly.jsdelivr.net/npm/world-atlas@2/countries-110m.json"
];

// مسارات احتياطية فورية حتى لا تبقى الخريطة فارغة إذا تعذر التحميل الخارجي
const FALLBACK_CONTINENTS = [
  "M95,112 L255,86 L342,126 L285,186 L232,248 L184,268 L135,204 Z", // أمريكا الشمالية
  "M258,292 L352,306 L396,374 L334,478 L288,438 L266,348 Z", // أمريكا الجنوبية
  "M468,112 L596,94 L624,158 L566,206 L474,196 Z", // أوروبا
  "M464,226 L618,226 L682,276 L624,352 L596,452 L534,452 L472,326 Z", // أفريقيا
  "M616,104 L894,92 L944,184 L892,296 L776,328 L674,264 L624,194 Z", // آسيا
  "M802,374 L928,374 L948,448 L820,458 Z" // أستراليا
];

let cachedGeoPaths = null;
let geoLoadPromise = null;
let mapSourceMode = "fallback"; // "fallback" | "loading" | "world-atlas"

function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function projectLonLat(lon, lat) {
  const clampedLat = Math.max(-72, Math.min(84, lat));
  const x = ((lon + 180) / 360) * 1000;
  const latRad = (clampedLat * Math.PI) / 180;
  const merc = Math.log(Math.tan(Math.PI / 4 + latRad / 2));
  const maxMerc = Math.log(Math.tan(Math.PI / 4 + (84 * Math.PI) / 360));
  const minMerc = Math.log(Math.tan(Math.PI / 4 + (-72 * Math.PI) / 360));
  const y = 475 - ((merc - minMerc) / (maxMerc - minMerc)) * 450;
  return [x, y];
}

function decodeArcs(topology) {
  const { scale = [1, 1], translate = [0, 0], arcs = [] } = topology.transform || {};
  return arcs.map((arc) => {
    let x = 0;
    let y = 0;
    return arc.map(([dx, dy]) => {
      x += dx;
      y += dy;
      const lon = x * scale[0] + translate[0];
      const lat = y * scale[1] + translate[1];
      return projectLonLat(lon, lat);
    });
  });
}

function ringToPath(ring, decodedArcs) {
  const pts = [];
  for (const arcIdx of ring) {
    const reverse = arcIdx < 0;
    const idx = reverse ? ~arcIdx : arcIdx;
    const coords = decodedArcs[idx] || [];
    const ordered = reverse ? [...coords].reverse() : coords;
    for (let i = 0; i < ordered.length; i += 1) {
      const pt = ordered[i];
      if (pts.length && pts[pts.length - 1][0] === pt[0] && pts[pts.length - 1][1] === pt[1]) continue;
      pts.push(pt);
    }
  }
  if (!pts.length) return "";
  return (
    pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ") + " Z"
  );
}

function geometryToPaths(geom, decodedArcs) {
  if (!geom) return [];
  if (geom.type === "Polygon") {
    return (geom.arcs || []).map((ring) => ringToPath(ring, decodedArcs)).filter(Boolean);
  }
  if (geom.type === "MultiPolygon") {
    const out = [];
    for (const poly of geom.arcs || []) {
      for (const ring of poly || []) {
        const d = ringToPath(ring, decodedArcs);
        if (d) out.push(d);
      }
    }
    return out;
  }
  return [];
}

function updateMapBadgeDom() {
  const badge = document.getElementById("mapAtlasStatusBadge");
  if (!badge) return;
  if (mapSourceMode === "world-atlas") {
    badge.textContent = "Atlas HD";
  } else if (mapSourceMode === "loading") {
    badge.textContent = "Loading Atlas...";
  } else {
    badge.textContent = "Fallback Map";
  }
}

async function ensureWorldGeoLoaded(forceRetry = false) {
  if (cachedGeoPaths && !forceRetry) return cachedGeoPaths;
  if (geoLoadPromise && !forceRetry) return geoLoadPromise;

  mapSourceMode = "loading";
  updateMapBadgeDom();

  geoLoadPromise = (async () => {
    for (const url of WORLD_TOPO_URLS) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 6000);
        const res = await fetch(url, { mode: "cors", signal: controller.signal });
        clearTimeout(timer);
        if (!res.ok) continue;

        const topo = await res.json();
        const countriesObj = topo?.objects?.countries;
        if (!countriesObj?.geometries) continue;

        const decodedArcs = decodeArcs(topo);
        const paths = [];
        for (const geom of countriesObj.geometries) {
          if (String(geom.id) === "010") continue;
          const ds = geometryToPaths(geom, decodedArcs);
          for (const d of ds) paths.push(d);
        }

        if (paths.length > 20) {
          cachedGeoPaths = paths;
          mapSourceMode = "world-atlas";
          updateMapBadgeDom();
          return paths;
        }
      } catch {
        // جرّب المصدر التالي
      }
    }

    mapSourceMode = "fallback";
    updateMapBadgeDom();
    return null;
  })();

  return geoLoadPromise;
}

function scheduleMapHydration() {
  if (cachedGeoPaths) {
    mapSourceMode = "world-atlas";
    return;
  }
  ensureWorldGeoLoaded().then((paths) => {
    if (!paths) return;
    const layer = document.getElementById("realWorldCountriesLayer");
    if (!layer) return;
    layer.innerHTML = paths.map((d) => `<path d="${d}" />`).join("");
  });
}

function getCountryTint(cs = {}, isSelected = false, isHome = false, userId = "player") {
  if (cs.war) return "#ef4444";
  if (cs.allied) return "#10b981";
  if (isSelected) return "#fde68a";
  if (isHome) return "#d4af37";
  const ownedCount = (cs.plots || []).filter(
    (p) => p.ownerId === userId || p.ownerId === "player" || p.annexedByCountryId
  ).length;
  if (ownedCount > 0) return "#c9a227";
  return "#cbd5e1";
}

export function renderWorldMapSection({
  lang,
  t,
  countries,
  worldState,
  selectedCountryId,
  homeCountryId = "EG",
  searchQuery = "",
  continentFilter = "all",
  zoom = 1,
  userId = "player",
  isOwner = false
}) {
  const isAr = lang === "ar";
  const q = String(searchQuery || "").trim().toLowerCase();

  const filtered = countries.filter((c) => {
    const matchCont = continentFilter === "all" || c.continent === continentFilter;
    if (!matchCont) return false;
    if (!q) return true;
    const name = (isAr ? c.nameAr : c.nameEn).toLowerCase();
    return name.includes(q) || c.id.toLowerCase().includes(q);
  });

  const selected = getCountryById(selectedCountryId);
  const selectedState = worldState?.[selected.id] || { plots: [], tension: selected.tension };

  const nodesSvg = filtered
    .map((c) => {
      const cs = worldState?.[c.id] || {};
      const isSelected = c.id === selected.id;
      const isHome = c.id === homeCountryId;
      const fill = getCountryTint(cs, isSelected, isHome, userId);
      const r = isSelected ? 7.8 : isHome ? 6.6 : 3.9;
      const label = esc(isAr ? c.nameAr : c.nameEn);
      const showLabel = isSelected || isHome || filtered.length <= 28 || c.gdp.endsWith("T");

      return `
        <g class="map-node" data-country-id="${esc(c.id)}" style="cursor:pointer">
          ${isSelected ? `<circle cx="${c.x}" cy="${c.y}" r="14" fill="none" stroke="#fde68a" stroke-width="1.8" opacity="0.95" />` : ""}
          ${cs.war ? `<circle cx="${c.x}" cy="${c.y}" r="11.5" fill="none" stroke="#ef4444" stroke-width="1.6" opacity="0.9" />` : ""}
          <circle cx="${c.x}" cy="${c.y}" r="${r}" fill="${fill}" stroke="#05070b" stroke-width="1.2" />
          ${
            showLabel
              ? `<text x="${c.x}" y="${c.y - 9.5}" text-anchor="middle" fill="#f8fafc" font-size="9" font-weight="${isSelected || isHome ? "700" : "600"}" paint-order="stroke" stroke="#05070b" stroke-width="3.2">${label}</text>`
              : ""
          }
        </g>
      `;
    })
    .join("");

  const continents = [
    ["all", isAr ? "كل العالم" : "World"],
    ["mena", isAr ? "الشرق الأوسط وشمال أفريقيا" : "MENA"],
    ["eu", isAr ? "أوروبا" : "Europe"],
    ["asia", isAr ? "آسيا" : "Asia"],
    ["na", isAr ? "أمريكا الشمالية" : "N. America"],
    ["sa", isAr ? "أمريكا الجنوبية" : "S. America"],
    ["af", isAr ? "أفريقيا" : "Africa"],
    ["oc", isAr ? "أوقيانوسيا" : "Oceania"]
  ];

  const continentButtons = continents
    .map(
      ([id, label]) =>
        `<button type="button" class="alt ${continentFilter === id ? "active" : ""}" data-continent="${id}">${label}</button>`
    )
    .join("");

  const selectedPlots = selectedState.plots || [];
  const ownedPlotsCount = selectedPlots.filter(
    (p) => p.ownerId === userId || p.ownerId === "player" || isOwner
  ).length;
  const annexedCount = Number(selectedState.annexedPlotsCount || 0);

  scheduleMapHydration();

  const pathsToRender = cachedGeoPaths || FALLBACK_CONTINENTS;
  const initialPathsMarkup = pathsToRender.map((d) => `<path d="${d}" />`).join("");
  const badgeLabel =
    mapSourceMode === "world-atlas"
      ? "Atlas HD"
      : mapSourceMode === "loading"
        ? "Loading Atlas..."
        : "Fallback Map";

  return `
    <div class="box">
      <div class="bar">
        <div>
          <h2>${esc(t.worldMap)} <span id="mapAtlasStatusBadge" class="badge-owner">${badgeLabel}</span></h2>
          <div style="font-size:12px;color:var(--text-muted)">${esc(t.crossBorderNote)} (${countries.length} ${isAr ? "دولة/إقليم" : "territories"})</div>
        </div>
        <div class="row">
          <input id="mapSearchInput" type="search" value="${esc(searchQuery)}" placeholder="${esc(t.searchCountry)}" style="min-width:190px;margin:0" />
          <button type="button" class="alt" data-zoom="out">-</button>
          <span class="badge-owner">${Math.round(zoom * 100)}%</span>
          <button type="button" class="alt" data-zoom="in">+</button>
          <button type="button" class="alt" data-zoom="reset">100%</button>
        </div>
      </div>

      <div class="row" style="margin:10px 0">
        ${continentButtons}
      </div>

      <div class="map-frame">
        <svg viewBox="0 0 1000 500" style="width:${Math.round(zoom * 100)}%;min-width:100%;display:block;height:auto">
          <defs>
            <pattern id="gridPattern" width="50" height="50" patternUnits="userSpaceOnUse">
              <path d="M 50 0 L 0 0 0 50" fill="none" stroke="rgba(212,175,55,0.06)" stroke-width="1" />
            </pattern>
            <linearGradient id="oceanGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#04060a" />
              <stop offset="55%" stop-color="#070c14" />
              <stop offset="100%" stop-color="#04060a" />
            </linearGradient>
          </defs>

          <rect width="1000" height="500" fill="url(#oceanGrad)" />
          <rect width="1000" height="500" fill="url(#gridPattern)" />

          <g id="realWorldCountriesLayer" fill="#131b28" stroke="rgba(212,175,55,0.45)" stroke-width="0.9" stroke-linejoin="round">
            ${initialPathsMarkup}
          </g>

          ${nodesSvg}
        </svg>
      </div>

      <div class="row" style="margin-top:10px;font-size:12px;color:var(--text-muted)">
        <span><strong style="color:#fde68a">●</strong> ${isAr ? "الدولة المختارة" : "Selected"}</span>
        <span><strong style="color:#d4af37">●</strong> ${isAr ? "مقر الإمبراطورية" : "Home"}</span>
        <span><strong style="color:#10b981">●</strong> ${isAr ? "حليف" : "Allied"}</span>
        <span><strong style="color:#ef4444">●</strong> ${isAr ? "حالة حرب" : "At War"}</span>
      </div>
    </div>

    <div class="box">
      <div class="bar">
        <div>
          <h3>${selected.flag} ${esc(isAr ? selected.nameAr : selected.nameEn)} <span class="badge-owner">${selected.id}</span></h3>
          <div style="font-size:12px;color:var(--text-muted)">${esc(isAr ? selected.descAr : selected.descEn)}</div>
        </div>
        <div class="row">
          <button type="button" class="emerald" data-action="set-home" data-country="${selected.id}">${isAr ? "تعيين كمقر" : "Set Home"}</button>
          <button type="button" class="alt" data-action="toggle-alliance" data-country="${selected.id}">${selectedState.allied ? (isAr ? "فسخ التحالف" : "Break Pact") : esc(t.allianceBtn)}</button>
          <button type="button" class="danger" data-action="open-war" data-country="${selected.id}">${esc(t.declareWar)}</button>
        </div>
      </div>

      <div class="grid" style="margin-top:10px">
        <div class="stat"><div>${isAr ? "العاصمة" : "Capital"}</div><strong>${esc(isAr ? selected.capitalAr : selected.capitalEn)}</strong></div>
        <div class="stat"><div>GDP</div><strong>${esc(selected.gdp)}</strong></div>
        <div class="stat"><div>${isAr ? "القوة العسكرية" : "Military"}</div><strong>${Number(selected.military).toLocaleString()}</strong></div>
        <div class="stat"><div>${isAr ? "التوتر" : "Tension"}</div><strong>${Number(selectedState.tension ?? selected.tension)}%</strong></div>
        <div class="stat"><div>${isAr ? "أراضيك هنا" : "Your Plots"}</div><strong>${ownedPlotsCount}/${selectedPlots.length}</strong></div>
        <div class="stat"><div>${isAr ? "ضم سيادي للدولة" : "Annexed"}</div><strong>${annexedCount}</strong></div>
      </div>
    </div>
  `;
}

export function renderCompoundSection({
  lang,
  t,
  countryId,
  worldState,
  selectedPlotIndex = 0,
  userId = "player",
  isOwner = false
}) {
  const isAr = lang === "ar";
  const country = getCountryById(countryId);
  const cs = worldState?.[country.id] || { plots: [] };
  const plots = cs.plots || [];
  const activePlot = plots[selectedPlotIndex] || plots[0] || null;

  const cards = plots
    .map((plot, idx) => {
      const ownedByPlayer = plot.ownerId === userId || plot.ownerId === "player" || isOwner;
      const annexed = Boolean(plot.annexedByCountryId);
      const b = BUILDING_TYPES.find((item) => item.id === (plot.buildingId || plot.suggestedType)) || BUILDING_TYPES[0];
      const income = getPlotIncome(plot);
      const statusLabel = annexed
        ? isAr ? `مضمومة (${plot.annexedByCountryId})` : `Annexed (${plot.annexedByCountryId})`
        : ownedByPlayer
          ? isAr ? "ملكك" : "Owned"
          : plot.ownerId
            ? isAr ? "مملوكة لكتلة" : "Bloc Owned"
            : isAr ? "متاحة للشراء" : "Available";

      return `
        <div class="stat plot-card ${idx === selectedPlotIndex ? "selected" : ""}" data-plot-index="${idx}" style="cursor:pointer">
          <div class="bar">
            <strong>#${idx + 1}</strong>
            <span class="badge-owner">${esc(statusLabel)}</span>
          </div>
          <div style="color:var(--text-main);font-weight:600">${esc(isAr ? b.nameAr : b.nameEn)} ${plot.level ? `Lv.${plot.level}` : ""}</div>
          <div>${isAr ? "السعر" : "Price"}: $${Number(plot.price || 0).toLocaleString()}</div>
          <div>${isAr ? "الدخل" : "Income"}: $${income.toLocaleString()}/cycle</div>
        </div>
      `;
    })
    .join("");

  return `
    <div class="box">
      <div class="bar">
        <div>
          <h2>${country.flag} ${esc(isAr ? country.nameAr : country.nameEn)} — ${esc(t.parcelMap)}</h2>
          <div style="font-size:12px;color:var(--text-muted)">${esc(t.crossBorderNote)}</div>
        </div>
        <button type="button" class="alt" data-action="back-to-map">${esc(t.backToWorld)}</button>
      </div>

      <div class="grid" style="margin-top:12px">
        ${cards}
      </div>

      ${
        activePlot
          ? `
        <div class="box" style="margin-top:12px;background:rgba(9,12,18,0.92)">
          <div class="bar">
            <div>
              <h3>${isAr ? `إدارة القطعة #${activePlot.index + 1}` : `Manage Plot #${activePlot.index + 1}`}</h3>
              <div style="font-size:12px;color:var(--text-muted)">${isAr ? "يمكنك شراؤها باسمك أو جعل الدولة تشتريها وتضمها لأرضها." : "Buy for yourself or let the state purchase and annex it."}</div>
            </div>
            <div class="row">
              <button type="button" data-action="buy-plot" data-country="${country.id}" data-plot="${activePlot.index}">${esc(t.buyLand)}</button>
              <button type="button" class="emerald" data-action="annex-plot" data-country="${country.id}" data-plot="${activePlot.index}">${isAr ? "ضم للدولة" : "Annex to State"}</button>
              <button type="button" class="alt" data-action="upgrade-plot" data-country="${country.id}" data-plot="${activePlot.index}">${isAr ? "بناء / ترقية" : "Build / Upgrade"}</button>
            </div>
          </div>
        </div>
      `
          : ""
      }
    </div>
  `;
}
