import { LOCALES } from "./locales.js";
import { sb, fetchSave, persistSave } from "./db.js";
import {
  BUILDING_TYPES,
  getAllCountries,
  getCountryById,
  createInitialWorldState,
  getPlotIncome,
  getUpgradeCost
} from "./worldData.js";
import {
  CABINET_ROLES,
  WAR_MODES,
  canAssumeRole,
  evaluateWarOperation,
  annexPlotToCountry,
  applySanctionEffect,
  toggleAllianceState
} from "./warEngine.js";
import {
  esc, flag, renderWorldMap, renderSearchResults, attachMap, zoomMap, resetMap, focusCountry,
  renderCountryCard, renderInternalMap, renderPlotPanel, buildingStage, plotStatus
} from "./mapView.js";
import { renderCity, attachCity, setCity } from "./city.js";

const GRANT_WORKER_URL = "PUT_YOUR_WORKER_URL_HERE";
const OWNER_UID = "a4325e0b-7e3a-4bf3-8630-07450a69e4be";

const COUNTRIES = getAllCountries();

let lang = "ar";
let authMode = "signin";
let session = null;
let profile = null;
let notice = "";
let booting = true;
let guest = false;
let recovery = /type=recovery/.test(location.hash);
let loadedUserId = null;
let canSave = false;

let activeTab = "worldMap";
let homeCountryId = "EG";
let selectedCountryId = "EG";
let selectedPlotIndex = 0;
let searchQuery = "";
let cardOpen = false;
let cityMessage = "";
let cityKey = null;
let selectedWarMode = "partial";

let chatInput = "";
let chatMessages = [
  { user: "BlackWolf", textAr: "أهلاً بك في الإمبراطورية العالمية.", textEn: "Welcome to the Global Empire." }
];

let state = createDefaultState();

function createDefaultState() {
  return {
    cash: 1500000,
    media: 60,
    army: 120000,
    lawyers: 5,
    staff: 40,
    cases: 0,
    heat: 12,
    homeCountryId: "EG",
    cabinet: {
      president: false,
      defense: false,
      governor: false,
      advisor: false,
      economy: false,
      diplomacy: false,
      interior: false,
      media: false
    },
    settings: { sound: true, music: false, notifications: true },
    missionsClaimed: [],
    dailyRewardDay: 0,
    lastRewardAt: 0,
    events: [
      { type: "safe", textAr: "تم تفعيل الاستثمار العابر للحدود لجميع الدول.", textEn: "Cross-border investment active worldwide." }
    ],
    world: createInitialWorldState("player")
  };
}

function isOwnerUser() {
  const id = session?.user?.id;
  return Boolean(id && (profile?.role === "owner" || id === OWNER_UID));
}

function enforceOwnerInfiniteResources() {
  if (!isOwnerUser()) return;
  state.cash = 999999999999;
  state.army = Math.max(Number(state.army || 0), 5000000);
  state.media = Math.max(Number(state.media || 0), 9999);
  state.lawyers = Math.max(Number(state.lawyers || 0), 999);
  state.staff = Math.max(Number(state.staff || 0), 9999);
  state.cases = 0;
  state.heat = 0;
}

function t() {
  return LOCALES[lang] || LOCALES.ar;
}

function pushEvent(type, textAr, textEn) {
  state.events = [{ type, textAr, textEn, at: Date.now() }, ...(state.events || [])].slice(0, 25);
}

function countOwnedParcels() {
  const uid = session?.user?.id || "player";
  let total = 0;
  for (const cs of Object.values(state.world || {})) {
    for (const p of cs.plots || []) {
      if (p.ownerId === uid || p.ownerId === "player") total += 1;
    }
  }
  return total;
}

function calculateCycleIncome() {
  let total = 0;
  for (const cs of Object.values(state.world || {})) {
    for (const p of cs.plots || []) {
      total += getPlotIncome(p);
    }
  }
  const econBonus = state.cabinet?.economy ? 1.2 : 1;
  return Math.round(total * econBonus);
}

function normalizeState(raw) {
  const base = createDefaultState();
  if (!raw || typeof raw !== "object") return base;
  const world = { ...base.world };
  if (raw.world && typeof raw.world === "object") {
    for (const [k, v] of Object.entries(raw.world)) {
      world[k] = { ...(world[k] || {}), ...v };
    }
  }
  return {
    ...base,
    ...raw,
    cabinet: { ...base.cabinet, ...(raw.cabinet || {}) },
    settings: { ...base.settings, ...(raw.settings || {}) },
    events: Array.isArray(raw.events) ? raw.events : base.events,
    world
  };
}

async function saveCloud(silent = false) {
  if (!session?.user?.id || !canSave || loadedUserId !== session.user.id) return;
  try {
    enforceOwnerInfiniteResources();
    state.homeCountryId = homeCountryId;
    await persistSave(session.user.id, state, Number(state.heat || 0));
    if (!silent) {
      notice = lang === "ar" ? "تم الحفظ السحابي بنجاح." : "Saved to cloud.";
      render();
    }
  } catch (err) {
    if (!silent) {
      notice = err?.message || (lang === "ar" ? "تعذر الحفظ السحابي." : "Cloud save failed.");
      render();
    }
  }
}

// تحميل حساب اللاعب. لا نحفظ فوق السحابة إلا بعد تحميل ناجح.
async function boot() {
  const userId = session?.user?.id;
  if (!userId) {
    booting = false;
    render();
    return;
  }
  booting = true;
  loadedUserId = userId;
  canSave = false;
  guest = false;
  notice = "";
  state = createDefaultState();
  homeCountryId = selectedCountryId = "EG";
  profile = { email: session.user.email };
  render();
  try {
    const saved = await fetchSave(userId);
    if (loadedUserId !== userId) return;
    if (saved?.state_json) {
      state = normalizeState(saved.state_json);
      if (typeof saved.heat_score === "number") state.heat = saved.heat_score;
      homeCountryId = state.homeCountryId || "EG";
      selectedCountryId = homeCountryId;
    }
    canSave = true;
  } catch (err) {
    notice = (lang === "ar" ? "تعذر تحميل الحفظ السحابي، ولن يتم الحفظ حتى لا يضيع تقدمك. أعد تحميل الصفحة. " : "Cloud load failed, saving is paused. Reload the page. ") + (err?.message || "");
  }
  try {
    const { data } = await sb.from("profiles").select("role").eq("id", userId).maybeSingle();
    if (data?.role) profile.role = data.role;
  } catch {
    // يبقى UID المالك كبديل للعرض
  }
  enforceOwnerInfiniteResources();
  booting = false;
  render();
}

