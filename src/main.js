import { LOCALES } from "./locales.js";
import { sb, fetchSave, persistSave } from "./db.js";
import { getAllCountries, BUILDING_TYPES } from "./worldData.js";
import { canBecomeDefenseMinister, runWarOperation } from "./warEngine.js";
import { renderWorldAndCompound } from "./mapView.js";

const GRANT_WORKER_URL = "PUT_YOUR_WORKER_URL_HERE";
const OWNER_UID = "a4325e0b-7e3a-4bf3-944d-eeadb8c6b9b9";

const COUNTRIES = getAllCountries();

let lang = "ar";
let session = null;
let profile = null;
let notice = "";
let heat = 0;
let recoveryMode = false;
let booting = false;
let selectedCountryId = "EG";
let selectedPlotIndex = 0;
let countryFilter = "";
let mapZoom = 1;

let state = {
  cash: 1500000,
  media: 10,
  army: 5,
  parcels: 1,
  lawyers: 1,
  staff: 3,
  cases: 0,
  defenseMinister: false,
  wars: [],
  world: {}
};

const tr = () => LOCALES[lang];
const isOwner = () => profile?.role === "owner" || session?.user?.id === OWNER_UID;

function syncDirection() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
}

function ensureCountryPlots(countryId) {
  if (!state.world || typeof state.world !== "object") state.world = {};
  if (!state.world[countryId]?.plots) {
    state.world[countryId] = {
      plots: Array.from({ length: 6 }, () => ({ type: null, level: 0 }))
    };
  }
  return state.world[countryId];
}

async function boot() {
  if (booting) return;
  booting = true;

  try {
    const { data, error } = await sb.auth.getSession();
    if (error) {
      notice = error.message;
      session = null;
      profile = null;
      draw();
      return;
    }

    session = data.session;

    if (session) {
      const { data: prof, error: profError } = await sb
        .from("profiles")
        .select("*")
        .eq("id", session.user.id)
        .maybeSingle();

      if (profError) {
        console.warn("profile fetch warning:", profError.message);
      }

      profile = prof || null;

      if (!profile && session.user.id === OWNER_UID) {
        profile = { id: session.user.id, role: "owner" };
      }

      try {
        const saved = await fetchSave(session.user.id);
        if (saved?.state_json && Object.keys(saved.state_json).length) {
          state = {
            ...state,
            ...saved.state_json,
            world: saved.state_json.world || {},
            wars: Array.isArray(saved.state_json.wars) ? saved.state_json.wars : []
          };
          heat = saved.heat_score ?? 0;
        }
      } catch (e) {
        console.warn("fetchSave warning:", e);
      }

      ensureCountryPlots(selectedCountryId);
    } else {
      profile = null;
    }

    if (
      window.location.hash &&
      (window.location.hash.includes("access_token") || window.location.hash.includes("type=recovery"))
    ) {
      window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
    }

    draw();
  } finally {
    booting = false;
  }
}

async function auth(email, password, signup) {
  notice = "";
  const res = signup
    ? await sb.auth.signUp({ email, password })
    : await sb.auth.signInWithPassword({ email, password });
  if (res.error) {
    notice = res.error.message;
    draw();
    return;
  }
  await boot();
}

async function signInWithGoogle() {
  notice = "";
  const { error } = await sb.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: window.location.origin
    }
  });
  if (error) {
    notice = error.message;
    draw();
  }
}

async function resetPassword(email) {
  notice = "";
  const cleanEmail = (email || "").trim();
  if (!cleanEmail) {
    notice = lang === "ar" ? "اكتب البريد الإلكتروني الأول" : "Enter your email first";
    draw();
    return;
  }
  const { error } = await sb.auth.resetPasswordForEmail(cleanEmail, {
    redirectTo: window.location.origin
  });
  notice = error
    ? error.message
    : (lang === "ar" ? "تم إرسال رابط استعادة كلمة السر لبريدك" : "Reset link sent to your email");
  draw();
}

