// مدينتك: بناء مبانٍ وطرق، وظائف وبطالة ورضا الشعب
const N = 18, TW = 96, TH = 48, W = N * TW + 40, H = N * TH + 150;
const OX = W / 2, OY = 120;

const TYPES = {
  road: { ar: "طريق", en: "Road", icon: "🛣️", cost: 5000 },
  house: { ar: "بيوت", en: "Houses", icon: "🏠", cost: 30000, residents: 40 },
  tower: { ar: "عمارة", en: "Apartments", icon: "🏢", cost: 90000, residents: 150 },
  factory: { ar: "مصنع", en: "Factory", icon: "🏭", cost: 120000, jobs: 60 },
  office: { ar: "برج تجاري", en: "Office tower", icon: "🏙️", cost: 180000, jobs: 90 },
  power: { ar: "كهربا", en: "Power plant", icon: "⚡", cost: 80000, jobs: 10 },
  school: { ar: "مدرسة", en: "School", icon: "🏫", cost: 60000, jobs: 15, happy: 7 },
  hospital: { ar: "مستشفى", en: "Hospital", icon: "🏥", cost: 90000, jobs: 20, happy: 9 },
  police: { ar: "شرطة", en: "Police", icon: "🚓", cost: 50000, jobs: 15, happy: 5 },
  park: { ar: "حديقة", en: "Park", icon: "🌳", cost: 15000, happy: 3 },
  erase: { ar: "هدم", en: "Demolish", icon: "🧨", cost: 0 }
};

let tool = "road";
let frame = 0;

let cityId = "EG"; // الدولة التي نعرض مدينتها
export function setCity(id) {
  cityId = id;
}

// مدينة مستقلة لكل دولة، مع نقل المدينة القديمة (10×10) إلى المساحة الأكبر
function cityOf(state) {
  state.cities = state.cities || {};
  if (state.city?.grid) {
    const grid = Array(N * N).fill(null);
    state.city.grid.forEach((type, i) => (grid[Math.floor(i / 10) * N + (i % 10)] = type));
    state.cities[state.homeCountryId || cityId] = { grid, lastTax: state.city.lastTax || 0 };
    delete state.city;
  }
  state.cities[cityId] = state.cities[cityId] || { grid: Array(N * N).fill(null), lastTax: 0 };
  return state.cities[cityId];
}

const neighbours = (i) => [
  i % N ? i - 1 : -1, i % N < N - 1 ? i + 1 : -1, i - N, i + N < N * N ? i + N : -1
]; // غرب، شرق، شمال، جنوب

// المبنى لا يعمل إلا لو بجانبه طريق
const connected = (grid, i) => neighbours(i).some((j) => j >= 0 && grid[j] === "road");

export function cityStats(state) {
  const { grid } = cityOf(state);
  let residents = 0, jobs = 0, services = 0, parks = 0, plants = 0, users = 0, factories = 0, idle = 0;
  grid.forEach((type, i) => {
    if (!type || type === "road") return;
    if (type === "park") return void (parks += 1);
    if (!connected(grid, i)) return void (idle += 1);
    const t = TYPES[type];
    residents += t.residents || 0;
    jobs += t.jobs || 0;
    if (type === "power") plants += 1;
    else users += 1;
    if (type === "factory") factories += 1;
    services += t.happy || 0;
  });
  const workers = Math.round(residents * 0.5);
  const unemployment = workers ? Math.max(0, Math.round((1 - jobs / workers) * 100)) : 0;
  const blackout = users > plants * 8;
  const happiness = Math.max(0, Math.min(100, Math.round(
    55 - unemployment * 0.5 + Math.min(35, services) + Math.min(15, parks * 3) - (blackout ? 25 : 0) - Math.max(0, factories - parks) * 2
  )));
  const tax = Math.round(Math.min(workers, jobs) * 150 * (0.5 + happiness / 100));
  return { residents, jobs, unemployment, happiness, blackout, idle, tax };
}

