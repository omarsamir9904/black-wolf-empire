import { BUILDING_TYPES, getCountryById, getPlotIncome } from "./worldData.js";

function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getCountryTint(cs = {}, isSelected = false, isHome = false) {
  if (cs.war) return "#c81e32";
  if (cs.allied) return "#16a34a";
  if (isSelected) return "#f3d37a";
  if (isHome) return "#d4af37";
  const ownedCount = (cs.plots || []).filter((p) => p.ownerId === "player" || p.annexedByCountryId).length;
  if (ownedCount > 0) return "#c29b2c";
  return "#475569";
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
      const fill = getCountryTint(cs, isSelected, isHome);
      const r = isSelected ? 8.5 : isHome ? 7.2 : 5.2;
      const label = esc(isAr ? c.nameAr : c.nameEn);
      const showLabel = isSelected || isHome || filtered.length <= 32 || c.gdp.endsWith("T");

      return `
        <g class="map-node" data-country-id="${esc(c.id)}" style="cursor:pointer">
          ${isSelected ? `<circle cx="${c.x}" cy="${c.y}" r="14" fill="none" stroke="#f3d37a" stroke-width="1.5" opacity="0.85" />` : ""}
          ${cs.war ? `<circle cx="${c.x}" cy="${c.y}" r="12" fill="none" stroke="#ef4444" stroke-width="1.5" opacity="0.9" />` : ""}
          <circle cx="${c.x}" cy="${c.y}" r="${r}" fill="${fill}" stroke="#07090d" stroke-width="1.5" />
          ${
            showLabel
              ? `<text x="${c.x}" y="${c.y - 10}" text-anchor="middle" fill="#f8fafc" font-size="9.5" font-weight="${isSelected || isHome ? "700" : "500"}" paint-order="stroke" stroke="#07090d" stroke-width="3">${label}</text>`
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
  const ownedPlotsCount = selectedPlots.filter((p) => p.ownerId === userId || p.ownerId === "player").length;
  const annexedCount = Number(selectedState.annexedPlotsCount || 0);

  return `
    <div class="box">
      <div class="bar">
        <div>
          <h2>${esc(t.worldMap)}</h2>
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
              <path d="M 50 0 L 0 0 0 50" fill="none" stroke="rgba(212,175,55,0.07)" stroke-width="1" />
            </pattern>
          </defs>
          <rect width="1000" height="500" fill="#070d16" />
          <rect width="1000" height="500" fill="url(#gridPattern)" />
          <ellipse cx="215" cy="215" rx="115" ry="95" fill="rgba(148,163,184,0.06)" />
          <ellipse cx="325" cy="365" rx="70" ry="95" fill="rgba(148,163,184,0.06)" />
          <ellipse cx="535" cy="185" rx="95" ry="65" fill="rgba(148,163,184,0.06)" />
          <ellipse cx="565" cy="315" rx="95" ry="110" fill="rgba(148,163,184,0.06)" />
          <ellipse cx="765" cy="235" rx="150" ry="95" fill="rgba(148,163,184,0.06)" />
          <ellipse cx="865" cy="400" rx="58" ry="42" fill="rgba(148,163,184,0.06)" />
          ${nodesSvg}
        </svg>
      </div>

      <div class="row" style="margin-top:10px;font-size:12px;color:var(--text-muted)">
        <span><strong style="color:#f3d37a">●</strong> ${isAr ? "الدولة المختارة" : "Selected"}</span>
        <span><strong style="color:#d4af37">●</strong> ${isAr ? "مقر الإمبراطورية" : "Home"}</span>
        <span><strong style="color:#16a34a">●</strong> ${isAr ? "حليف" : "Allied"}</span>
        <span><strong style="color:#c81e32">●</strong> ${isAr ? "حالة حرب" : "At War"}</span>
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
        <div class="box" style="margin-top:12px;background:rgba(9,12,18,0.9)">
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