function renderAuthScreen() {
  const L = t();
  const isAr = lang === "ar";
  const head = `
    <div class="bar">
      <div class="logo"><span>🐺</span><div><h1>BLACK WOLF <em>EMPIRE</em></h1><div class="muted">${esc(L.tagline)}</div></div></div>
      <button type="button" class="alt" data-action="toggle-lang">${esc(L.langToggle)}</button>
    </div>`;
  const msg = notice ? `<div class="msg">${esc(notice)}</div>` : "";

  if (recovery) {
    return `
      <div class="box auth">${head}
        <h3>${esc(L.resetTitle)}</h3>
        <form id="resetForm">
          <input id="newPassword" type="password" required minlength="6" autocomplete="new-password" placeholder="${esc(L.newPassword)}" />
          <button type="submit">${esc(L.updatePassword)}</button>
          <button type="button" class="alt" data-action="cancel-recovery">${esc(L.cancel)}</button>
        </form>${msg}
      </div>`;
  }

  return `
    <div class="box auth">${head}
      <h3>${esc(L.loginTitle)}</h3>
      <form id="authForm">
        <input id="authEmail" type="email" required autocomplete="email" placeholder="${esc(L.email)}" />
        <input id="authPassword" type="password" required autocomplete="current-password" placeholder="${esc(L.password)}" />
        <button type="submit">${esc(authMode === "signup" ? L.signUp : L.signIn)}</button>
        <button type="button" class="alt" data-action="google-login">${esc(L.googleSignIn)}</button>
        <button type="button" class="alt" data-action="switch-auth">${esc(authMode === "signup" ? L.signIn : L.signUp)}</button>
        <button type="button" class="alt" data-action="forgot-password">${esc(L.forgotPassword)}</button>
      </form>${msg}
      <button type="button" class="alt" data-action="guest-preview">${isAr ? "معاينة فورية بدون حساب" : "Preview without an account"}</button>
    </div>`;
}

function renderStoreTab() {
  const isAr = lang === "ar";
  const packs = [
    { id: "cash_500k", titleAr: "حزمة سيولة +$500,000", titleEn: "Cash Pack +$500,000", price: 5, cash: 500000, army: 0, media: 0, lawyers: 0 },
    { id: "cash_2m", titleAr: "خزينة إمبراطورية +$2,000,000", titleEn: "Empire Vault +$2,000,000", price: 15, cash: 2000000, army: 0, media: 0, lawyers: 0 },
    { id: "cash_10m", titleAr: "احتياطي عالمي +$10,000,000", titleEn: "Global Reserve +$10,000,000", price: 40, cash: 10000000, army: 0, media: 0, lawyers: 0 },
    { id: "army_pack", titleAr: "تعبئة عسكرية +50,000 جندي", titleEn: "Army Pack +50,000", price: 10, cash: 0, army: 50000, media: 0, lawyers: 0 },
    { id: "ops_pack", titleAr: "حزمة نفوذ (إعلام +100، محامون +5)", titleEn: "Influence Pack (+100 Media, +5 Lawyers)", price: 12, cash: 0, army: 0, media: 100, lawyers: 5 }
  ];

  return `
    <div class="box">
      <h2>${esc(t().store)}</h2>
      <div style="font-size:12px;color:var(--text-muted);margin-top:4px">${isAr ? "شراء حزم أموال وموارد داخل اللعبة." : "Purchase in-game cash and empire packs."}</div>
      <div class="grid" style="margin-top:12px">
        ${packs
          .map(
            (p) => `
          <div class="stat">
            <strong>${esc(isAr ? p.titleAr : p.titleEn)}</strong>
            <div style="margin-top:4px">${isAr ? "السعر" : "Price"}: $${p.price}</div>
            <button type="button" class="emerald" style="margin-top:8px" data-action="buy-store-pack" data-pack="${p.id}">
              ${isAr ? "شراء الحزمة" : "Buy Pack"}
            </button>
          </div>
        `
          )
          .join("")}
      </div>
    </div>
  `;
}

const money = (n) => `$${Number(n || 0).toLocaleString("en-US")}`;
const stat = (label, value) => `<div class="stat"><div>${label}</div><strong>${value}</strong></div>`;

function countryName(c) {
  return esc(lang === "ar" ? c.nameAr : c.nameEn);
}

function countrySelect() {
  const sorted = [...COUNTRIES].sort((a, b) => (lang === "ar" ? a.nameAr.localeCompare(b.nameAr, "ar") : a.nameEn.localeCompare(b.nameEn)));
  return `<select data-action="select-country-dropdown">${sorted.map((c) => `<option value="${c.id}" ${c.id === selectedCountryId ? "selected" : ""}>${countryName(c)}</option>`).join("")}</select>`;
}

function screen(title, body) {
  return `
    <div class="box bar screen-head">
      <h2>${title}</h2>
      <button type="button" class="alt" data-tab="worldMap">${esc(t().backToWorld)}</button>
    </div>
    ${body}`;
}

function screenTitle(id) {
  const L = t();
  if (id === "city") return lang === "ar" ? "مدينتي" : "My City";
  return esc(id === "events" ? L.globalEvents : id === "account" ? (lang === "ar" ? "الحساب" : "Account") : L[id]);
}

const MISSIONS = [
  { id: "first_plot", ar: "امتلك أول قطعة أرض", en: "Own your first plot", goal: 1, value: () => countOwnedParcels(), reward: 50000 },
  { id: "five_plots", ar: "امتلك ٥ قطع", en: "Own 5 plots", goal: 5, value: () => countOwnedParcels(), reward: 200000 },
  { id: "first_income", ar: "اوصل لدخل دوري 100,000$", en: "Reach $100,000 cycle income", goal: 100000, value: () => calculateCycleIncome(), reward: 100000 },
  { id: "cabinet", ar: "تولَّ منصبًا سياسيًا", en: "Take a political role", goal: 1, value: () => Object.values(state.cabinet || {}).filter(Boolean).length, reward: 75000 }
];

