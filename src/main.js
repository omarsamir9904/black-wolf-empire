import { LOCALES } from "./locales.js";
import { sb, fetchSave, persistSave } from "./db.js";

const GRANT_WORKER_URL = "PUT_YOUR_WORKER_URL_HERE";
const OWNER_UID = "a4325e0b-7e3a-4bf3-944d-eeadb8c6b9b9";

let lang = "ar";
let session = null;
let profile = null;
let notice = "";
let heat = 0;
let recoveryMode = false;
let booting = false;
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
          state = { ...state, ...saved.state_json };
          heat = saved.heat_score ?? 0;
        }
      } catch (e) {
        console.warn("fetchSave warning:", e);
      }
    } else {
      profile = null;
    }

    if (window.location.hash && (window.location.hash.includes("access_token") || window.location.hash.includes("type=recovery"))) {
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
        <button class="alt" id="saveBtn">${t.saveCloud}</button>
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
