import { BUILDING_TYPES, getCountryById, getPlotIncome } from "./worldData.js";
import { SHAPES, MAP_W, MAP_H } from "./worldGeo.js";

export function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// صورة العلم (ويندوز لا يعرض إيموجي الأعلام)
export function flag(id) {
  return `<img class="flag" src="https://flagcdn.com/${id.toLowerCase()}.svg" alt="${id}" onerror="this.replaceWith(this.alt)">`;
}

const view = { x: 0, y: 0, w: MAP_W, h: MAP_H };
let aspect = MAP_H / MAP_W; // نسبة ارتفاع العنصر لعرضه على الشاشة
let fitted = false;

// أبعد تكبير: العالم كله ظاهر في العنصر
const maxWidth = () => Math.max(MAP_W, MAP_H / aspect);
// لو الخريطة أصغر من الإطار نوسّطها، غير ذلك نمنع الخروج منها
const clampAxis = (pos, size, total) => (size >= total ? (total - size) / 2 : Math.max(0, Math.min(total - size, pos)));

function clampView() {
  view.w = Math.max(40, Math.min(maxWidth(), view.w));
  view.h = view.w * aspect;
  view.x = clampAxis(view.x, view.w, MAP_W);
  view.y = clampAxis(view.y, view.h, MAP_H);
}

