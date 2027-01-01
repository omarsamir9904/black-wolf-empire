import { LOCALES } from "./locales.js";
import { sb, fetchSave, persistSave } from "./db.js";

const GRANT_WORKER_URL = "PUT_YOUR_WORKER_URL_HERE";

let lang = "ar";
let session = null;
let profile = null;
let notice = "";
let heat = 0;
let state = {
  cash: 1500000,
  media: 10,
  army: 5,
  parcels: 1,
  lawyers: 1,
  staff: 3,
  cases: 0
};

const tr = () => LOCALES[lang];

function syncDirection() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
}

async function boot() {
  const { data } = await sb.auth.getSession();
  session = data.session;
  if (session) {
    const { data: prof } = await sb.from("profiles").select("*").eq("id", session.user.id).single();
    profile = prof;
    const saved = await fetchSave(session.user.id);
    if (saved?.state_json && Object.keys(saved.state_json).length) {
      state = { ...state, ...saved.state_json };
      heat = saved.heat_score ?? 0;
    }
  } else {
    profile = null;
  }
  draw();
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
  if (profile?.role !== "owner" && state.cash < cost) {
    notice = lang === "ar" ? "رصيدك مش مكفي" : "Insufficient cash";
    draw();
    return;
  }
  if (profile?.role !== "owner") state.cash -= cost;
  fn();
  draw();
}

function draw() {
  syncDirection();
  const t = tr();
  const root = document.getElementById("root");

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
        </div>
        <div class="msg">${notice}</div>
      </div>
    `;
    document.getElementById("langBtn").onclick = () => { lang = lang === "ar" ? "en" : "ar"; draw(); };
    document.getElementById("inBtn").onclick = () => auth(em.value, pw.value, false);
    document.getElementById("upBtn").onclick = () => auth(em.value, pw.value, true);
    return;
  }

  root.innerHTML = `
    <div class="bar">
      <h2>${t.appName} ${profile?.role === "owner" ? "👑" : ""}</h2>
      <div class="row">
        <button class="alt" id="langBtn">${t.switchLang}</button>
        <button class="alt" id="outBtn">${t.logout}</button>
      </div>
    </div>

    <div class="box grid">
      <div class="stat"><div>${t.cash}</div><strong>${profile?.role === "owner" ? "∞" : "$" + Number(state.cash).toLocaleString()}</strong></div>
      <div class="stat"><div>${t.media}</div><strong>${state.media}</strong></div>
      <div class="stat"><div>${t.army}</div><strong>${state.army}</strong></div>
      <div class="stat"><div>${t.heat}</div><strong>${heat}</strong></div>
    </div>

    <div class="box">
      <div class="row">
        <button id="oilBtn">${t.buyOil}</button>
        <button id="estateBtn">${t.buyEstate}</button>
        <button id="mediaBtn">${t.buyMedia}</button>
        <button class="alt" id="lawBtn">${t.hireLaw}</button>
        <button class="alt" id="staffBtn">${t.recruitDesk}</button>
        <button class="alt" id="defBtn">${t.defenseContract}</button>
        <button id="saveBtn">${t.saveCloud}</button>
      </div>
      <p>${t.summary(state)}</p>
      <div class="msg">${notice}</div>
    </div>

    ${profile?.role === "owner" ? `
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
  document.getElementById("oilBtn").onclick = () => spend(300000, () => { state.parcels += 1; heat += 4; });
  document.getElementById("estateBtn").onclick = () => spend(450000, () => { state.parcels += 1; state.staff += 4; });
  document.getElementById("mediaBtn").onclick = () => spend(250000, () => { state.media += 15; heat += 3; });
  document.getElementById("lawBtn").onclick = () => spend(120000, () => { state.lawyers += 1; heat = Math.max(0, heat - 8); });
  document.getElementById("staffBtn").onclick = () => spend(80000, () => { state.staff += 5; });
  document.getElementById("defBtn").onclick = () => spend(600000, () => { state.army += 20; state.cases += 1; });

  if (profile?.role === "owner") {
    document.getElementById("grantBtn").onclick = () => sendOwnerGrant(targetMail.value, grantAmt.value);
  }
}

boot();