function tutorialStep(state, isAr) {
  const { grid } = cityOf(state);
  const has = (type) => grid.some((g, i) => g === type && (type === "road" || connected(grid, i)));
  const s = cityStats(state);
  const steps = [
    [has("road"), "اختر 🛣️ طريق واضغط على أي مربع.", "Pick 🛣️ Road and tap a tile."],
    [has("house"), "ابنِ 🏠 بيوت بجانب الطريق ليسكن الناس.", "Build 🏠 Houses next to the road."],
    [has("factory") || has("office"), "ابنِ 🏭 مصنع بجانب الطريق لتوفر فرص عمل وتقلل البطالة.", "Build a 🏭 Factory to create jobs."],
    [has("power"), "ابنِ ⚡ محطة كهربا (تكفي ٨ مبانٍ).", "Build a ⚡ Power plant (supplies 8)."],
    [s.happiness >= 70, "ارفع رضا الشعب إلى 70% بمدرسة ومستشفى وحدائق.", "Reach 70% happiness with a school, hospital and parks."]
  ];
  const i = steps.findIndex((step) => !step[0]);
  if (i < 0) return isAr ? "🎉 أنهيت الدليل. كبّر مدينتك." : "🎉 Tutorial done. Grow your city.";
  return `${isAr ? "📘 الدليل" : "📘 Guide"} ${i + 1}/5: ${steps[i][isAr ? 1 : 2]}`;
}

export function renderCity({ lang, state, message }) {
  const isAr = lang === "ar";
  const s = cityStats(state);
  const stat = (label, value) => `<div class="stat"><div>${label}</div><strong>${value}</strong></div>`;
  const wait = Math.ceil((cityOf(state).lastTax + 60000 - Date.now()) / 1000);
  const warn = [
    s.blackout && (isAr ? "⚡ الكهربا لا تكفي." : "⚡ Not enough power."),
    s.idle && (isAr ? `🚧 ${s.idle} مبنى متوقف لأنه بعيد عن الطريق.` : `🚧 ${s.idle} building(s) have no road.`),
    s.unemployment > 30 && (isAr ? "📢 الناس تشتكي من البطالة." : "📢 People are protesting unemployment.")
  ].filter(Boolean).join(" ");

  return `
    <div class="box msg">${tutorialStep(state, isAr)}</div>
    <div class="box grid">
      ${stat(isAr ? "👥 السكان" : "👥 Population", s.residents)}
      ${stat(isAr ? "🛠️ فرص العمل" : "🛠️ Jobs", s.jobs)}
      ${stat(isAr ? "📉 البطالة" : "📉 Unemployment", `${s.unemployment}%`)}
      ${stat(isAr ? "😊 رضا الشعب" : "😊 Happiness", `${s.happiness}%`)}
    </div>
    <div class="box row">
      ${Object.entries(TYPES).map(([id, t]) => `<button type="button" class="alt ${tool === id ? "active" : ""}" data-tool="${id}">${t.icon} ${isAr ? t.ar : t.en}<br><small>${t.cost ? `$${t.cost / 1000}K` : ""}</small></button>`).join("")}
    </div>
    <div class="box bar"><strong>💵 ${isAr ? "رصيدك" : "Cash"}: $${Number(state.cash || 0).toLocaleString("en-US")}</strong><span class="msg">${message || ""} ${warn}</span></div>
    <div class="box city-scroll" style="padding:0;overflow:auto;direction:ltr">
      <canvas id="cityCanvas" width="${W}" height="${H}" style="display:block;width:100%;min-width:1200px;touch-action:manipulation"></canvas>
    </div>
    <div class="box row"><button type="button" class="emerald" data-tax ${wait > 0 || !s.tax ? "disabled" : ""}>${isAr ? "تحصيل الضرايب" : "Collect taxes"} $${s.tax.toLocaleString("en-US")}</button>
    <span class="muted">${isAr ? "مرة كل دقيقة" : "Once a minute"}</span></div>`;
}

// ---------- الرسم ----------
const shade = (hex, k) => `rgb(${[1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.substr(i, 2), 16) * k))).join(",")})`;
const rnd = (n) => Math.abs(Math.sin(n * 127.1) * 43758.5453) % 1;