function renderScreen() {
  const L = t();
  const isAr = lang === "ar";
  const owner = isOwnerUser();
  const uid = session?.user?.id || "player";
  const country = getCountryById(selectedCountryId);
  const cs = state.world[country.id] || { plots: [] };
  const mapOpts = {
    lang, t: L, countries: COUNTRIES, worldState: state.world, countryId: country.id,
    selectedCountryId, homeCountryId, searchQuery, selectedPlotIndex, userId: uid
  };

  if (activeTab === "worldMap") {
    return renderWorldMap(mapOpts) + (cardOpen ? renderCountryCard(mapOpts) : "");
  }
  const title = screenTitle(activeTab);
  const here = `${flag(country.id)} ${countryName(country)}`;

  if (activeTab === "city") {
    // مدينة المقر + أرض مستقلة لكل قطعة تملكها (المفتاح: "SA#3")
    const places = [{ key: homeCountryId, label: isAr ? "مدينة المقر" : "Home city" }];
    for (const c of COUNTRIES) {
      state.world[c.id]?.plots?.forEach((p, i) => {
        if (p.ownerId === uid || p.ownerId === "player") places.push({ key: `${c.id}#${i}`, label: `${isAr ? "القطعة" : "Plot"} #${i + 1}` });
      });
    }
    // مدن بنيتها قبل ذلك في دولة أخرى تبقى ظاهرة
    for (const [key, city] of Object.entries(state.cities || {})) {
      if (!key.includes("#") && key !== homeCountryId && city.grid.some(Boolean)) places.push({ key, label: isAr ? "مدينة" : "City" });
    }
    if (!places.some((p) => p.key === cityKey)) cityKey = homeCountryId;
    setCity(cityKey);
    enforceOwnerInfiniteResources();
    const where = getCountryById(cityKey.split("#")[0]);
    const label = places.find((p) => p.key === cityKey).label;
    const picker = `
      <div class="box row">
        <select data-action="select-city">${places.map((p) => `<option value="${p.key}" ${p.key === cityKey ? "selected" : ""}>${countryName(getCountryById(p.key.split("#")[0]))} — ${p.label}</option>`).join("")}</select>
        <button type="button" class="alt" data-tab="buyLand">${esc(L.buyLand)}</button>
      </div>`;
    return screen(`${flag(where.id)} ${countryName(where)} — ${label}`, picker + renderCity({ lang, state, message: cityMessage }));
  }

  if (activeTab === "countryCard") {
    return screen(title, `<div class="box">${countrySelect()}</div>${renderCountryCard(mapOpts)}`);
  }

  if (activeTab === "parcelMap") {
    return screen(`${title} — ${here}`, `
      <div class="box">${countrySelect()}${renderInternalMap(mapOpts)}</div>
      ${renderPlotPanel(mapOpts)}`);
  }

  if (activeTab === "buyLand") {
    const rows = cs.plots.map((p, i) => `
      <button type="button" class="stat plot ${i === selectedPlotIndex ? "selected" : ""}" data-plot-index="${i}">
        <strong>#${i + 1} — ${money(p.price)}</strong>
        <span>${esc(plotStatus(p, uid, isAr))}</span>
      </button>`).join("");
    return screen(`${title} — ${here}`, `
      <div class="box">${countrySelect()}<div class="muted">${esc(L.crossBorderNote)}</div></div>
      ${renderPlotPanel(mapOpts)}
      <div class="box grid">${rows}</div>`);
  }

  if (activeTab === "buildEstate") {
    const chips = cs.plots.map((p, i) => ({ p, i }))
      .filter(({ p }) => p.ownerId === uid || p.ownerId === "player")
      .map(({ p, i }) => `<button type="button" class="alt ${i === selectedPlotIndex ? "active" : ""}" data-plot-index="${i}">${buildingStage(p, isAr).icon} #${i + 1}</button>`)
      .join("");
    const types = BUILDING_TYPES.map((b) => `
      <div class="stat">
        <strong>${esc(isAr ? b.nameAr : b.nameEn)}</strong>
        <div>${isAr ? "التكلفة" : "Cost"}: ${money(b.baseCost)}</div>
        <div>${isAr ? "الدخل" : "Income"}: ${money(b.baseIncome)}</div>
        <button type="button" data-action="set-building-type" data-building="${b.id}">${isAr ? "اختيار" : "Choose"}</button>
      </div>`).join("");
    return screen(`${title} — ${here}`, `
      <div class="box">${countrySelect()}
        <div class="row">${chips || (isAr ? "لا تملك أرضًا في هذه الدولة بعد. اشترِ قطعة أولًا." : "You own no land here yet.")}</div>
        <button type="button" class="alt" data-tab="buyLand">${esc(L.buyLand)}</button>
      </div>
      ${chips ? `${renderPlotPanel({ ...mapOpts, mode: "build" })}<div class="box grid">${types}</div>` : ""}`);
  }

  if (activeTab === "economy") {
    return screen(title, `
      <div class="box">
        <div class="grid">
          ${stat(L.resCash, owner ? "∞" : money(state.cash))}
          ${stat(isAr ? "الدخل الدوري" : "Cycle income", money(calculateCycleIncome()))}
          ${stat(isAr ? "القطع المملوكة" : "Owned parcels", countOwnedParcels())}
          ${stat(L.resStaff, owner ? "∞" : Number(state.staff || 0))}
          ${stat(L.resCases, Number(state.cases || 0))}
          ${stat(L.resHeat, `${Number(state.heat || 0)}%`)}
        </div>
        <div class="row">
          <button type="button" class="emerald" data-action="collect-income">${isAr ? "تحصيل العوائد" : "Collect revenue"}</button>
          <button type="button" class="alt" data-action="hire-lawyers">${isAr ? "تعيين فريق قانوني ($75K)" : "Hire lawyers ($75K)"}</button>
          <button type="button" class="alt" data-action="boost-media">${isAr ? "حملة إعلامية ($60K)" : "Media campaign ($60K)"}</button>
        </div>
      </div>`);
  }

  if (activeTab === "politics" || activeTab === "defense") {
    const cards = CABINET_ROLES.filter((r) => activeTab === "politics" || r.id === "defense").map((role) => {
      const active = Boolean(state.cabinet?.[role.id]);
      const eligible = canAssumeRole(state, role.id, owner);
      return `
        <div class="stat">
          <div class="bar"><strong>${esc(isAr ? role.nameAr : role.nameEn)}</strong>
          <span class="badge-owner">${active ? (isAr ? "في المنصب" : "Active") : (isAr ? "شاغر" : "Vacant")}</span></div>
          <div>${esc(isAr ? role.bonusAr : role.bonusEn)}</div>
          <div class="muted">Cash ${money(role.cash)} • Army ${role.army.toLocaleString("en-US")} • Media ${role.media} • Lawyers ${role.lawyers}</div>
          <button type="button" ${!eligible && !active ? "disabled" : ""} data-action="toggle-role" data-role="${role.id}">
            ${active ? (isAr ? "إعفاء من المنصب" : "Step down") : (isAr ? "تولي المنصب" : "Assume role")}
          </button>
        </div>`;
    }).join("");
    const army = activeTab === "defense" ? `
      <div class="box">
        <div class="grid">${stat(L.resArmy, owner ? "∞" : Number(state.army || 0).toLocaleString("en-US"))}${stat(L.resMedia, owner ? "∞" : Number(state.media || 0))}</div>
        <div class="row"><button type="button" data-tab="wars">${esc(L.wars)}</button><button type="button" class="alt" data-tab="alliances">${esc(L.alliances)}</button></div>
      </div>` : "";
    return screen(title, `${army}<div class="box grid">${cards}</div>`);
  }

  if (activeTab === "wars") {
    const modes = Object.values(WAR_MODES).map((m) => `
      <button type="button" class="alt ${selectedWarMode === m.id ? "active" : ""}" data-action="select-war-mode" data-mode="${m.id}">
        ${esc(isAr ? m.labelAr : m.labelEn)}<br><small>${isAr ? "تكلفة" : "Cost"} ${m.armyCost.toLocaleString("en-US")}</small>
      </button>`).join("");
    const blocked = country.id === homeCountryId
      ? (isAr ? "لا يمكن مهاجمة مقرك. اختر دولة أخرى." : "You cannot attack your home.")
      : cs.allied ? (isAr ? "هذه دولة حليفة. افسخ التحالف أولًا." : "Break the pact first.") : "";
    return screen(`${title} — ${here}`, `
      <div class="box">
        ${countrySelect()}
        <div class="row">${modes}</div>
        ${blocked ? `<div class="msg">${blocked}</div>` : ""}
        <div class="row">
          <button type="button" class="danger" data-action="launch-war" ${blocked ? "disabled" : ""}>⚔️ ${esc(L.declareWar)}</button>
          <button type="button" class="alt" data-action="toggle-sanction">${cs.sanctioned ? (isAr ? "رفع العقوبات" : "Lift sanctions") : (isAr ? "فرض عقوبات" : "Sanction")}</button>
          <button type="button" class="emerald" data-action="toggle-alliance">${cs.allied ? (isAr ? "فسخ التحالف" : "Break pact") : esc(L.allianceBtn)}</button>
        </div>
      </div>`);
  }

  if (activeTab === "alliances") {
    const list = (key, heading) => {
      const items = COUNTRIES.filter((c) => state.world[c.id]?.[key])
        .map((c) => `<button type="button" class="alt" data-find="${c.id}" data-open="wars">${flag(c.id)} ${countryName(c)}</button>`).join("");
      return `<div class="box"><h3>${heading}</h3><div class="row">${items || "—"}</div></div>`;
    };
    return screen(title, `
      <div class="box">${countrySelect()}<div class="row">
        <button type="button" class="emerald" data-action="toggle-alliance">${cs.allied ? (isAr ? "فسخ التحالف" : "Break pact") : esc(L.allianceBtn)}</button>
        <button type="button" class="alt" data-action="toggle-sanction">${cs.sanctioned ? (isAr ? "رفع العقوبات" : "Lift sanctions") : (isAr ? "فرض عقوبات" : "Sanction")}</button>
      </div></div>
      ${list("allied", isAr ? "الحلفاء" : "Allies")}
      ${list("sanctioned", isAr ? "تحت العقوبات" : "Sanctioned")}`);
  }

  if (activeTab === "leaderboard") {
    const rows = [
      { name: isAr ? "إمبراطوريتك" : "Your empire", score: 100 + countOwnedParcels() * 18 },
      { name: "US Bloc", score: 92 }, { name: "CN Bloc", score: 88 }, { name: "EU Pact", score: 81 }
    ].sort((a, b) => b.score - a.score)
      .map((s, i) => `<div class="feed-item">#${i + 1} — ${esc(s.name)} — <strong>${s.score}</strong></div>`).join("");
    return screen(title, `<div class="box"><div class="muted">${isAr ? "ترتيب تجريبي، ليس بين لاعبين حقيقيين بعد." : "Demo ranking, not real players yet."}</div><div class="feed-list">${rows}</div></div>`);
  }

  if (activeTab === "missions") {
    const cards = MISSIONS.map((m) => {
      const value = m.value();
      const claimed = (state.missionsClaimed || []).includes(m.id);
      return `
        <div class="stat">
          <strong>${isAr ? m.ar : m.en}</strong>
          <progress max="${m.goal}" value="${Math.min(value, m.goal)}"></progress>
          <div>${money(m.reward)}</div>
          <button type="button" data-action="claim-mission" data-mission="${m.id}" ${claimed || value < m.goal ? "disabled" : ""}>${claimed ? "✓" : (isAr ? "استلام" : "Claim")}</button>
        </div>`;
    }).join("");
    return screen(title, `<div class="box grid">${cards}</div>`);
  }

  if (activeTab === "rewards") {
    const wait = Number(state.lastRewardAt || 0) + 86400000 - Date.now();
    return screen(title, `
      <div class="box">
        <div class="msg">${wait > 0 ? (isAr ? `المكافأة التالية بعد حوالي ${Math.ceil(wait / 3600000)} ساعة.` : `Next reward in about ${Math.ceil(wait / 3600000)}h.`) : (isAr ? "مكافأتك اليومية جاهزة." : "Your daily reward is ready.")}</div>
        <button type="button" class="emerald" data-action="claim-reward" ${wait > 0 ? "disabled" : ""}>🎁 +$120,000</button>
      </div>`);
  }

  if (activeTab === "store") return screen(title, renderStoreTab());

  if (activeTab === "ownerConsole" && owner) {
    return screen(title, `
      <div class="box">
        <div class="msg">${isAr ? "حساب المالك: الموارد لا تنفد." : "Owner account: unlimited resources."}</div>
        <div class="row">
          <input id="grantEmail" type="email" placeholder="${esc(L.grantEmail)}" />
          <input id="grantAmount" type="number" value="500000" />
          <button type="button" data-action="grant-funds">${esc(L.grantBtn)}</button>
        </div>
      </div>`);
  }

  if (activeTab === "events") {
    const feed = (state.events || []).map((ev) => `<div class="feed-item ${esc(ev.type)}">${esc(isAr ? ev.textAr : ev.textEn)}</div>`).join("");
    const chat = chatMessages.slice(-8).map((m) => `<div class="feed-item"><strong>${esc(m.user)}:</strong> ${esc(isAr ? m.textAr : m.textEn)}</div>`).join("");
    return screen(title, `
      <div class="box"><div class="feed-list">${feed}</div></div>
      <div class="box"><h3>${esc(L.publicChat)}</h3>
        <div class="muted">${isAr ? "تجريبية: رسائلك تظهر لك فقط." : "Demo: only you see these messages."}</div>
        <div class="feed-list">${chat}</div>
        <div class="row"><input id="chatInput" type="text" value="${esc(chatInput)}" /><button type="button" data-action="send-chat">${isAr ? "إرسال" : "Send"}</button></div>
      </div>`);
  }

  if (activeTab === "account") {
    return screen(title, `
      <div class="box">
        <p>${session ? esc(session.user.email) : (isAr ? "أنت في المعاينة، ولا يتم حفظ تقدمك." : "Preview mode: nothing is saved.")}</p>
        <div class="row">
          ${session
            ? `<button type="button" class="emerald" data-action="save-cloud">${esc(L.saveNow)}</button>
               <button type="button" class="alt" data-action="forgot-password">${esc(L.forgotPassword)}</button>
               <button type="button" class="danger" data-action="sign-out">${esc(L.signOut)}</button>`
            : `<button type="button" data-action="sign-out">${esc(L.signIn)}</button>`}
        </div>
      </div>`);
  }

  if (activeTab === "settings") {
    const toggle = (key) => `<button type="button" class="alt ${state.settings?.[key] ? "active" : ""}" data-action="toggle-setting" data-setting="${key}">${esc(L[key])}: ${state.settings?.[key] ? "✓" : "✗"}</button>`;
    return screen(title, `
      <div class="box">
        <div class="row"><button type="button" class="alt" data-action="toggle-lang">${esc(L.langToggle)}</button></div>
        <div class="row">${toggle("sound")}${toggle("music")}${toggle("notifications")}</div>
        <div class="muted">${isAr ? "يتم حفظ الاختيار، لكن لا توجد أصوات أو إشعارات في اللعبة بعد." : "Saved, but the game has no audio or notifications yet."}</div>
      </div>`);
  }

  activeTab = "worldMap";
  return renderScreen();
}