async function updateRecoveredPassword(newPassword) {
  notice = "";
  if (!newPassword || newPassword.length < 6) {
    notice = lang === "ar" ? "كلمة السر لازم تكون 6 أحرف على الأقل" : "Password must be at least 6 characters";
    draw();
    return;
  }
  const { error } = await sb.auth.updateUser({ password: newPassword });
  if (error) {
    notice = error.message;
    draw();
    return;
  }
  recoveryMode = false;
  notice = lang === "ar" ? "تم تحديث كلمة السر بنجاح ✅" : "Password updated ✅";
  await boot();
}

async function saveGame() {
  if (!session) return;
  await persistSave(session.user.id, state, heat);
  notice = tr().savedOk;
  draw();
}

async function sendOwnerGrant(targetEmail, amount) {
  const res = await fetch(GRANT_WORKER_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`
    },
    body: JSON.stringify({ targetEmail, amount: Number(amount) })
  });
  const json = await res.json();
  if (json.ok) {
    if (targetEmail.trim().toLowerCase() === session.user.email.toLowerCase()) {
      state.cash += Number(amount);
      await persistSave(session.user.id, state, heat);
    }
    notice = `Granted $${Number(amount).toLocaleString()} ✅`;
  } else {
    notice = json.error || "Grant failed";
  }
  draw();
}

function spend(cost, fn) {
  if (!isOwner() && state.cash < cost) {
    notice = lang === "ar" ? "رصيدك مش مكفي" : "Insufficient cash";
    draw();
    return;
  }
  if (!isOwner()) state.cash -= cost;
  fn();
  draw();
}

function buildOnSelectedPlot(buildingKey) {
  const b = BUILDING_TYPES[buildingKey];
  if (!b) return;

  const countryData = ensureCountryPlots(selectedCountryId);
  const plot = countryData.plots[selectedPlotIndex] || { type: null, level: 0 };

  spend(b.cost, () => {
    const isUpgrade = plot.type === buildingKey;
    countryData.plots[selectedPlotIndex] = {
      type: buildingKey,
      level: isUpgrade ? (plot.level || 1) + 1 : 1
    };
    state.parcels = (state.parcels ?? 0) + (isUpgrade ? 0 : 1);
    if (buildingKey === "media") state.media += 10;
    if (buildingKey === "security") {
      state.army += 5;
      state.lawyers += 1;
    }
    if (buildingKey === "compound") state.staff += 4;
    heat = Math.max(0, Math.min(100, heat + b.heat));
    notice = lang === "ar"
      ? `تم بناء/ترقية ${b.ar} في قطعة #${selectedPlotIndex + 1}`
      : `Built/upgraded ${b.en} on Plot #${selectedPlotIndex + 1}`;
  });
}

function appointDefenseMinister() {
  if (!canBecomeDefenseMinister(state, profile)) {
    notice = lang === "ar"
      ? "تحتاج جيش 25+ ونفوذ 20+ وقطعتين على الأقل لتولي المنصب"
      : "Requires Army 25+, Media 20+, and 2+ parcels";
    draw();
    return;
  }
  state.defenseMinister = true;
  notice = lang === "ar" ? "تم تعيينك وزيراً للدفاع 🎖️" : "Appointed Defense Minister 🎖️";
  draw();
}

function triggerWar(opType) {
  const country = COUNTRIES.find((c) => c.id === selectedCountryId) || COUNTRIES[0];
  const result = runWarOperation({
    country,
    opType,
    state,
    heat,
    isOwner: isOwner()
  });
  state = result.state;
  heat = result.heat;
  notice = lang === "ar" ? result.messageAr : result.messageEn;
  draw();
}