function draw(g, grid) {
  let ox = 0, oy = 0;
  // إحداثيات المربع: x,y من 0 إلى 1 ، z بالبكسل
  const P = (x, y, z = 0) => [ox + ((x - y) * TW) / 2, oy + ((x + y) * TH) / 2 - z];
  const poly = (pts, fill) => {
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  const face = (a, b, z0, z1, color, k) => {
    const grad = g.createLinearGradient(0, P(...a, z1)[1], 0, P(...b, z0)[1]);
    grad.addColorStop(0, shade(color, k * 1.15));
    grad.addColorStop(1, shade(color, k * 0.7));
    poly([P(...a, z0), P(...b, z0), P(...b, z1), P(...a, z1)], grad);
  };
  const box = (x, y, w, d, h, color, z = 0) => {
    face([x, y + d], [x + w, y + d], z, z + h, color, 0.95);
    face([x + w, y + d], [x + w, y], z, z + h, color, 0.65);
    poly([P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)], shade(color, 1.15));
  };
  const shadow = (x, y, w, d, h) => {
    const l = h / 110;
    poly([P(x, y + d), P(x + w, y + d), P(x + w + l, y + d - l * 0.3), P(x + w + l, y - l * 0.3), P(x + w, y), P(x, y)], "rgba(0,0,0,.28)");
  };
  const windows = (x, y, w, d, h, rows, cols, seed, z = 0) => {
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const z0 = z + 4 + (r * (h - 6)) / rows, z1 = z0 + ((h - 6) / rows) * 0.55;
        const lit = (n) => (rnd(seed + r * 13 + c * 7 + n) > 0.62 ? "#ffd978" : "#6f93b8");
        const a = x + ((c + 0.2) * w) / cols, b = a + (w / cols) * 0.6;
        poly([P(a, y + d, z0), P(b, y + d, z0), P(b, y + d, z1), P(a, y + d, z1)], lit(1));
        const e = y + ((c + 0.2) * d) / cols, f = e + (d / cols) * 0.6;
        poly([P(x + w, e, z0), P(x + w, f, z0), P(x + w, f, z1), P(x + w, e, z1)], shade("#48627f", rnd(seed + r + c) + 0.7));
      }
    }
  };
  const building = (x, y, w, d, h, color, rows, cols, seed) => {
    shadow(x, y, w, d, h);
    box(x, y, w, d, h, color);
    windows(x, y, w, d, h, rows, cols, seed);
    box(x - 0.01, y - 0.01, w + 0.02, d + 0.02, 3, color, h);
    box(x + w * 0.2, y + d * 0.2, w * 0.25, d * 0.2, 5, "#8d939c", h + 3);
  };
  const tree = (x, y, seed) => {
    const [px, py] = P(x, y);
    g.fillStyle = "rgba(0,0,0,.3)";
    g.beginPath(); g.ellipse(px + 6, py, 10, 4, 0, 0, 7); g.fill();
    g.fillStyle = "#5a3d22";
    g.fillRect(px - 1.5, py - 10, 3, 10);
    for (let i = 0; i < 5; i += 1) {
      g.fillStyle = shade("#2f7a3d", 0.75 + i * 0.12);
      g.beginPath();
      g.arc(px + (rnd(seed + i) - 0.5) * 11 - i, py - 13 - i * 2.2, 7 - i * 0.6, 0, 7);
      g.fill();
    }
  };
  const smoke = (x, y, z) => {
    for (let i = 0; i < 6; i += 1) {
      const a = (frame / 90 + i / 6) % 1;
      const [px, py] = P(x, y, z + a * 60);
      g.fillStyle = `rgba(205,208,215,${0.55 * (1 - a)})`;
      g.beginPath(); g.arc(px + a * 22, py, 4 + a * 11, 0, 7); g.fill();
    }
  };

  const drawTile = (type, i) => {
    const flat = [P(0, 0), P(1, 0), P(1, 1), P(0, 1)];
    const paved = type && !["road", "house", "park", "school"].includes(type);
    poly(flat, paved ? "#8b8d90" : shade("#5d8a45", 0.92 + rnd(i) * 0.16));
    for (let k = 0; k < 40; k += 1) {
      const [px, py] = P(rnd(i * 50 + k), rnd(i * 70 + k));
      g.fillStyle = k % 2 ? "rgba(255,255,255,.10)" : "rgba(0,0,0,.14)";
      g.fillRect(px, py, 2, 1);
    }
    g.strokeStyle = "rgba(0,0,0,.18)";
    g.stroke();

    if (type === "road") {
      const [west, east, north, south] = neighbours(i).map((j) => j >= 0 && grid[j] === "road");
      const alongX = west || east || !(north || south);
      const alongY = north || south;
      const strip = (x0, y0, x1, y1, color) => poly([P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], color);
      if (alongX) strip(0, 0.2, 1, 0.8, "#b9bcc0");
      if (alongY) strip(0.2, 0, 0.8, 1, "#b9bcc0");
      if (alongX) strip(0, 0.26, 1, 0.74, "#34373d");
      if (alongY) strip(0.26, 0, 0.74, 1, "#34373d");
      for (let k = 0.08; k < 1; k += 0.24) {
        if (alongX && !alongY) strip(k, 0.49, k + 0.12, 0.51, "#f1e7b0");
        if (alongY && !alongX) strip(0.49, k, 0.51, k + 0.12, "#f1e7b0");
      }
      const pos = (frame / 160 + rnd(i)) % 1;
      const car = ["#c0392b", "#2d6cb5", "#e6e8eb", "#e0a526"][i % 4];
      if (alongX) { box(pos * 0.8, 0.56, 0.2, 0.12, 5, car, 1); box(pos * 0.8 + 0.05, 0.57, 0.09, 0.1, 4, "#a9c8e8", 6); }
      else { box(0.56, pos * 0.8, 0.12, 0.2, 5, car, 1); box(0.57, pos * 0.8 + 0.05, 0.1, 0.09, 4, "#a9c8e8", 6); }
    } else if (type === "house") {
      [[0.08, 0.1], [0.54, 0.14], [0.14, 0.56]].forEach(([x, y], k) => {
        shadow(x, y, 0.32, 0.3, 24);
        box(x, y, 0.32, 0.3, 20, ["#e9dcc0", "#d9b99b", "#cfd8dc"][(i + k) % 3]);
        windows(x, y, 0.32, 0.3, 20, 1, 2, i + k);
        const top = P(x + 0.16, y + 0.15, 35);
        poly([P(x - 0.02, y + 0.32, 20), P(x + 0.34, y + 0.32, 20), top], "#a8432f");
        poly([P(x + 0.34, y + 0.32, 20), P(x + 0.34, y - 0.02, 20), top], "#73291d");
      });
      tree(0.78, 0.76, i);
    } else if (type === "tower") {
      building(0.18, 0.18, 0.62, 0.62, 78, "#cbb093", 6, 4, i);
    } else if (type === "office") {
      building(0.18, 0.18, 0.62, 0.62, 100, "#3f6c99", 10, 5, i);
      box(0.3, 0.3, 0.36, 0.36, 22, "#5a8fc4", 103);
      box(0.47, 0.47, 0.03, 0.03, 24, "#d9dde2", 125);
    } else if (type === "factory") {
      shadow(0.08, 0.3, 0.8, 0.6, 30);
      [0.14, 0.4].forEach((x) => {
        box(x, 0.08, 0.14, 0.14, 62, "#a9adb3");
        box(x - 0.005, 0.075, 0.15, 0.15, 6, "#b0362a", 56);
        smoke(x + 0.07, 0.15, 64);
      });
      box(0.08, 0.3, 0.8, 0.6, 28, "#a85a41");
      windows(0.08, 0.3, 0.8, 0.6, 28, 1, 6, i);
      for (let x = 0.1; x < 0.8; x += 0.2) box(x, 0.32, 0.1, 0.56, 7, "#6d7179", 28);
    } else if (type === "power") {
      [[0.12, 0.2], [0.52, 0.48]].forEach(([x, y]) => {
        shadow(x, y, 0.32, 0.32, 55);
        box(x, y, 0.32, 0.32, 28, "#c9ccd1");
        box(x + 0.05, y + 0.05, 0.22, 0.22, 26, "#dfe1e5", 28);
        smoke(x + 0.16, y + 0.16, 56);
      });
    } else if (type === "school") {
      building(0.12, 0.2, 0.74, 0.4, 34, "#e4b45c", 2, 7, i);
      box(0.8, 0.85, 0.02, 0.02, 42, "#eeeeee");
      poly([P(0.81, 0.86, 42), P(0.96, 0.86, 38), P(0.81, 0.86, 32)], "#c0392b");
      tree(0.15, 0.82, i);
      tree(0.4, 0.85, i + 3);
    } else if (type === "hospital") {
      building(0.15, 0.18, 0.68, 0.62, 56, "#e8ecf1", 4, 5, i);
      box(0.44, 0.28, 0.1, 0.4, 3, "#d62828", 64);
      box(0.29, 0.43, 0.4, 0.1, 3, "#d62828", 64);
    } else if (type === "police") {
      building(0.14, 0.14, 0.7, 0.54, 34, "#38547f", 2, 5, i);
      box(0.34, 0.3, 0.08, 0.06, 5, frame % 40 < 20 ? "#ff3b3b" : "#3b82ff", 42);
      box(0.3, 0.78, 0.24, 0.13, 6, "#eef0f4", 1);
    } else if (type === "park") {
      poly([P(0.44, 0), P(0.56, 0), P(0.56, 1), P(0.44, 1)], "#cdbb8f");
      [[0.18, 0.2], [0.75, 0.25], [0.25, 0.65], [0.8, 0.6], [0.7, 0.85], [0.15, 0.9]].forEach(([x, y], k) => tree(x, y, i + k));
    }
  };

  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#0e1a30");
  sky.addColorStop(1, "#1d2b22");
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  // قاعدة التربة
  ox = OX; oy = OY;
  face([0, N], [N, N], -16, 0, "#7a5a38", 0.9);
  face([N, N], [N, 0], -16, 0, "#7a5a38", 0.65);
  // من الخلف للأمام
  for (let sum = 0; sum <= 2 * (N - 1); sum += 1) {
    for (let x = 0; x < N; x += 1) {
      const y = sum - x;
      if (y < 0 || y >= N) continue;
      ox = OX + ((x - y) * TW) / 2;
      oy = OY + ((x + y) * TH) / 2;
      drawTile(grid[y * N + x], y * N + x);
    }
  }
}