function renderApp() {
  enforceOwnerInfiniteResources();
  const L = t();
  const owner = isOwnerUser();
  const home = getCountryById(homeCountryId);
  const res = (icon, label, value) => `<div class="res" title="${esc(label)}"><span>${icon}</span><b>${value}</b><small>${esc(label)}</small></div>`;
  const num = (v) => (owner ? "∞" : Number(v || 0).toLocaleString("en-US"));

  const dock = [
    ["worldMap", "🌍"], ["city", "🏙️"], ["countryCard", "🏳️"], ["parcelMap", "🗺️"], ["buyLand", "🏜️"], ["buildEstate", "🏗️"],
    ["economy", "💰"], ["politics", "🏛️"], ["defense", "🎖️"], ["wars", "⚔️"], ["alliances", "🤝"],
    ["leaderboard", "🏆"], ["missions", "📜"], ["rewards", "🎁"], ["store", "🛒"], ["events", "📰"],
    ...(owner ? [["ownerConsole", "👑"]] : []),
    ["account", "👤"], ["settings", "⚙️"]
  ];

  return `
    <header class="box bar">
      <div class="logo"><span>🐺</span><div>
        <h1>BLACK WOLF <em>EMPIRE</em></h1>
        <div class="muted">${flag(home.id)} ${countryName(home)} ${owner ? `<span class="badge-owner">👑 ${esc(L.ownerBadge)}</span>` : ""}</div>
      </div></div>
      <div class="resources">
        ${res("💵", L.resCash, owner ? "∞" : money(state.cash))}
        ${res("📡", L.resMedia, num(state.media))}
        ${res("🪖", L.resArmy, num(state.army))}
        ${res("🧱", L.resParcels, countOwnedParcels())}
        ${res("⚖️", L.resLawyers, num(state.lawyers))}
        ${res("👥", L.resStaff, num(state.staff))}
        ${res("📁", L.resCases, Number(state.cases || 0))}
        ${res("🔥", L.resHeat, `${Number(state.heat || 0)}%`)}
      </div>
    </header>
    <main>
      ${notice ? `<div class="box msg">${esc(notice)}</div>` : ""}
      ${renderScreen()}
    </main>
    <nav class="dock">
      ${dock.map(([id, icon]) => `<button type="button" class="${activeTab === id ? "active" : ""}" data-tab="${id}"><span>${icon}</span>${screenTitle(id)}</button>`).join("")}
    </nav>`;
}