function draw() {
  syncDirection();
  const t = tr();
  const root = document.getElementById("root");
  if (!root) return;

  if (recoveryMode) {
    root.innerHTML = `
      <div class="bar">
        <h2>${t.appName}</h2>
        <button class="alt" id="langBtn">${t.switchLang}</button>
      </div>
      <div class="box">
        <h3>${lang === "ar" ? "تعيين كلمة سر جديدة" : "Set New Password"}</h3>
        <input id="newPw" type="password" placeholder="${lang === "ar" ? "كلمة السر الجديدة" : "New password"}" />
        <div class="row">
          <button id="savePwBtn">${lang === "ar" ? "حفظ كلمة السر" : "Save Password"}</button>
          <button class="alt" id="cancelPwBtn">${lang === "ar" ? "إلغاء" : "Cancel"}</button>
        </div>
        <div class="msg">${notice}</div>
      </div>
    `;
    document.getElementById("langBtn").onclick = () => { lang = lang === "ar" ? "en" : "ar"; draw(); };
    document.getElementById("savePwBtn").onclick = () => updateRecoveredPassword(document.getElementById("newPw").value);
    document.getElementById("cancelPwBtn").onclick = () => { recoveryMode = false; notice = ""; draw(); };
    return;
  }

  if (!session) {
    root.innerHTML = `
      <div class="bar">
        <h2>${t.appName}</h2>
        <button class="alt" id="langBtn">${t.switchLang}</button>
      </div>
      <div class="box">
        <h3>${t.signInTitle}</h3>
        <input id="em" type="email" placeholder="email@example.com" />
        <input id="pw" type="password" placeholder="password" />
        <div class="row">
          <button id="inBtn">${t.login}</button>
          <button class="alt" id="upBtn">${t.register}</button>
          <button class="alt" id="googleBtn">${lang === "ar" ? "دخول بجوجل" : "Sign in with Google"}</button>
          <button class="alt" id="resetBtn">${lang === "ar" ? "نسيت كلمة السر" : "Forgot password"}</button>
        </div>
        <div class="msg">${notice}</div>
      </div>
    `;
    document.getElementById("langBtn").onclick = () => { lang = lang === "ar" ? "en" : "ar"; draw(); };
    document.getElementById("inBtn").onclick = () => auth(document.getElementById("em").value, document.getElementById("pw").value, false);
    document.getElementById("upBtn").onclick = () => auth(document.getElementById("em").value, document.getElementById("pw").value, true);
    document.getElementById("googleBtn").onclick = signInWithGoogle;
    document.getElementById("resetBtn").onclick = () => resetPassword(document.getElementById("em").value);
    return;
  }

  const filteredCountries = COUNTRIES.filter((c) => {
    const q = countryFilter.trim().toLowerCase();
    if (!q) return true;
    return c.nameAr.toLowerCase().includes(q) || c.nameEn.toLowerCase().includes(q) || c.id.toLowerCase().includes(q);
  });

  const mapSectionHtml = renderWorldAndCompound({
    lang,
    countries: filteredCountries.length ? filteredCountries : COUNTRIES,
    selectedCountryId,
    selectedPlotIndex,
    worldState: state.world || {},
    defenseMinister: Boolean(state.defenseMinister),
    canAppointMinister: canBecomeDefenseMinister(state, profile),
    isOwner: isOwner(),
    notice,
    zoom: mapZoom
  });

  root.innerHTML = `
    <div class="bar">
      <h2>${t.appName} ${isOwner() ? "👑" : ""} ${state.defenseMinister ? "🎖️" : ""}</h2>
      <div class="row">
        <button class="alt" id="saveBtn">${t.saveCloud}</button>
        <button class="alt" id="langBtn">${t.switchLang}</button>
        <button class="alt" id="outBtn">${t.logout}</button>
      </div>
    </div>

    <div class="box grid">
      <div class="stat"><div>${t.cash}</div><strong>${isOwner() ? "∞" : "$" + Number(state.cash).toLocaleString()}</strong></div>
      <div class="stat"><div>${t.media}</div><strong>${state.media}</strong></div>
      <div class="stat"><div>${t.army}</div><strong>${state.army}</strong></div>
      <div class="stat"><div>${t.heat}</div><strong>${heat}</strong></div>
    </div>

    ${mapSectionHtml}

    <div class="box">
      <div class="row">
        <button class="alt" id="lawBtn">${t.hireLaw}</button>
        <button class="alt" id="staffBtn">${t.recruitDesk}</button>
        <button class="alt" id="defBtn">${t.defenseContract}</button>
      </div>
      <p>${t.summary(state)}</p>
    </div>

    ${isOwner() ? `
      <div class="box">
        <h3>${t.ownerTitle}</h3>
        <input id="targetMail" type="email" placeholder="${t.targetEmail}" />
        <input id="grantAmt" type="number" value="10000000" />
        <button id="grantBtn">${t.grantMoney}</button>
      </div>
    ` : ""}
  `;

  document.getElementById("langBtn").onclick = () => { lang = lang === "ar" ? "en" : "ar"; draw(); };
  document.getElementById("outBtn").onclick = async () => { await sb.auth.signOut(); await boot(); };
  document.getElementById("saveBtn").onclick = saveGame;

  document.getElementById("lawBtn").onclick = () => spend(120000, () => { state.lawyers += 1; heat = Math.max(0, heat - 8); });
  document.getElementById("staffBtn").onclick = () => spend(80000, () => { state.staff += 5; });
  document.getElementById("defBtn").onclick = () => spend(600000, () => { state.army += 20; state.cases += 1; });

  const searchInput = document.getElementById("countrySearch");
  if (searchInput) {
    searchInput.value = countryFilter;
    searchInput.oninput = (e) => {
      countryFilter = e.target.value;
      draw();
    };
  }

  document.querySelectorAll(".map-country[data-cid]").forEach((node) => {
    node.onclick = () => {
      selectedCountryId = node.dataset.cid;
      selectedPlotIndex = 0;
      ensureCountryPlots(selectedCountryId);
      draw();
    };
  });

  const zoomInBtn = document.getElementById("zoomInBtn");
  if (zoomInBtn) {
    zoomInBtn.onclick = () => {
      mapZoom = Math.min(1.8, Number((mapZoom + 0.2).toFixed(1)));
      draw();
    };
  }

  const zoomOutBtn = document.getElementById("zoomOutBtn");
  if (zoomOutBtn) {
    zoomOutBtn.onclick = () => {
      mapZoom = Math.max(1, Number((mapZoom - 0.2).toFixed(1)));
      draw();
    };
  }

  document.querySelectorAll(".chip[data-cid]").forEach((btn) => {
    btn.onclick = () => {
      selectedCountryId = btn.dataset.cid;
      selectedPlotIndex = 0;
      ensureCountryPlots(selectedCountryId);
      draw();
    };
  });

  document.querySelectorAll(".plot-card[data-plot]").forEach((card) => {
    card.onclick = () => {
      selectedPlotIndex = Number(card.dataset.plot) || 0;
      notice = lang === "ar" ? `تم اختيار قطعة #${selectedPlotIndex + 1}` : `Selected Plot #${selectedPlotIndex + 1}`;
      draw();
    };
  });

  document.querySelectorAll(".build-btn[data-btype]").forEach((btn) => {
    btn.onclick = () => buildOnSelectedPlot(btn.dataset.btype);
  });

  const ministerBtn = document.getElementById("appointMinisterBtn");
  if (ministerBtn) ministerBtn.onclick = appointDefenseMinister;

  const warDetBtn = document.getElementById("warDetBtn");
  if (warDetBtn) warDetBtn.onclick = () => triggerWar("deterrence");

  const warPartBtn = document.getElementById("warPartBtn");
  if (warPartBtn) warPartBtn.onclick = () => triggerWar("partial");

  const warInvBtn = document.getElementById("warInvBtn");
  if (warInvBtn) warInvBtn.onclick = () => triggerWar("invasion");

  if (isOwner()) {
    document.getElementById("grantBtn").onclick = () => {
      const targetMail = document.getElementById("targetMail").value;
      const grantAmt = document.getElementById("grantAmt").value;
      sendOwnerGrant(targetMail, grantAmt);
    };
  }
}

sb.auth.onAuthStateChange(async (event, nextSession) => {
  session = nextSession;
  if (event === "PASSWORD_RECOVERY") {
    recoveryMode = true;
    draw();
    return;
  }
  if (event === "SIGNED_IN" && session) {
    await boot();
    return;
  }
  if (!session) {
    profile = null;
    recoveryMode = false;
    draw();
  }
});

boot();
