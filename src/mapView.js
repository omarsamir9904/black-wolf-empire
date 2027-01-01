import { BUILDING_TYPES } from "./worldData.js";

export function renderWorldAndCompound({
  lang,
  countries,
  selectedCountryId,
  worldState,
  defenseMinister,
  canAppointMinister,
  isOwner,
  notice
}) {
  const isAr = lang === "ar";
  const country = countries.find((c) => c.id === selectedCountryId) || countries[0];
  const cData = worldState[country.id] || { plots: Array.from({ length: 6 }, () => ({ type: null, level: 0 })) };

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
        <h3>${isAr ? "خريطة العالم واختيار الدولة" : "World Map & Country Selector"}</h3>
        <input id="countrySearch" type="search" placeholder="${isAr ? "ابحث عن دولة..." : "Search country..."}" style="max-width:220px;" />
      </div>
      <div class="row" id="countryList" style="max-height:130px;overflow:auto;">${countryChips}</div>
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