export function attachCity({ lang, state, owner, onChange }) {
  const canvas = document.getElementById("cityCanvas");
  if (!canvas) return;
  const isAr = lang === "ar";
  const g = canvas.getContext("2d");
  const city = cityOf(state);

  // تحريك العربيات والدخان طالما الشاشة مفتوحة
  const loop = () => {
    if (!canvas.isConnected) return;
    frame += 1;
    draw(g, city.grid);
    const button = document.querySelector("[data-tax]");
    if (button) button.disabled = Date.now() - city.lastTax < 60000 || !cityStats(state).tax;
    requestAnimationFrame(loop);
  };
  loop();

  document.querySelectorAll("[data-tool]").forEach((button) => {
    button.onclick = () => {
      tool = button.dataset.tool;
      document.querySelectorAll("[data-tool]").forEach((b) => b.classList.toggle("active", b === button));
    };
  });

  canvas.onclick = (e) => {
    const r = canvas.getBoundingClientRect();
    const dx = ((e.clientX - r.left) * W) / r.width - OX;
    const dy = ((e.clientY - r.top) * H) / r.height - OY;
    const x = Math.floor(dy / TH + dx / TW), y = Math.floor(dy / TH - dx / TW);
    if (x < 0 || y < 0 || x >= N || y >= N) return;
    const i = y * N + x;
    if (tool === "erase") {
      if (!city.grid[i]) return;
      city.grid[i] = null;
    } else {
      if (city.grid[i]) return onChange(isAr ? "المربع مشغول. استخدم الهدم أولًا." : "Tile is occupied.", false);
      const { cost } = TYPES[tool];
      if (!owner && state.cash < cost) return onChange(isAr ? "الرصيد غير كافٍ." : "Not enough cash.", false);
      if (!owner) state.cash -= cost;
      city.grid[i] = tool;
    }
    onChange("", true);
  };

  const tax = document.querySelector("[data-tax]");
  if (tax) {
    tax.onclick = () => {
      if (Date.now() - city.lastTax < 60000) return;
      city.lastTax = Date.now();
      const amount = cityStats(state).tax;
      if (!owner) state.cash += amount;
      onChange(isAr ? `تم تحصيل $${amount.toLocaleString("en-US")}` : `Collected $${amount.toLocaleString("en-US")}`, true);
    };
  }
}
