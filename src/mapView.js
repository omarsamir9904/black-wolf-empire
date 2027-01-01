import { BUILDING_TYPES, getCountryById, getPlotIncome } from "./worldData.js";

function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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
  return "#94a3b8";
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
      const r = isSelected ? 8.2 : isHome ? 7 : 4.2;
      const label = esc(isAr ? c.nameAr : c.nameEn);
      const showLabel = isSelected || isHome || filtered.length <= 28 || c.gdp.endsWith("T");

      return `
        <g class="map-node" data-country-id="${esc(c.id)}" style="cursor:pointer">
          ${isSelected ? `<circle cx="${c.x}" cy="${c.y}" r="15" fill="none" stroke="#fde68a" stroke-width="1.8" opacity="0.95" />` : ""}
          ${cs.war ? `<circle cx="${c.x}" cy="${c.y}" r="12.5" fill="none" stroke="#ef4444" stroke-width="1.6" opacity="0.9" />` : ""}
          <circle cx="${c.x}" cy="${c.y}" r="${r}" fill="${fill}" stroke="#05070b" stroke-width="1.3" />
          ${
            showLabel
              ? `<text x="${c.x}" y="${c.y - 10}" text-anchor="middle" fill="#f8fafc" font-size="9.5" font-weight="${isSelected || isHome ? "700" : "600"}" paint-order="stroke" stroke="#05070b" stroke-width="3.4">${label}</text>`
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
              <path d="M 50 0 L 0 0 0 50" fill="none" stroke="rgba(212,175,55,0.06)" stroke-width="1" />
            </pattern>
            <linearGradient id="oceanGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#04060a" />
              <stop offset="55%" stop-color="#070b12" />
              <stop offset="100%" stop-color="#05070c" />
            </linearGradient>
            <filter id="landGlow" x="-10%" y="-10%" width="120%" height="120%">
              <feDropShadow dx="0" dy="0" stdDeviation="2.2" flood-color="#d4af37" flood-opacity="0.16" />
            </filter>
          </defs>

          <rect width="1000" height="500" fill="url(#oceanGrad)" />
          <rect width="1000" height="500" fill="url(#gridPattern)" />

          <!-- خطوط عرض واستواء خفيفة -->
          <g stroke="rgba(212,175,55,0.12)" stroke-width="0.9" stroke-dasharray="4 6">
            <line x1="0" y1="125" x2="1000" y2="125" />
            <line x1="0" y1="250" x2="1000" y2="250" />
            <line x1="0" y1="375" x2="1000" y2="375" />
          </g>

          <!-- خريطة قارات بسواحل ومنحنيات أقرب للواقع -->
          <g fill="#101722" stroke="rgba(212,175,55,0.42)" stroke-width="1.35" stroke-linejoin="round" filter="url(#landGlow)">
            <!-- جرينلاند -->
            <path d="M325,46 C362,34 415,36 446,56 C434,82 406,96 368,96 C340,94 322,74 325,46 Z" />

            <!-- أمريكا الشمالية -->
            <path d="M58,118 C92,90 148,74 218,78 C272,82 325,104 352,130 C338,154 306,166 286,184 C272,205 256,226 232,242 C214,255 212,268 196,276 C176,278 166,262 152,248 C134,230 118,214 102,192 C82,168 54,148 58,118 Z" />

            <!-- أمريكا الوسطى والكاريبي -->
            <path d="M196,272 C216,276 236,288 256,298 L248,312 C228,302 208,292 188,282 Z" />

            <!-- أمريكا الجنوبية -->
            <path d="M258,304 C292,300 332,308 364,328 C392,346 408,372 394,398 C378,426 352,456 322,484 C304,492 294,484 290,464 C284,432 276,396 264,364 C252,340 246,320 258,304 Z" />

            <!-- أيسلندا وبريطانيا -->
            <path d="M424,104 C438,98 452,102 454,112 C442,118 428,116 424,104 Z" />
            <path d="M458,136 C468,128 478,138 476,154 C484,160 482,172 468,172 C456,166 454,150 458,136 Z" />

            <!-- أوروبا -->
            <path d="M482,148 C508,124 548,96 592,90 C624,94 636,118 622,144 C638,162 642,184 624,204 C598,214 568,216 538,212 C510,214 486,204 476,188 C472,172 474,158 482,148 Z" />

            <!-- أفريقيا والشرق الأوسط -->
            <path d="M466,232 C498,220 542,218 584,228 C614,234 644,238 674,246 C694,258 704,282 692,306 C672,324 646,334 626,348 C618,378 612,412 592,438 C572,458 552,464 536,446 C518,418 504,386 488,354 C468,324 452,294 452,264 C452,248 456,238 466,232 Z" />

            <!-- مدغشقر -->
            <path d="M636,396 C648,392 656,408 650,428 C642,442 632,440 628,424 C628,410 632,400 636,396 Z" />

            <!-- آسيا -->
            <path d="M622,118 C668,94 736,80 812,86 C878,92 928,118 948,154 C956,192 936,232 904,264 C874,292 844,316 816,334 C794,344 776,332 764,310 C744,296 724,292 702,286 C684,266 666,246 644,232 C626,214 618,188 620,160 Z" />

            <!-- أرخبيل الملايو وإندونيسيا -->
            <path d="M778,346 C806,344 838,352 868,366 C882,374 878,386 858,388 C832,386 804,378 778,366 Z" />

            <!-- أستراليا ونيوزيلندا -->
            <path d="M812,378 C848,366 896,368 928,392 C946,412 942,442 914,456 C880,466 840,458 814,438 C798,418 798,392 812,378 Z" />
            <path d="M956,452 C968,450 976,464 968,478 C958,484 948,474 956,452 Z" />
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