function selectCountry(id) {
  selectedCountryId = id;
  selectedPlotIndex = 0;
  cardOpen = true;
  notice = "";
  render();
  document.querySelector(".country-card")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function render() {
  const root = document.getElementById("root");
  if (!root) return;
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  const dockScroll = root.querySelector(".dock")?.scrollLeft || 0;
  const cityScroll = root.querySelector(".city-scroll")?.scrollLeft;
  root.innerHTML = booting
    ? `<div class="box auth"><h3>${lang === "ar" ? "جاري تحميل الإمبراطورية..." : "Loading Empire..."}</h3></div>`
    : recovery || (!session && !guest)
      ? renderAuthScreen()
      : renderApp();
  const dock = root.querySelector(".dock");
  if (dock) dock.scrollLeft = dockScroll;
  const cityBox = root.querySelector(".city-scroll");
  if (cityBox) cityBox.scrollLeft = cityScroll ?? (cityBox.scrollWidth - cityBox.clientWidth) / 2;
  attachMap(selectCountry);
  attachCity({
    lang, state, owner: isOwnerUser(),
    onChange: (message, changed) => {
      cityMessage = message;
      const y = window.scrollY;
      render();
      window.scrollTo(0, y);
      if (changed) saveCloud(true);
    }
  });
}

document.addEventListener("click", async (e) => {
  const target = e.target.closest("button, [data-plot-index]");
  if (!target || target.disabled) return;

  // زر "ابنِ في هذه القطعة"
  const cityPlot = target.getAttribute("data-city");
  if (cityPlot) {
    cityKey = cityPlot;
    cityMessage = "";
    activeTab = "city";
    render();
    window.scrollTo(0, 0);
    return;
  }

  const find = target.getAttribute("data-find");
  if (find) {
    searchQuery = "";
    activeTab = target.getAttribute("data-open") || "worldMap";
    selectCountry(find);
    focusCountry(find);
    return;
  }

  const plotIdxAttr = target.getAttribute("data-plot-index");
  if (plotIdxAttr !== null) {
    selectedPlotIndex = Number(plotIdxAttr) || 0;
    render();
    return;
  }

  const tab = target.getAttribute("data-tab");
  if (tab) {
    activeTab = tab;
    notice = "";
    cityMessage = "";
    render();
    window.scrollTo(0, 0);
    return;
  }

  const zoom = target.getAttribute("data-zoom");
  if (zoom) {
    if (zoom === "reset") resetMap();
    else zoomMap(zoom === "in" ? 1.5 : 1 / 1.5);
    return;
  }

  const action = target.getAttribute("data-action");
  if (!action) return;

  const owner = isOwnerUser();
  const uid = session?.user?.id || "player";

  if (action === "toggle-lang") {
    lang = lang === "ar" ? "en" : "ar";
    render();
  } else if (action === "switch-auth") {
    authMode = authMode === "signin" ? "signup" : "signin";
    notice = "";
    render();
  } else if (action === "guest-preview") {
    guest = true;
    notice = "";
    activeTab = "worldMap";
    render();
  } else if (action === "google-login") {
    const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } });
    if (error) {
      notice = error.message;
      render();
    }
  } else if (action === "forgot-password") {
    const email = session?.user?.email || document.getElementById("authEmail")?.value?.trim();
    if (!email) {
      notice = lang === "ar" ? "اكتب بريدك الإلكتروني أولًا." : "Enter your email first.";
    } else {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
      notice = error ? error.message : lang === "ar" ? "أرسلنا رابط استعادة كلمة المرور إلى بريدك." : "Reset link sent to your email.";
    }
    render();
  } else if (action === "cancel-recovery") {
    recovery = false;
    history.replaceState(null, "", location.pathname + location.search);
    await sb.auth.signOut();
    render();
  } else if (action === "sign-out") {
    if (session) await sb.auth.signOut();
    resetSession();
    render();
  } else if (action === "save-cloud") {
    await saveCloud(false);
  } else if (action === "set-home") {
    homeCountryId = selectedCountryId;
    state.homeCountryId = homeCountryId;
    pushEvent("safe", `تم تعيين ${homeCountryId} كمقر للإمبراطورية.`, `Home set to ${homeCountryId}.`);
    await saveCloud(true);
    render();
  } else if (action === "select-war-mode") {
    selectedWarMode = target.getAttribute("data-mode") || "partial";
    render();
  } else if (action === "toggle-alliance") {
    const cid = selectedCountryId;
    state.world[cid] = toggleAllianceState(state.world[cid]);
    pushEvent("safe", `تحديث حالة التحالف مع ${cid}.`, `Alliance updated with ${cid}.`);
    await saveCloud(true);
    render();
  } else if (action === "toggle-sanction") {
    const cid = selectedCountryId;
    const next = !state.world[cid]?.sanctioned;
    state.world[cid] = applySanctionEffect(state.world[cid], next);
    pushEvent("war", `تحديث العقوبات على ${cid}.`, `Sanctions updated for ${cid}.`);
    await saveCloud(true);
    render();
  } else if (action === "launch-war") {
    const c = getCountryById(selectedCountryId);
    if (c.id === homeCountryId || state.world[c.id]?.allied) return;
    const res = evaluateWarOperation(state, c, selectedWarMode, owner);
    if (!res.ok) {
      notice = lang === "ar" ? res.reasonAr : res.reasonEn;
      render();
      return;
    }
    if (!owner) {
      state.army = res.nextArmy;
      state.heat = res.nextHeat;
      state.cash = Math.max(0, Number(state.cash || 0) + res.cashDelta);
    }
    const cs = state.world[c.id];
    if (cs && res.capturePlots > 0) {
      let captured = 0;
      cs.plots = cs.plots.map((p) => {
        if (captured < res.capturePlots && p.ownerId !== uid) {
          captured += 1;
          return { ...p, ownerId: uid, annexedByCountryId: homeCountryId, underDispute: false };
        }
        return p;
      });
    }
    cs.war = res.won;
    enforceOwnerInfiniteResources();
    pushEvent("war", `${c.nameAr}: ${res.won ? "نجاح العملية" : "فشل العملية"} (${res.mode.labelAr}).`, `${c.nameEn}: ${res.won ? "Success" : "Failed"}.`);
    notice = lang === "ar" ? `نسبة النجاح كانت ${res.chance}%` : `Success chance was ${res.chance}%`;
    await saveCloud(true);
    render();
  } else if (action === "buy-plot") {
    const cid = selectedCountryId;
    const pidx = selectedPlotIndex;
    const cs = state.world[cid];
    const plot = cs?.plots?.[pidx];
    if (!plot || plot.ownerId) return;
    const price = Number(plot.price || 150000);
    if (!owner && state.cash < price) {
      notice = lang === "ar" ? "الرصيد غير كافٍ." : "Insufficient cash.";
      render();
      return;
    }
    if (!owner) state.cash -= price;
    plot.ownerId = uid;
    enforceOwnerInfiniteResources();
    pushEvent("safe", `تم شراء القطعة #${pidx + 1} في ${cid}.`, `Purchased plot #${pidx + 1} in ${cid}.`);
    await saveCloud(true);
    render();
  } else if (action === "annex-plot") {
    const cid = selectedCountryId;
    const pidx = selectedPlotIndex;
    if (state.world[cid]?.plots?.[pidx]?.ownerId) return;
    const res = annexPlotToCountry(state.world, cid, pidx, homeCountryId, uid);
    if (!res.ok) {
      notice = lang === "ar" ? res.reasonAr : res.reasonEn;
      render();
      return;
    }
    if (!owner && state.cash < res.cost) {
      notice = lang === "ar" ? "الرصيد غير كافٍ لضم القطعة للدولة." : "Insufficient cash for annexation.";
      render();
      return;
    }
    if (!owner) state.cash -= res.cost;
    state.world = res.world;
    enforceOwnerInfiniteResources();
    pushEvent("safe", `ضمت الدولة القطعة #${pidx + 1} من ${cid} لصالح ${homeCountryId}.`, `Annexed plot #${pidx + 1} from ${cid} into ${homeCountryId}.`);
    await saveCloud(true);
    render();
  } else if (action === "upgrade-plot") {
    const cid = selectedCountryId;
    const pidx = selectedPlotIndex;
    const plot = state.world[cid]?.plots?.[pidx];
    if (!plot || (plot.ownerId !== uid && plot.ownerId !== "player")) return;
    const cost = getUpgradeCost(plot);
    if (!owner && state.cash < cost) {
      notice = lang === "ar" ? "الرصيد غير كافٍ للترقية." : "Insufficient cash to upgrade.";
      render();
      return;
    }
    if (!owner) state.cash -= cost;
    plot.buildingId = plot.buildingId || plot.suggestedType || "compound";
    plot.level = Number(plot.level || 0) + 1;
    enforceOwnerInfiniteResources();
    pushEvent("safe", `ترقية مشروع في ${cid} إلى مستوى ${plot.level}.`, `Upgraded project in ${cid} to Lv.${plot.level}.`);
    await saveCloud(true);
    render();
  } else if (action === "set-building-type") {
    const bId = target.getAttribute("data-building");
    const plot = state.world[selectedCountryId]?.plots?.[selectedPlotIndex];
    if (plot && bId && (plot.ownerId === uid || plot.ownerId === "player")) {
      if (plot.level) {
        notice = lang === "ar" ? "لا يمكن تغيير نوع مبنى تم بناؤه." : "A built project cannot change type.";
      } else {
        plot.suggestedType = plot.buildingId = bId;
        notice = lang === "ar" ? "تم اختيار المشروع. اضغط ابنِ." : "Project chosen. Press Build.";
        await saveCloud(true);
      }
      render();
    }
  } else if (action === "toggle-role") {
    const roleId = target.getAttribute("data-role");
    const role = CABINET_ROLES.find((r) => r.id === roleId);
    if (!role) return;
    const current = Boolean(state.cabinet?.[roleId]);
    if (!current && !canAssumeRole(state, roleId, owner)) {
      notice = lang === "ar" ? "الموارد لا تكفي لتولي المنصب." : "Insufficient resources for this role.";
      render();
      return;
    }
    if (!current && !owner) {
      state.cash = Math.max(0, state.cash - role.cash);
      state.army = Math.max(0, state.army - role.army);
      state.media = Math.max(0, state.media - role.media);
      state.lawyers = Math.max(0, state.lawyers - role.lawyers);
    }
    state.cabinet[roleId] = !current;
    enforceOwnerInfiniteResources();
    pushEvent("safe", `${role.nameAr}: ${!current ? "تم التعيين" : "تم الإعفاء"}.`, `${role.nameEn}: ${!current ? "Appointed" : "Removed"}.`);
    await saveCloud(true);
    render();
  } else if (action === "collect-income") {
    const inc = calculateCycleIncome() || 50000;
    if (!owner) state.cash += inc;
    enforceOwnerInfiniteResources();
    pushEvent("safe", `تم تحصيل عوائد بقيمة $${inc.toLocaleString()}.`, `Collected $${inc.toLocaleString()}.`);
    await saveCloud(true);
    render();
  } else if (action === "hire-lawyers") {
    if (!owner && state.cash < 75000) return;
    if (!owner) state.cash -= 75000;
    state.lawyers += 2;
    enforceOwnerInfiniteResources();
    await saveCloud(true);
    render();
  } else if (action === "boost-media") {
    if (!owner && state.cash < 60000) return;
    if (!owner) state.cash -= 60000;
    state.media += 15;
    enforceOwnerInfiniteResources();
    await saveCloud(true);
    render();
  } else if (action === "claim-reward") {
    if (Date.now() - Number(state.lastRewardAt || 0) < 86400000) return;
    state.lastRewardAt = Date.now();
    if (!owner) state.cash += 120000;
    state.dailyRewardDay = Number(state.dailyRewardDay || 0) + 1;
    enforceOwnerInfiniteResources();
    pushEvent("safe", "تم استلام المكافأة اليومية.", "Daily reward claimed.");
    await saveCloud(true);
    render();
  } else if (action === "buy-store-pack") {
    const packId = target.getAttribute("data-pack");
    const packs = {
      cash_500k: { cash: 500000, army: 0, media: 0, lawyers: 0 },
      cash_2m: { cash: 2000000, army: 0, media: 0, lawyers: 0 },
      cash_10m: { cash: 10000000, army: 0, media: 0, lawyers: 0 },
      army_pack: { cash: 0, army: 50000, media: 0, lawyers: 0 },
      ops_pack: { cash: 0, army: 0, media: 100, lawyers: 5 }
    };
    const p = packs[packId];
    if (!p) return;
    state.cash = Number(state.cash || 0) + p.cash;
    state.army = Number(state.army || 0) + p.army;
    state.media = Number(state.media || 0) + p.media;
    state.lawyers = Number(state.lawyers || 0) + p.lawyers;
    enforceOwnerInfiniteResources();
    pushEvent("safe", "تمت إضافة حزمة المتجر إلى الإمبراطورية.", "Store pack added to empire.");
    notice = lang === "ar" ? "تم شراء الحزمة بنجاح." : "Pack purchased.";
    await saveCloud(true);
    render();
  } else if (action === "claim-mission") {
    const mission = MISSIONS.find((m) => m.id === target.getAttribute("data-mission"));
    if (!mission || (state.missionsClaimed || []).includes(mission.id) || mission.value() < mission.goal) return;
    state.missionsClaimed = [...(state.missionsClaimed || []), mission.id];
    if (!owner) state.cash += mission.reward;
    await saveCloud(true);
    render();
  } else if (action === "toggle-setting") {
    const key = target.getAttribute("data-setting");
    state.settings[key] = !state.settings[key];
    await saveCloud(true);
    render();
  } else if (action === "grant-funds") {
    await grantFunds();
  } else if (action === "send-chat") {
    const inputEl = document.getElementById("chatInput");
    const val = (inputEl?.value || chatInput).trim();
    if (!val) return;
    chatMessages.push({ user: profile?.email?.split("@")[0] || "Commander", textAr: val, textEn: val });
    chatInput = "";
    render();
  }
});

