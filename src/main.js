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
import { renderWorldMapSection, renderCompoundSection } from "./mapView.js";

const GRANT_WORKER_URL = "PUT_YOUR_WORKER_URL_HERE";
const OWNER_UID = "a4325e0b-7e3a-4bf3-8630-07450a69e4be";

const COUNTRIES = getAllCountries();

let lang = "ar";
let authMode = "signin";
let session = null;
let profile = null;
let notice = "";
let booting = false;

let activeTab = "worldMap";
let homeCountryId = "EG";
let selectedCountryId = "EG";
let selectedPlotIndex = 0;
let searchQuery = "";
let continentFilter = "all";
let mapZoom = 1;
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
  return Boolean(session?.user?.id && session.user.id === OWNER_UID);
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

function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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
  if (!session?.user?.id) return;
  try {
    enforceOwnerInfiniteResources();
    state.homeCountryId = homeCountryId;
    await persistSave?.(session.user.id, state, Number(state.heat || 0));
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

async function loadSessionAndSave() {
  booting = true;
  render();
  try {
    const { data } = await sb.auth.getSession();
    session = data?.session || null;
    if (session?.user?.id) {
      const saved = await fetchSave?.(session.user.id);
      if (saved?.state_json) {
        state = normalizeState(saved.state_json);
        if (typeof saved.heat_score === "number") {
          state.heat = saved.heat_score;
        }
        homeCountryId = state.homeCountryId || "EG";
        selectedCountryId = homeCountryId;
      }
      enforceOwnerInfiniteResources();
      profile = { email: session.user.email };
    }
  } catch (err) {
    notice = err?.message || "";
  } finally {
    booting = false;
    render();
  }
}

function renderAuthScreen() {
  const L = t();
  const isAr = lang === "ar";
  return `
    <div class="box" style="max-width:460px;margin:40px auto">
      <div class="bar">
        <div>
          <h2>${esc(L.brand)}</h2>
          <div style="font-size:12px;color:var(--text-muted)">${esc(L.tagline)}</div>
        </div>
        <button type="button" class="alt" data-action="toggle-lang">${esc(L.langToggle)}</button>
      </div>
      <h3 style="margin-top:12px">${esc(L.loginTitle)}</h3>
      <form id="authForm">
        <input id="authEmail" type="email" required placeholder="${esc(L.email)}" />
        <input id="authPassword" type="password" required placeholder="${esc(L.password)}" />
        <div class="row" style="margin-top:6px">
          <button type="submit">${authMode === "signup" ? esc(L.signUp) : esc(L.signIn)}</button>
          <button type="button" class="alt" data-action="switch-auth">${authMode === "signup" ? esc(L.signIn) : esc(L.signUp)}</button>
          <button type="button" class="alt" data-action="google-login">${esc(L.googleSignIn)}</button>
        </div>
      </form>
      <div class="msg">${esc(notice || (isAr ? "يمكنك أيضاً دخول المعاينة المحلية." : "Local preview available."))}</div>
      <div style="margin-top:8px">
        <button type="button" class="alt" data-action="guest-preview">${isAr ? "معاينة فورية" : "Instant Preview"}</button>
      </div>
    </div>
  `;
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

function renderTabContent() {
  const L = t();
  const isAr = lang === "ar";
  const owner = isOwnerUser();
  const uid = session?.user?.id || "player";
  const country = getCountryById(selectedCountryId);
  const cs = state.world[country.id] || { plots: [] };

  if (activeTab === "worldMap") {
    return renderWorldMapSection({
      lang,
      t: L,
      countries: COUNTRIES,
      worldState: state.world,
      selectedCountryId,
      homeCountryId,
      searchQuery,
      continentFilter,
      zoom: mapZoom,
      userId: uid,
      isOwner: owner
    });
  }

  if (activeTab === "store") {
    return renderStoreTab();
  }

  if (activeTab === "parcelMap" || activeTab === "buyLand" || activeTab === "buildEstate") {
    const compoundHtml = renderCompoundSection({
      lang,
      t: L,
      countryId: selectedCountryId,
      worldState: state.world,
      selectedPlotIndex,
      userId: uid,
      isOwner: owner
    });

    if (activeTab !== "buildEstate") return compoundHtml;

    const buildingCards = BUILDING_TYPES.map(
      (b) => `
      <div class="stat">
        <strong>${esc(isAr ? b.nameAr : b.nameEn)}</strong>
        <div>${isAr ? "التكلفة" : "Cost"}: $${b.baseCost.toLocaleString()}</div>
        <div>${isAr ? "الدخل" : "Income"}: $${b.baseIncome.toLocaleString()}</div>
        <button type="button" style="margin-top:6px" data-action="set-building-type" data-building="${b.id}">${isAr ? "تعيين للقطعة الحالية" : "Assign to Plot"}</button>
      </div>
    `
    ).join("");

    return `
      ${compoundHtml}
      <div class="box">
        <h3>${esc(L.buildEstate)}</h3>
        <div class="grid" style="margin-top:10px">${buildingCards}</div>
      </div>
    `;
  }

  if (activeTab === "politics" || activeTab === "defense") {
    const cards = CABINET_ROLES.filter((r) => (activeTab === "defense" ? r.id === "defense" || r.id === "president" : true))
      .map((role) => {
        const active = Boolean(state.cabinet?.[role.id]);
        const eligible = canAssumeRole(state, role.id, owner);
        return `
          <div class="stat">
            <div class="bar">
              <strong>${esc(isAr ? role.nameAr : role.nameEn)}</strong>
              <span class="badge-owner">${active ? (isAr ? "في المنصب" : "Active") : (isAr ? "شاغر" : "Vacant")}</span>
            </div>
            <div>${esc(isAr ? role.bonusAr : role.bonusEn)}</div>
            <div>Cash: $${role.cash.toLocaleString()} | Army: ${role.army.toLocaleString()} | Media: ${role.media}</div>
            <button type="button" style="margin-top:6px" ${!eligible && !active ? "disabled" : ""} data-action="toggle-role" data-role="${role.id}">
              ${active ? (isAr ? "إعفاء من المنصب" : "Step Down") : (isAr ? "تولي المنصب" : "Assume Role")}
            </button>
          </div>
        `;
      })
      .join("");

    return `
      <div class="box">
        <h2>${activeTab === "defense" ? esc(L.defense) : esc(L.politics)}</h2>
        <div class="grid" style="margin-top:12px">${cards}</div>
      </div>
    `;
  }

  if (activeTab === "wars") {
    const modesHtml = Object.values(WAR_MODES)
      .map(
        (m) => `
        <button type="button" class="alt ${selectedWarMode === m.id ? "active" : ""}" data-action="select-war-mode" data-mode="${m.id}">
          ${esc(isAr ? m.labelAr : m.labelEn)} (${m.armyCost.toLocaleString()})
        </button>
      `
      )
      .join("");

    return `
      <div class="box">
        <div class="bar">
          <h2>${esc(L.wars)} — ${country.flag} ${esc(isAr ? country.nameAr : country.nameEn)}</h2>
          <select data-action="select-country-dropdown">
            ${COUNTRIES.map((c) => `<option value="${c.id}" ${c.id === country.id ? "selected" : ""}>${c.flag} ${esc(isAr ? c.nameAr : c.nameEn)}</option>`).join("")}
          </select>
        </div>
        <div class="row" style="margin:12px 0">${modesHtml}</div>
        <div class="row">
          <button type="button" class="danger" data-action="launch-war">${isAr ? "تنفيذ العملية العسكرية" : "Launch Operation"}</button>
          <button type="button" class="alt" data-action="toggle-sanction">${cs.sanctioned ? (isAr ? "رفع العقوبات" : "Lift Sanctions") : (isAr ? "فرض عقوبات" : "Sanction")}</button>
          <button type="button" class="emerald" data-action="toggle-alliance">${cs.allied ? (isAr ? "فسخ التحالف" : "Break Pact") : esc(L.allianceBtn)}</button>
        </div>
      </div>
    `;
  }

  if (activeTab === "economy") {
    return `
      <div class="box">
        <h2>${esc(L.economy)}</h2>
        <div class="grid" style="margin-top:10px">
          <div class="stat"><div>${isAr ? "الدخل الدوري" : "Cycle Income"}</div><strong>$${calculateCycleIncome().toLocaleString()}</strong></div>
          <div class="stat"><div>${isAr ? "القطع المملوكة" : "Owned Parcels"}</div><strong>${countOwnedParcels()}</strong></div>
          <div class="stat"><div>${esc(L.resHeat)}</div><strong>${owner ? 0 : state.heat}%</strong></div>
        </div>
        <div class="row" style="margin-top:12px">
          <button type="button" class="emerald" data-action="collect-income">${isAr ? "تحصيل العوائد" : "Collect Revenue"}</button>
          <button type="button" class="alt" data-action="hire-lawyers">${isAr ? "تعيين فريق قانوني ($75K)" : "Hire Lawyers ($75K)"}</button>
          <button type="button" class="alt" data-action="boost-media">${isAr ? "حملة إعلامية ($60K)" : "Media Campaign ($60K)"}</button>
        </div>
      </div>
    `;
  }

  if (activeTab === "ownerConsole") {
    return `
      <div class="box">
        <h2>${esc(L.ownerConsole)}</h2>
        <div class="msg">${owner ? (isAr ? "حساب المالك مفعّل: الموارد لا تنفد." : "Owner active: infinite resources.") : (isAr ? "بعض صلاحيات المنح تتطلب حساب المالك أو Worker." : "Granting requires Owner or Worker.")}</div>
        <div class="row" style="margin-top:10px">
          <input id="grantEmail" type="email" placeholder="${esc(L.grantEmail)}" style="max-width:260px;margin:0" />
          <input id="grantAmount" type="number" value="500000" style="max-width:160px;margin:0" />
          <button type="button" data-action="grant-funds">${esc(L.grantBtn)}</button>
        </div>
      </div>
    `;
  }

  if (activeTab === "settings") {
    return `
      <div class="box">
        <h2>${esc(L.settings)}</h2>
        <div class="row" style="margin-top:10px">
          <button type="button" class="alt" data-action="toggle-lang">${esc(L.langToggle)}</button>
          <button type="button" class="emerald" data-action="save-cloud">${esc(L.saveNow)}</button>
        </div>
      </div>
    `;
  }

  const standings = [
    { name: isAr ? "إمبراطورية الذئب الأسود" : "Black Wolf Empire", score: 100 + countOwnedParcels() * 18 },
    { name: "US Bloc", score: 92 },
    { name: "CN Bloc", score: 88 },
    { name: "EU Pact", score: 81 }
  ];

  return `
    <div class="box">
      <h2>${esc(t()[activeTab] || activeTab)}</h2>
      <div class="grid" style="margin-top:10px">
        ${standings.map((s, i) => `<div class="stat"><div>#${i + 1}</div><strong>${esc(s.name)} — ${s.score}</strong></div>`).join("")}
      </div>
      <div class="row" style="margin-top:12px">
        <button type="button" class="emerald" data-action="claim-reward">${isAr ? "استلام مكافأة (+$120K)" : "Claim Reward (+$120K)"}</button>
      </div>
    </div>
  `;
}

function renderApp() {
  enforceOwnerInfiniteResources();
  const L = t();
  const isAr = lang === "ar";
  const owner = isOwnerUser();
  const home = getCountryById(homeCountryId);

  const navTabs = [
    ["worldMap", L.worldMap],
    ["parcelMap", L.parcelMap],
    ["buyLand", L.buyLand],
    ["buildEstate", L.buildEstate],
    ["economy", L.economy],
    ["politics", L.politics],
    ["defense", L.defense],
    ["wars", L.wars],
    ["alliances", L.alliances],
    ["leaderboard", L.leaderboard],
    ["missions", L.missions],
    ["rewards", L.rewards],
    ["store", L.store],
    ["settings", L.settings],
    ...(owner || !session ? [["ownerConsole", L.ownerConsole]] : [])
  ];

  const feedHtml = (state.events || [])
    .slice(0, 8)
    .map((ev) => `<div class="feed-item ${ev.type || ""}">${esc(isAr ? ev.textAr : ev.textEn)}</div>`)
    .join("");

  const chatHtml = chatMessages
    .slice(-5)
    .map((m) => `<div class="feed-item"><strong>${esc(m.user)}:</strong> ${esc(isAr ? m.textAr || m.textEn : m.textEn || m.textAr)}</div>`)
    .join("");

  return `
    <div class="box bar">
      <div class="row">
        <div>
          <h2>${esc(L.brand)}</h2>
          <div style="font-size:12px;color:var(--text-muted)">${home.flag} ${esc(isAr ? home.nameAr : home.nameEn)} • ${esc(L.tagline)}</div>
        </div>
        ${owner ? `<span class="badge-owner">${esc(L.ownerBadge)}</span>` : ""}
      </div>
      <div class="row">
        <button type="button" class="alt" data-action="toggle-lang">${esc(L.langToggle)}</button>
        <button type="button" class="emerald" data-action="save-cloud">${esc(L.saveNow)}</button>
        ${session ? `<button type="button" class="alt" data-action="sign-out">${esc(L.signOut)}</button>` : ""}
      </div>
    </div>

    <div class="box grid">
      <div class="stat"><div>${L.resCash}</div><strong>${owner ? L.infiniteCash : `$${Number(state.cash || 0).toLocaleString()}`}</strong></div>
      <div class="stat"><div>${L.resMedia}</div><strong>${owner ? "∞" : Number(state.media || 0)}</strong></div>
      <div class="stat"><div>${L.resArmy}</div><strong>${owner ? "∞" : Number(state.army || 0).toLocaleString()}</strong></div>
      <div class="stat"><div>${L.resParcels}</div><strong>${countOwnedParcels()}</strong></div>
      <div class="stat"><div>${L.resLawyers}</div><strong>${owner ? "∞" : Number(state.lawyers || 0)}</strong></div>
      <div class="stat"><div>${L.resStaff}</div><strong>${owner ? "∞" : Number(state.staff || 0)}</strong></div>
      <div class="stat"><div>${L.resCases}</div><strong>${Number(state.cases || 0)}</strong></div>
      <div class="stat"><div>${L.resHeat}</div><strong>${Number(state.heat || 0)}%</strong></div>
    </div>

    <div class="empire-shell">
      <div class="box side-nav">
        ${navTabs.map(([id, label]) => `<button type="button" class="alt ${activeTab === id ? "active" : ""}" data-tab="${id}">${esc(label)}</button>`).join("")}
      </div>

      <div>
        ${renderTabContent()}
        ${notice ? `<div class="box msg">${esc(notice)}</div>` : ""}
      </div>

      <div class="box">
        <h3>${esc(L.globalEvents)}</h3>
        <div class="feed-list" style="margin-top:8px">${feedHtml}</div>
        <h3 style="margin-top:14px">${esc(L.topEmpires)}</h3>
        <div class="feed-list" style="margin-top:8px">
          <div class="feed-item safe">1. Black Wolf Empire (${home.id})</div>
          <div class="feed-item">2. US Bloc</div>
          <div class="feed-item war">3. CN Bloc</div>
        </div>
      </div>
    </div>

    <div class="box">
      <div class="bar">
        <div class="row">
          <span class="badge-owner status-war">${esc(L.urgentTicker)}</span>
          <span style="font-size:13px">${esc(state.events?.[0]?.[isAr ? "textAr" : "textEn"] || L.tagline)}</span>
        </div>
        <div class="row" style="font-size:12px;color:var(--text-muted)">
          <span class="badge-owner status-safe">${esc(L.connected)}</span>
          <span>${esc(L.worldClock)}: ${new Date().toUTCString().slice(17, 22)} UTC</span>
        </div>
      </div>
      <div class="feed-list" style="margin-top:8px">${chatHtml}</div>
      <div class="row" style="margin-top:8px">
        <input id="chatInput" type="text" value="${esc(chatInput)}" placeholder="${esc(L.publicChat)}..." style="flex:1;margin:0" />
        <button type="button" data-action="send-chat">${isAr ? "إرسال" : "Send"}</button>
      </div>
    </div>
  `;
}

function render() {
  const root = document.getElementById("root");
  if (!root) return;
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  root.innerHTML = booting
    ? `<div class="box"><h3>${lang === "ar" ? "جاري تحميل الإمبراطورية..." : "Loading Empire..."}</h3></div>`
    : !session && activeTab !== "preview"
      ? renderAuthScreen()
      : renderApp();
}

document.addEventListener("click", async (e) => {
  const target = e.target.closest("button, [data-country-id], [data-plot-index]");
  if (!target) return;

  const countryNodeId = target.getAttribute("data-country-id");
  if (countryNodeId) {
    selectedCountryId = countryNodeId;
    selectedPlotIndex = 0;
    notice = "";
    render();
    return;
  }

  const plotIdxAttr = target.getAttribute("data-plot-index");
  if (plotIdxAttr !== null && !target.getAttribute("data-action")) {
    selectedPlotIndex = Number(plotIdxAttr) || 0;
    render();
    return;
  }

  const tab = target.getAttribute("data-tab");
  if (tab) {
    activeTab = tab;
    notice = "";
    render();
    return;
  }

  const continent = target.getAttribute("data-continent");
  if (continent) {
    continentFilter = continent;
    render();
    return;
  }

  const zoom = target.getAttribute("data-zoom");
  if (zoom === "in") mapZoom = Math.min(2.4, Number((mapZoom + 0.2).toFixed(1)));
  if (zoom === "out") mapZoom = Math.max(0.8, Number((mapZoom - 0.2).toFixed(1)));
  if (zoom === "reset") mapZoom = 1;
  if (zoom) {
    render();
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
    activeTab = "preview";
    render();
  } else if (action === "google-login") {
    await sb.auth.signInWithOAuth({ provider: "google" });
  } else if (action === "sign-out") {
    await sb.auth.signOut();
    session = null;
    activeTab = "worldMap";
    render();
  } else if (action === "save-cloud") {
    await saveCloud(false);
  } else if (action === "set-home") {
    homeCountryId = target.getAttribute("data-country") || selectedCountryId;
    state.homeCountryId = homeCountryId;
    pushEvent("safe", `تم تعيين ${homeCountryId} كمقر للإمبراطورية.`, `Home set to ${homeCountryId}.`);
    await saveCloud(true);
    render();
  } else if (action === "back-to-map") {
    activeTab = "worldMap";
    render();
  } else if (action === "open-war") {
    selectedCountryId = target.getAttribute("data-country") || selectedCountryId;
    activeTab = "wars";
    render();
  } else if (action === "select-war-mode") {
    selectedWarMode = target.getAttribute("data-mode") || "partial";
    render();
  } else if (action === "toggle-alliance") {
    const cid = target.getAttribute("data-country") || selectedCountryId;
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
    const cid = target.getAttribute("data-country") || selectedCountryId;
    const pidx = Number(target.getAttribute("data-plot") ?? selectedPlotIndex);
    const cs = state.world[cid];
    const plot = cs?.plots?.[pidx];
    if (!plot) return;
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
    const cid = target.getAttribute("data-country") || selectedCountryId;
    const pidx = Number(target.getAttribute("data-plot") ?? selectedPlotIndex);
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
    const cid = target.getAttribute("data-country") || selectedCountryId;
    const pidx = Number(target.getAttribute("data-plot") ?? selectedPlotIndex);
    const plot = state.world[cid]?.plots?.[pidx];
    if (!plot) return;
    const cost = getUpgradeCost(plot);
    if (!owner && state.cash < cost) {
      notice = lang === "ar" ? "الرصيد غير كافٍ للترقية." : "Insufficient cash to upgrade.";
      render();
      return;
    }
    if (!owner) state.cash -= cost;
    plot.buildingId = plot.buildingId || plot.suggestedType || "compound";
    plot.level = Number(plot.level || 0) + 1;
    plot.ownerId = plot.ownerId || uid;
    enforceOwnerInfiniteResources();
    pushEvent("safe", `ترقية مشروع في ${cid} إلى مستوى ${plot.level}.`, `Upgraded project in ${cid} to Lv.${plot.level}.`);
    await saveCloud(true);
    render();
  } else if (action === "set-building-type") {
    const bId = target.getAttribute("data-building");
    const plot = state.world[selectedCountryId]?.plots?.[selectedPlotIndex];
    if (plot && bId) {
      plot.suggestedType = bId;
      if (!plot.buildingId) plot.buildingId = bId;
      notice = lang === "ar" ? "تم تعيين نوع المشروع للقطعة." : "Project type assigned.";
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
    render();
  } else if (action === "boost-media") {
    if (!owner && state.cash < 60000) return;
    if (!owner) state.cash -= 60000;
    state.media += 15;
    enforceOwnerInfiniteResources();
    render();
  } else if (action === "claim-reward") {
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
  } else if (action === "grant-funds") {
    const email = document.getElementById("grantEmail")?.value?.trim();
    const amount = Number(document.getElementById("grantAmount")?.value || 0);
    if (GRANT_WORKER_URL.startsWith("http")) {
      await fetch(GRANT_WORKER_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, amount })
      });
    } else if (owner) {
      enforceOwnerInfiniteResources();
    }
    notice = lang === "ar" ? "تم تنفيذ أمر المنح." : "Grant processed.";
    render();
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
    searchQuery = e.target.value;
    render();
  } else if (e.target?.id === "chatInput") {
    chatInput = e.target.value;
  }
});

document.addEventListener("change", (e) => {
  if (e.target?.getAttribute("data-action") === "select-country-dropdown") {
    selectedCountryId = e.target.value;
    selectedPlotIndex = 0;
    render();
  }
});

document.addEventListener("submit", async (e) => {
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
    return;
  }
  await loadSessionAndSave();
});

sb.auth.onAuthStateChange(async (_event, nextSession) => {
  session = nextSession;
  if (session?.user?.id) {
    await loadSessionAndSave();
  } else {
    render();
  }
});

loadSessionAndSave();
