import { BUILDING_TYPES } from "./worldData.js";

const MAP_NODES = [
  { id: "US", x: 145, y: 125, r: 22 },
  { id: "CA", x: 135, y: 80, r: 16 },
  { id: "MX", x: 145, y: 168, r: 12 },
  { id: "BR", x: 245, y: 235, r: 20 },
  { id: "GB", x: 435, y: 98, r: 10 },
  { id: "FR", x: 455, y: 122, r: 11 },
  { id: "DE", x: 482, y: 108, r: 11 },
  { id: "IT", x: 488, y: 136, r: 10 },
  { id: "ES", x: 432, y: 142, r: 10 },
  { id: "TR", x: 545, y: 142, r: 12 },
  { id: "RU", x: 675, y: 88, r: 26 },
  { id: "MA", x: 435, y: 168, r: 10 },
  { id: "EG", x: 538, y: 175, r: 13 },
  { id: "SA", x: 595, y: 186, r: 15 },
  { id: "AE", x: 632, y: 194, r: 10 },
  { id: "QA", x: 618, y: 192, r: 7 },
  { id: "KW", x: 608, y: 180, r: 7 },
  { id: "NG", x: 492, y: 225, r: 12 },
  { id: "ZA", x: 535, y: 300, r: 13 },
  { id: "IN", x: 685, y: 195, r: 17 },
  { id: "CN", x: 755, y: 152, r: 23 },
  { id: "KR", x: 825, y: 154, r: 9 },
  { id: "JP", x: 862, y: 148, r: 11 },
  { id: "SG", x: 768, y: 245, r: 8 },
  { id: "AU", x: 825, y: 298, r: 21 }
];

export function renderWorldAndCompound({
  lang,
  countries,
  selectedCountryId,
  worldState,
  defenseMinister,
  canAppointMinister,
  isOwner,
  notice,
  zoom = 1
}) {
  const isAr = lang === "ar";
  const country = countries.find((c) => c.id === selectedCountryId) || countries[0];
  const cData = worldState[country.id] || { plots: Array.from({ length: 6 }, () => ({ type: null, level: 0 })) };
  const byId = new Map(countries.map((c) => [c.id, c]));

  const svgNodes = MAP_NODES.map((node) => {
    const c = byId.get(node.id);
    if (!c) return "";
    const isSelected = c.id === country.id;
    const ownedCount = (worldState[c.id]?.plots || []).filter((p) => p.type).length;
    const fill = isSelected ? "#f59e0b" : ownedCount > 0 ? "#10b981" : "#334155";
    const stroke = isSelected ? "#fef08a" : "#94a3b8";

    return `
      <g class="map-country" data-cid="${c.id}" style="cursor:pointer;">
        <circle cx="${node.x}" cy="${node.y}" r="${node.r}" fill="${fill}" stroke="${stroke}" stroke-width="${isSelected ? 3 : 1.5}" />
        <text x="${node.x}" y="${node.y + 4}" text-anchor="middle" fill="#fff" font-size="10" font-weight="700">${c.id}</text>
      </g>
    `;
  }).join("");

  const countryChips = countries.map((c) => {
    const active = c.id === country.id ? "active" : "";
    const ownedCount = (worldState[c.id]?.plots || []).filter((p) => p.type).length;
    return `<button class="alt chip ${active}" data-cid="${c.id}">${isAr ? c.nameAr : c.nameEn} (${ownedCount}/6)</button>`;
  }).join("");

  const plotsHtml = cData.plots.map((plot, idx) => {
    const b = plot.type ? BUILDING_TYPES[plot.type] : null;
    return `
      <div class="stat plot-card" data-plot="${idx}" style="cursor:pointer;">
        <div>${isAr ? `قطعة #${idx + 1}` : `Plot #${idx + 1}`}</div>
        <strong>${b ? `${b.icon} ${isAr ? b.ar : b.en} (Lv.${plot.level})` : (isAr ? "أرض متاحة" : "Available")}</strong>
      </div>
    `;
  }).join("");

  const buildingButtons = Object.entries(BUILDING_TYPES).map(([key, b]) =>
    `<button class="alt build-btn" data-btype="${key}">${b.icon} ${isAr ? b.ar : b.en} ($${b.cost.toLocaleString()})</button>`
  ).join("");

  return `
    <div class="box">
      <div class="bar">
        <h3>${isAr ? "خريطة العالم التفاعلية" : "Interactive World Map"}</h3>
        <div class="row">
          <button class="alt" id="zoomOutBtn">-</button>
          <button class="alt" id="zoomInBtn">+</button>
          <input id="countrySearch" type="search" placeholder="${isAr ? "ابحث عن دولة..." : "Search country..."}" style="max-width:200px;" />
        </div>
      </div>

      <div style="overflow:auto;border-radius:10px;border:1px solid rgba(148,163,184,0.25);background:#0b1320;">
        <svg viewBox="0 0 1000 390" style="width:${Math.round(zoom * 100)}%;min-width:100%;height:auto;display:block;">
          <rect x="0" y="0" width="1000" height="390" fill="#0b1320" />
          <ellipse cx="185" cy="150" rx="115" ry="75" fill="#132238" />
          <ellipse cx="245" cy="255" rx="70" ry="95" fill="#132238" />
          <ellipse cx="485" cy="125" rx="95" ry="55" fill="#132238" />
          <ellipse cx="535" cy="235" rx="95" ry="95" fill="#132238" />
          <ellipse cx="725" cy="165" rx="175" ry="95" fill="#132238" />
          <ellipse cx="825" cy="300" rx="75" ry="45" fill="#132238" />
          ${svgNodes}
        </svg>
      </div>

      <div class="row" id="countryList" style="max-height:110px;overflow:auto;margin-top:10px;">${countryChips}</div>
    </div>

    <div class="box">
      <div class="bar">
        <h3>${isAr ? `كومباوند وأراضي: ${country.nameAr}` : `Compound & Land: ${country.nameEn}`}</h3>
        <span class="msg">${isAr ? `الخطورة: ${country.risk}%` : `Risk: ${country.risk}%`}</span>
      </div>
      <div class="grid" id="plotsGrid">${plotsHtml}</div>
      <div class="row" style="margin-top:10px;">${buildingButtons}</div>
      <div class="row" style="margin-top:10px;">
        <button id="appointMinisterBtn" ${defenseMinister || !canAppointMinister ? "disabled" : ""}>
          ${defenseMinister
            ? (isAr ? "أنت وزير الدفاع 🎖️" : "Defense Minister 🎖️")
            : (isAr ? "تولي منصب وزير الدفاع" : "Become Defense Minister")}
        </button>
        <button class="alt" id="warDetBtn">${isAr ? "ردع عسكري" : "Deterrence"}</button>
        <button class="alt" id="warPartBtn">${isAr ? "سيطرة جزئية" : "Partial Control"}</button>
        <button id="warInvBtn">${isAr ? "غزو كامل" : "Full Invasion"}</button>
      </div>
      <div class="msg">${notice || ""}</div>
    </div>
  `;
}