document.addEventListener("input", (e) => {
  if (e.target?.id === "mapSearchInput") {
    // نحدّث النتائج فقط حتى لا يفقد الحقل التركيز
    searchQuery = e.target.value;
    document.getElementById("searchResults").innerHTML = renderSearchResults({ lang, countries: COUNTRIES, searchQuery });
  } else if (e.target?.id === "chatInput") {
    chatInput = e.target.value;
  }
});

document.addEventListener("change", (e) => {
  if (e.target?.getAttribute("data-action") === "select-city") {
    cityKey = e.target.value;
    cityMessage = "";
    render();
    return;
  }
  if (e.target?.getAttribute("data-action") === "select-country-dropdown") {
    selectedCountryId = e.target.value;
    selectedPlotIndex = 0;
    render();
  }
});

async function grantFunds() {
  const isAr = lang === "ar";
  const targetEmail = document.getElementById("grantEmail")?.value?.trim();
  const amount = Number(document.getElementById("grantAmount")?.value || 0);
  if (!GRANT_WORKER_URL.startsWith("http")) {
    notice = isAr ? "لم يتم ضبط رابط الـ Worker بعد، فلم يُمنح أي رصيد." : "Worker URL is not set; nothing was granted.";
  } else if (!targetEmail || !(amount > 0)) {
    notice = isAr ? "اكتب البريد وقيمة أكبر من صفر." : "Enter an email and a positive amount.";
  } else {
    try {
      const { data } = await sb.auth.getSession();
      const response = await fetch(GRANT_WORKER_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data?.session?.access_token || ""}` },
        body: JSON.stringify({ targetEmail, amount })
      });
      const result = await response.json().catch(() => ({}));
      notice = response.ok && result.ok
        ? (isAr ? "تم منح الرصيد." : "Funds granted.")
        : `${isAr ? "فشل المنح" : "Grant failed"}: ${result.error || response.status}`;
    } catch (err) {
      notice = `${isAr ? "فشل المنح" : "Grant failed"}: ${err.message}`;
    }
  }
  render();
}

function resetSession() {
  session = profile = loadedUserId = null;
  canSave = false;
  guest = false;
  booting = false;
  cardOpen = false;
  notice = "";
  activeTab = "worldMap";
  state = createDefaultState();
  homeCountryId = selectedCountryId = "EG";
}

document.addEventListener("submit", async (e) => {
  if (e.target?.id === "resetForm") {
    e.preventDefault();
    const { error } = await sb.auth.updateUser({ password: document.getElementById("newPassword").value });
    if (error) {
      notice = error.message;
      render();
      return;
    }
    recovery = false;
    history.replaceState(null, "", location.pathname + location.search);
    loadedUserId = null;
    await boot();
    return;
  }
  if (e.target?.id !== "authForm") return;
  e.preventDefault();
  const email = document.getElementById("authEmail")?.value?.trim();
  const password = document.getElementById("authPassword")?.value || "";
  const res =
    authMode === "signup"
      ? await sb.auth.signUp({ email, password })
      : await sb.auth.signInWithPassword({ email, password });
  if (res.error) {
    notice = res.error.message;
    render();
  } else if (!res.data?.session) {
    notice = lang === "ar" ? "تم إنشاء الحساب. افتح بريدك لتأكيده." : "Account created. Check your email to confirm.";
    render();
  }
});

// لا نستدعي Supabase من داخل هذا الـ callback مباشرة (يسبب تعليق التحميل)
sb.auth.onAuthStateChange((event, nextSession) => {
  session = nextSession;
  if (event === "PASSWORD_RECOVERY") {
    recovery = true;
    booting = false;
    setTimeout(render, 0);
  } else if (event === "SIGNED_OUT") {
    resetSession();
    setTimeout(render, 0);
  } else if ((event === "SIGNED_IN" || event === "INITIAL_SESSION") && !recovery) {
    // تنظيف hash بعد الرجوع من Google
    if (location.hash.includes("access_token")) history.replaceState(null, "", location.pathname + location.search);
    if (!session?.user?.id) {
      booting = false;
      setTimeout(render, 0);
    } else if (session.user.id !== loadedUserId) {
      setTimeout(boot, 0);
    }
  } else if (event === "INITIAL_SESSION") {
    booting = false;
    setTimeout(render, 0);
  }
});

render();