function applyView() {
  clampView();
  const svg = document.getElementById("worldSvg");
  if (!svg) return;
  svg.setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`);
  // --k = وحدات الخريطة لكل بكسل، لتثبيت حجم الخطوط
  const k = view.w / (svg.clientWidth || MAP_W);
  svg.style.setProperty("--k", k);
  // اسم الدولة يظهر فقط عندما تتسع له مساحتها على الشاشة
  svg.querySelectorAll(".labels text").forEach((el) => {
    el.style.display = el.dataset.keep || Number(el.dataset.a) / (k * k) > 1600 ? "" : "none";
  });
}

export function zoomMap(factor, cx = view.x + view.w / 2, cy = view.y + view.h / 2) {
  const w = Math.max(40, Math.min(maxWidth(), view.w / factor));
  const ratio = w / view.w;
  view.x = cx - (cx - view.x) * ratio;
  view.y = cy - (cy - view.y) * ratio;
  view.w = w;
  applyView();
}

export function resetMap() {
  fitted = false;
  fit();
  applyView();
}

// العرض الأول: على الشاشات الطولية نملأ الارتفاع ونبدأ من منطقة الشرق الأوسط
function fit() {
  const svg = document.getElementById("worldSvg");
  if (!svg || !svg.clientWidth) return;
  aspect = svg.clientHeight / svg.clientWidth;
  if (!fitted) {
    view.w = Math.min(MAP_W, MAP_H / aspect);
    view.x = (view.w < MAP_W ? SHAPES.EG.x : MAP_W / 2) - view.w / 2;
    view.y = 0;
    fitted = true;
  }
  applyView();
}

export function focusCountry(id) {
  const s = SHAPES[id];
  if (!s) return;
  view.w = Math.max(110, Math.min(MAP_W, Math.max(s.box[2], s.box[3] / aspect) * 2.5));
  view.x = s.x - view.w / 2;
  view.y = s.y - (view.w * aspect) / 2;
  applyView();
}

function countryClass(id, cs, opts) {
  const cls = ["country"];
  const mine = (cs.plots || []).some((p) => p.ownerId === opts.userId || p.ownerId === "player");
  if (cs.war) cls.push("war");
  else if (cs.allied) cls.push("allied");
  else if (cs.sanctioned) cls.push("sanctioned");
  else if (mine) cls.push("mine");
  if (id === opts.homeCountryId) cls.push("home");
  if (id === opts.selectedCountryId) cls.push("selected");
  return cls.join(" ");
}

export function renderWorldMap(opts) {
  const { lang, t, countries, worldState, selectedCountryId, searchQuery } = opts;
  const isAr = lang === "ar";
  const names = (c) => (isAr ? c.nameAr : c.nameEn);

  const paths = countries
    .map((c) => {
      const s = SHAPES[c.id];
      if (!s) return "";
      const title = `<title>${esc(names(c))}</title>`;
      const cls = countryClass(c.id, worldState[c.id] || {}, opts);
      // الدول الصغيرة جدًا لها نقطة حتى يمكن الضغط عليها
      const dot = s.a < 4 ? `<circle cx="${s.x}" cy="${s.y}" />` : "";
      return `<g class="${cls}" data-country-id="${c.id}"><path d="${s.d}" />${dot}${title}</g>`;
    })
    .join("");

  const labels = countries
    .filter((c) => SHAPES[c.id])
    .map((c) => {
      const s = SHAPES[c.id];
      const keep = c.id === selectedCountryId || c.id === opts.homeCountryId ? 'data-keep="1"' : "";
      return `<text x="${s.x}" y="${s.y}" data-a="${s.a}" ${keep}>${esc(names(c))}</text>`;
    })
    .join("");

  return `
    <div class="map-box">
      <div class="map-tools">
        <input id="mapSearchInput" type="search" autocomplete="off" value="${esc(searchQuery)}" placeholder="${esc(t.searchCountry)}" />
        <button type="button" data-zoom="in" aria-label="+">+</button>
        <button type="button" data-zoom="out" aria-label="-">−</button>
        <button type="button" data-zoom="reset" aria-label="reset">⟲</button>
      </div>
      <div id="searchResults">${renderSearchResults(opts)}</div>
      <svg id="worldSvg" viewBox="${view.x} ${view.y} ${view.w} ${view.h}">
        <rect x="-${MAP_W}" y="-${MAP_H}" width="${MAP_W * 3}" height="${MAP_H * 3}" class="ocean" />
        ${paths}
        <g class="labels">${labels}</g>
      </svg>
      <div class="legend">
        <span class="l-home">${isAr ? "مقرك" : "Home"}</span>
        <span class="l-mine">${isAr ? "أراضيك" : "Your land"}</span>
        <span class="l-allied">${isAr ? "حليف" : "Allied"}</span>
        <span class="l-war">${isAr ? "حرب" : "War"}</span>
        <span class="l-sanctioned">${isAr ? "عقوبات" : "Sanctioned"}</span>
      </div>
    </div>`;
}

export function renderSearchResults({ lang, countries, searchQuery }) {
  const q = String(searchQuery || "").trim().toLowerCase();
  if (!q) return "";
  return countries
    .filter((c) => `${c.nameAr} ${c.nameEn}`.toLowerCase().includes(q) || c.id.toLowerCase() === q)
    .slice(0, 8)
    .map((c) => `<button type="button" class="alt" data-find="${c.id}">${flag(c.id)} ${esc(lang === "ar" ? c.nameAr : c.nameEn)}</button>`)
    .join("");
}

// السحب والتكبير بالماوس واللمس. onSelect يُستدعى عند الضغط على دولة.
export function attachMap(onSelect) {
  const svg = document.getElementById("worldSvg");
  if (!svg) return;
  fit();
  window.onresize = fit;
  const pointers = new Map();
  let moved = 0;
  let downTarget = null;

  const toMap = (x, y) => {
    const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM().inverse());
    return [p.x, p.y];
  };
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };

  svg.addEventListener("wheel", (e) => {
    e.preventDefault();
    zoomMap(e.deltaY < 0 ? 1.25 : 0.8, ...toMap(e.clientX, e.clientY));
  }, { passive: false });

  svg.addEventListener("pointerdown", (e) => {
    if (!pointers.size) {
      moved = 0;
      downTarget = e.target.closest("[data-country-id]");
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    svg.setPointerCapture(e.pointerId);
  });

  svg.addEventListener("pointermove", (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const before = pointers.size === 2 ? spread() : null;
    const from = toMap(prev.x, prev.y);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved += Math.abs(e.clientX - prev.x) + Math.abs(e.clientY - prev.y);
    if (before) {
      const after = spread();
      moved += 10;
      zoomMap(after.d / (before.d || after.d), ...toMap(after.x, after.y));
    } else if (pointers.size === 1) {
      const to = toMap(e.clientX, e.clientY);
      view.x -= to[0] - from[0];
      view.y -= to[1] - from[1];
      applyView();
    }
  });

  const end = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    if (e.type === "pointerup" && !pointers.size && moved < 8 && downTarget) {
      onSelect(downTarget.getAttribute("data-country-id"));
    }
  };
  svg.addEventListener("pointerup", end);
  svg.addEventListener("pointercancel", end);
}

export function renderCountryCard({ lang, t, countryId, worldState, userId }) {
  const isAr = lang === "ar";
  const c = getCountryById(countryId);
  const cs = worldState[c.id] || { plots: [] };
  const plots = cs.plots || [];
  const mine = plots.filter((p) => p.ownerId === userId || p.ownerId === "player").length;
  const stat = (label, value) => `<div class="stat"><div>${label}</div><strong>${value}</strong></div>`;
  return `
    <div class="box country-card">
      <div class="bar">
        <div>
          <h2>${flag(c.id)} ${esc(isAr ? c.nameAr : c.nameEn)}</h2>
          <div class="muted">${esc(isAr ? c.descAr : c.descEn)}</div>
        </div>
        <div class="row">
          <button type="button" data-tab="parcelMap">${esc(t.enterCountry)}</button>
          <button type="button" class="emerald" data-action="set-home">${isAr ? "تعيين كمقر" : "Set Home"}</button>
          <button type="button" class="alt" data-action="toggle-alliance">${cs.allied ? (isAr ? "فسخ التحالف" : "Break Pact") : esc(t.allianceBtn)}</button>
          <button type="button" class="danger" data-tab="wars">${esc(t.declareWar)}</button>
        </div>
      </div>
      <div class="grid">
        ${stat(isAr ? "العاصمة" : "Capital", esc(isAr ? c.capitalAr : c.capitalEn))}
        ${stat("GDP", esc(c.gdp))}
        ${stat(isAr ? "القوة العسكرية" : "Military", Number(c.military).toLocaleString("en-US"))}
        ${stat(isAr ? "التوتر" : "Tension", `${Number(cs.tension ?? c.tension)}%`)}
        ${stat(isAr ? "أراضيك هنا" : "Your plots", `${mine}/${plots.length}`)}
        ${stat(isAr ? "التحالف" : "Bloc", esc(isAr ? c.allianceAr : c.allianceEn))}
      </div>
    </div>`;
}

// ---------- الخريطة الداخلية: تقسيم شكل الدولة إلى قطع ----------
const ZONE_COLORS = ["#2f7d4f", "#2b63a8", "#8a3fa0", "#b5562b", "#1f8a8a", "#a8862b", "#a83a55", "#4d5fb0"];

function seedPoints(shape, count) {
  const ctx = document.createElement("canvas").getContext("2d");
  const path = new Path2D(shape.main);
  const [bx, by, bw, bh] = shape.box;
  const inside = [];
  const step = Math.max(bw, bh) / 60;
  for (let y = by + step / 2; y < by + bh; y += step) {
    for (let x = bx + step / 2; x < bx + bw; x += step) {
      if (ctx.isPointInPath(path, x, y)) inside.push([x, y]);
    }
  }
  if (!inside.length) inside.push([shape.x, shape.y]);
  // اختيار نقاط متباعدة
  const seeds = [inside[Math.floor(inside.length / 2)]];
  const dist = inside.map(() => Infinity);
  while (seeds.length < count) {
    const last = seeds[seeds.length - 1];
    let best = 0;
    inside.forEach((p, i) => {
      dist[i] = Math.min(dist[i], (p[0] - last[0]) ** 2 + (p[1] - last[1]) ** 2);
      if (dist[i] > dist[best]) best = i;
    });
    seeds.push(inside[best]);
  }
  return seeds;
}

function cell(seeds, i, box) {
  const [bx, by, bw, bh] = box;
  let poly = [[bx, by], [bx + bw, by], [bx + bw, by + bh], [bx, by + bh]];
  const [sx, sy] = seeds[i];
  seeds.forEach(([ox, oy], j) => {
    if (j === i || (ox === sx && oy === sy)) return;
    const side = ([x, y]) => (x - (sx + ox) / 2) * (ox - sx) + (y - (sy + oy) / 2) * (oy - sy);
    const out = [];
    poly.forEach((a, k) => {
      const b = poly[(k + 1) % poly.length];
      const da = side(a);
      const db = side(b);
      if (da <= 0) out.push(a);
      if (da * db < 0) {
        const u = da / (da - db);
        out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
      }
    });
    poly = out;
  });
  return poly.map((p) => p.join(",")).join(" ");
}

export function plotStatus(plot, userId, isAr) {
  if (plot.ownerId === userId || plot.ownerId === "player") {
    if (plot.annexedByCountryId) return isAr ? `ملكك (مضمومة ${plot.annexedByCountryId})` : `Yours (annexed ${plot.annexedByCountryId})`;
    return isAr ? "ملكك" : "Owned";
  }
  if (plot.ownerId) return isAr ? "مملوكة لكتلة أخرى" : "Bloc owned";
  return isAr ? "متاحة للشراء" : "Available";
}

export function buildingStage(plot, isAr) {
  const level = Number(plot.level || 0);
  if (!level) return { icon: "🏜️", label: isAr ? "أرض خام" : "Raw land" };
  if (level === 1) return { icon: "🏢", label: isAr ? "مبنى مكتمل" : "Built" };
  return { icon: "🏙️", label: isAr ? "مبنى مطور" : "Developed" };
}

export function renderInternalMap({ lang, countryId, worldState, selectedPlotIndex, userId }) {
  const isAr = lang === "ar";
  const c = getCountryById(countryId);
  const plots = worldState[c.id]?.plots || [];
  const shape = SHAPES[c.id];
  if (!shape || !plots.length) return "";
  const seeds = seedPoints(shape, plots.length);
  const [bx, by, bw, bh] = shape.box;
  const pad = Math.max(bw, bh) * 0.05;
  const unit = Math.max(bw, bh) / 30;

  const zones = plots
    .map((p, i) => {
      const mine = p.ownerId === userId || p.ownerId === "player";
      const cls = [mine ? "mine" : p.ownerId ? "bloc" : "", i === selectedPlotIndex ? "selected" : ""].join(" ");
      return `<polygon class="zone ${cls}" data-plot-index="${i}" points="${cell(seeds, i, shape.box)}" fill="${ZONE_COLORS[i % ZONE_COLORS.length]}" />`;
    })
    .join("");
  const marks = seeds
    .map(([x, y], i) => `<text x="${x}" y="${y}" font-size="${unit}">${plots[i].level ? buildingStage(plots[i], isAr).icon : ""}${i + 1}</text>`)
    .join("");

  return `
    <svg class="internal-map" viewBox="${bx - pad} ${by - pad} ${bw + pad * 2} ${bh + pad * 2}">
      <defs><clipPath id="countryClip"><path d="${shape.main}" /></clipPath></defs>
      <g clip-path="url(#countryClip)">${zones}</g>
      <path class="outline" d="${shape.main}" />
      <g class="marks">${marks}</g>
    </svg>`;
}

export function renderPlotPanel({ lang, t, countryId, worldState, selectedPlotIndex, userId, mode }) {
  const isAr = lang === "ar";
  const plots = worldState[countryId]?.plots || [];
  const plot = plots[selectedPlotIndex] || plots[0];
  if (!plot) return "";
  const money = (n) => `$${Number(n || 0).toLocaleString("en-US")}`;
  const b = BUILDING_TYPES.find((x) => x.id === (plot.buildingId || plot.suggestedType)) || BUILDING_TYPES[0];
  const stage = buildingStage(plot, isAr);
  const mine = plot.ownerId === userId || plot.ownerId === "player";

  const buttons = mode === "build"
    ? `<button type="button" data-action="upgrade-plot" ${mine ? "" : "disabled"}>${plot.level ? (isAr ? "ترقية المبنى" : "Upgrade") : (isAr ? "ابنِ" : "Build")}</button>`
    : `<button type="button" data-action="buy-plot" ${plot.ownerId ? "disabled" : ""}>${esc(t.buyLand)}</button>
       <button type="button" class="emerald" data-action="annex-plot" ${plot.ownerId ? "disabled" : ""}>${isAr ? "ضم للدولة" : "Annex to state"}</button>
       <button type="button" class="alt" data-tab="buildEstate">${esc(t.buildEstate)}</button>`;

  const open = mine ? `<button type="button" class="emerald" data-city="${countryId}#${plot.index}">🏗️ ${isAr ? "ابنِ في القطعة دي" : "Build on this plot"}</button>` : "";

  return `
    <div class="box">
      <div class="bar">
        <h3>${stage.icon} ${isAr ? "القطعة" : "Plot"} #${plot.index + 1} — ${esc(isAr ? b.nameAr : b.nameEn)}</h3>
        <span class="badge-owner">${esc(plotStatus(plot, userId, isAr))}</span>
      </div>
      <div class="grid">
        <div class="stat"><div>${isAr ? "سعر الشراء" : "Price"}</div><strong>${money(plot.price)}</strong></div>
        <div class="stat"><div>${isAr ? "المرحلة" : "Stage"}</div><strong>${stage.label} (Lv.${plot.level || 0})</strong></div>
        <div class="stat"><div>${isAr ? "الدخل الحالي" : "Income"}</div><strong class="green">${money(getPlotIncome(plot))}</strong></div>
      </div>
      <div class="row">${open}${buttons}</div>
    </div>`;
}
