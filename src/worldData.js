export const BUILDING_TYPES = [
  { id: "oil_field", nameAr: "حقول بترول", nameEn: "Oil Fields", baseCost: 240000, baseIncome: 120000, heatDelta: 4 },
  { id: "compound", nameAr: "كمباوند سكني", nameEn: "Residential Compound", baseCost: 180000, baseIncome: 85000, heatDelta: 1 },
  { id: "towers", nameAr: "أبراج تجارية", nameEn: "Commercial Towers", baseCost: 210000, baseIncome: 95000, heatDelta: 2 },
  { id: "media_hub", nameAr: "مركز إعلامي", nameEn: "Media Hub", baseCost: 150000, baseIncome: 70000, heatDelta: 2 }
];

const CORE_COUNTRIES = [
  { id: "EG", nameAr: "مصر", nameEn: "Egypt", flag: "🇪🇬", continent: "mena", capitalAr: "القاهرة", capitalEn: "Cairo", descAr: "دولة محورية في الشرق الأوسط", descEn: "Key power in the Middle East", pop: "112.7M", gdp: "394B", dev: 72, allianceAr: "جامعة الدول العربية", allianceEn: "Arab League", basePrice: 140000, plotsCount: 16, tension: 35, military: 120000, relations: "good", x: 565, y: 245 },
  { id: "US", nameAr: "الولايات المتحدة", nameEn: "United States", flag: "🇺🇸", continent: "na", capitalAr: "واشنطن", capitalEn: "Washington", descAr: "قوة اقتصادية وعسكرية عظمى", descEn: "Global economic and military superpower", pop: "336M", gdp: "27.7T", dev: 94, allianceAr: "الناتو", allianceEn: "NATO", basePrice: 360000, plotsCount: 18, tension: 55, military: 420000, relations: "neutral", x: 195, y: 205 },
  { id: "SA", nameAr: "السعودية", nameEn: "Saudi Arabia", flag: "🇸🇦", continent: "mena", capitalAr: "الرياض", capitalEn: "Riyadh", descAr: "مركز للطاقة والاستثمار الإقليمي", descEn: "Energy and regional investment hub", pop: "36.9M", gdp: "1.1T", dev: 86, allianceAr: "مجلس التعاون", allianceEn: "GCC", basePrice: 260000, plotsCount: 14, tension: 28, military: 165000, relations: "good", x: 615, y: 262 },
  { id: "AE", nameAr: "الإمارات", nameEn: "UAE", flag: "🇦🇪", continent: "mena", capitalAr: "أبوظبي", capitalEn: "Abu Dhabi", descAr: "بوابة التجارة والمال العالمية", descEn: "Global trade and finance gateway", pop: "10.2M", gdp: "520B", dev: 92, allianceAr: "مجلس التعاون", allianceEn: "GCC", basePrice: 280000, plotsCount: 12, tension: 20, military: 95000, relations: "good", x: 646, y: 274 },
  { id: "DE", nameAr: "ألمانيا", nameEn: "Germany", flag: "🇩🇪", continent: "eu", capitalAr: "برلين", capitalEn: "Berlin", descAr: "قاطرة الصناعة الأوروبية", descEn: "Industrial engine of Europe", pop: "84.4M", gdp: "4.5T", dev: 91, allianceAr: "الاتحاد الأوروبي", allianceEn: "EU", basePrice: 290000, plotsCount: 14, tension: 32, military: 140000, relations: "neutral", x: 522, y: 168 },
  { id: "RU", nameAr: "روسيا", nameEn: "Russia", flag: "🇷🇺", continent: "eu", capitalAr: "موسكو", capitalEn: "Moscow", descAr: "قوة أوراسية كبرى في الموارد", descEn: "Eurasian resource superpower", pop: "144M", gdp: "2.0T", dev: 78, allianceAr: "أوراسيا", allianceEn: "Eurasia", basePrice: 230000, plotsCount: 16, tension: 74, military: 390000, relations: "tense", x: 690, y: 128 },
  { id: "CN", nameAr: "الصين", nameEn: "China", flag: "🇨🇳", continent: "asia", capitalAr: "بكين", capitalEn: "Beijing", descAr: "مصنع العالم وسلاسل الإمداد", descEn: "Global manufacturing and supply hub", pop: "1.41B", gdp: "18.5T", dev: 89, allianceAr: "بريكس", allianceEn: "BRICS", basePrice: 320000, plotsCount: 18, tension: 58, military: 450000, relations: "neutral", x: 785, y: 222 },
  { id: "GB", nameAr: "بريطانيا", nameEn: "United Kingdom", flag: "🇬🇧", continent: "eu", capitalAr: "لندن", capitalEn: "London", descAr: "مركز مالي وتاريخي مؤثر", descEn: "Influential financial and maritime power", pop: "68.3M", gdp: "3.4T", dev: 90, allianceAr: "الناتو", allianceEn: "NATO", basePrice: 300000, plotsCount: 12, tension: 30, military: 135000, relations: "neutral", x: 486, y: 158 },
  { id: "FR", nameAr: "فرنسا", nameEn: "France", flag: "🇫🇷", continent: "eu", capitalAr: "باريس", capitalEn: "Paris", descAr: "قوة دبلوماسية وثقافية في أوروبا", descEn: "Diplomatic and cultural force in Europe", pop: "68.1M", gdp: "3.1T", dev: 89, allianceAr: "الاتحاد الأوروبي", allianceEn: "EU", basePrice: 285000, plotsCount: 12, tension: 34, military: 150000, relations: "neutral", x: 498, y: 182 },
  { id: "JP", nameAr: "اليابان", nameEn: "Japan", flag: "🇯🇵", continent: "asia", capitalAr: "طوكيو", capitalEn: "Tokyo", descAr: "ريادة تقنية وصناعية في المحيط الهادئ", descEn: "Pacific technology and industrial leader", pop: "124M", gdp: "4.2T", dev: 93, allianceAr: "التحالف الآسيوي", allianceEn: "Pacific Pact", basePrice: 310000, plotsCount: 12, tension: 38, military: 160000, relations: "good", x: 882, y: 225 },
  { id: "BR", nameAr: "البرازيل", nameEn: "Brazil", flag: "🇧🇷", continent: "sa", capitalAr: "برازيليا", capitalEn: "Brasilia", descAr: "عملاق الموارد والزراعة في الجنوب", descEn: "South American resource giant", pop: "216M", gdp: "2.2T", dev: 74, allianceAr: "ميركوسور", allianceEn: "Mercosur", basePrice: 175000, plotsCount: 14, tension: 24, military: 130000, relations: "good", x: 325, y: 365 },
  { id: "NG", nameAr: "نيجيريا", nameEn: "Nigeria", flag: "🇳🇬", continent: "af", capitalAr: "أبوجا", capitalEn: "Abuja", descAr: "سوق صاعد سريع النمو في غرب أفريقيا", descEn: "Fast-growing West African market", pop: "227M", gdp: "470B", dev: 63, allianceAr: "إيكواس", allianceEn: "ECOWAS", basePrice: 125000, plotsCount: 12, tension: 42, military: 85000, relations: "neutral", x: 518, y: 295 }
];

// [code, continent] لبقية دول العالم والأقاليم المعترف بها دولياً
const WORLD_CATALOG = [
  ["AF", "asia"], ["AL", "eu"], ["DZ", "mena"], ["AD", "eu"], ["AO", "af"], ["AG", "na"], ["AR", "sa"], ["AM", "asia"], ["AU", "oc"], ["AT", "eu"],
  ["AZ", "asia"], ["BS", "na"], ["BH", "mena"], ["BD", "asia"], ["BB", "na"], ["BY", "eu"], ["BE", "eu"], ["BZ", "na"], ["BJ", "af"], ["BT", "asia"],
  ["BO", "sa"], ["BA", "eu"], ["BW", "af"], ["BN", "asia"], ["BG", "eu"], ["BF", "af"], ["BI", "af"], ["CV", "af"], ["KH", "asia"], ["CM", "af"],
  ["CA", "na"], ["CF", "af"], ["TD", "af"], ["CL", "sa"], ["CO", "sa"], ["KM", "af"], ["CG", "af"], ["CD", "af"], ["CR", "na"], ["CI", "af"],
  ["HR", "eu"], ["CU", "na"], ["CY", "eu"], ["CZ", "eu"], ["DK", "eu"], ["DJ", "mena"], ["DM", "na"], ["DO", "na"], ["EC", "sa"], ["SV", "na"],
  ["GQ", "af"], ["ER", "af"], ["EE", "eu"], ["SZ", "af"], ["ET", "af"], ["FJ", "oc"], ["FI", "eu"], ["GA", "af"], ["GM", "af"], ["GE", "asia"],
  ["GH", "af"], ["GR", "eu"], ["GD", "na"], ["GT", "na"], ["GN", "af"], ["GW", "af"], ["GY", "sa"], ["HT", "na"], ["HN", "na"], ["HU", "eu"],
  ["IS", "eu"], ["IN", "asia"], ["ID", "asia"], ["IR", "mena"], ["IQ", "mena"], ["IE", "eu"], ["IL", "mena"], ["IT", "eu"], ["JM", "na"], ["JO", "mena"],
  ["KZ", "asia"], ["KE", "af"], ["KI", "oc"], ["KP", "asia"], ["KR", "asia"], ["KW", "mena"], ["KG", "asia"], ["LA", "asia"], ["LV", "eu"], ["LB", "mena"],
  ["LS", "af"], ["LR", "af"], ["LY", "mena"], ["LI", "eu"], ["LT", "eu"], ["LU", "eu"], ["MG", "af"], ["MW", "af"], ["MY", "asia"], ["MV", "asia"],
  ["ML", "af"], ["MT", "eu"], ["MH", "oc"], ["MR", "mena"], ["MU", "af"], ["MX", "na"], ["FM", "oc"], ["MD", "eu"], ["MC", "eu"], ["MN", "asia"],
  ["ME", "eu"], ["MA", "mena"], ["MZ", "af"], ["MM", "asia"], ["NA", "af"], ["NR", "oc"], ["NP", "asia"], ["NL", "eu"], ["NZ", "oc"], ["NI", "na"],
  ["NE", "af"], ["MK", "eu"], ["NO", "eu"], ["OM", "mena"], ["PK", "asia"], ["PW", "oc"], ["PA", "na"], ["PG", "oc"], ["PY", "sa"], ["PE", "sa"],
  ["PH", "asia"], ["PL", "eu"], ["PT", "eu"], ["QA", "mena"], ["RO", "eu"], ["RW", "af"], ["KN", "na"], ["LC", "na"], ["VC", "na"], ["WS", "oc"],
  ["SM", "eu"], ["ST", "af"], ["SN", "af"], ["RS", "eu"], ["SC", "af"], ["SL", "af"], ["SG", "asia"], ["SK", "eu"], ["SI", "eu"], ["SB", "oc"],
  ["SO", "mena"], ["ZA", "af"], ["SS", "af"], ["ES", "eu"], ["LK", "asia"], ["SD", "mena"], ["SR", "sa"], ["SE", "eu"], ["CH", "eu"], ["SY", "mena"],
  ["TJ", "asia"], ["TZ", "af"], ["TH", "asia"], ["TL", "asia"], ["TG", "af"], ["TO", "oc"], ["TT", "na"], ["TN", "mena"], ["TR", "mena"], ["TM", "asia"],
  ["TV", "oc"], ["UG", "af"], ["UA", "eu"], ["UY", "sa"], ["UZ", "asia"], ["VU", "oc"], ["VA", "eu"], ["VE", "sa"], ["VN", "asia"], ["YE", "mena"],
  ["ZM", "af"], ["ZW", "af"], ["PS", "mena"], ["TW", "asia"], ["HK", "asia"], ["MO", "asia"], ["XK", "eu"], ["PR", "na"], ["GL", "na"]
];

const CONTINENT_ANCHORS = {
  na: [195, 195],
  sa: [315, 365],
  eu: [525, 172],
  mena: [590, 252],
  af: [555, 345],
  asia: [770, 240],
  oc: [865, 395]
};

const regionNamesAr = typeof Intl !== "undefined" && Intl.DisplayNames ? new Intl.DisplayNames(["ar"], { type: "region" }) : null;
const regionNamesEn = typeof Intl !== "undefined" && Intl.DisplayNames ? new Intl.DisplayNames(["en"], { type: "region" }) : null;

function codeToFlag(code) {
  return [...code.toUpperCase()].map((ch) => String.fromCodePoint(127397 + ch.charCodeAt(0))).join("");
}

function hashCode(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const coreMap = new Map(CORE_COUNTRIES.map((c) => [c.id, c]));

const GENERATED_COUNTRIES = WORLD_CATALOG
  .filter(([id]) => !coreMap.has(id))
  .map(([id, continent]) => {
    const h = hashCode(id);
    const [ax, ay] = CONTINENT_ANCHORS[continent] || [560, 240];
    const x = Math.max(70, Math.min(930, ax + ((h % 130) - 65)));
    const y = Math.max(95, Math.min(450, ay + (((h >>> 8) % 90) - 45)));
    const nameAr = regionNamesAr?.of(id) || id;
    const nameEn = regionNamesEn?.of(id) || id;
    const dev = 48 + (h % 45);
    const basePrice = 110000 + (h % 210000);
    const tension = 18 + ((h >>> 4) % 58);

    return {
      id,
      nameAr,
      nameEn,
      flag: codeToFlag(id),
      continent,
      capitalAr: nameAr,
      capitalEn: nameEn,
      descAr: "سوق عالمي مفتوح للاستثمار العابر للحدود",
      descEn: "Open global market for cross-border investment",
      pop: `${(2 + (h % 95)).toFixed(1)}M`,
      gdp: `${(35 + (h % 890))}B`,
      dev,
      allianceAr: "مجتمع دولي",
      allianceEn: "Global Pact",
      basePrice,
      plotsCount: 8 + (h % 7),
      tension,
      military: 25000 + (h % 180000),
      relations: tension > 62 ? "tense" : dev > 80 ? "good" : "neutral",
      x,
      y
    };
  });

const ALL_COUNTRIES = [...CORE_COUNTRIES, ...GENERATED_COUNTRIES];

export function getAllCountries() {
  return ALL_COUNTRIES;
}

export function getCountryById(id) {
  return ALL_COUNTRIES.find((c) => c.id === id) || ALL_COUNTRIES[0];
}

export function createInitialWorldState(ownerId = "player") {
  const world = {};
  for (const country of ALL_COUNTRIES) {
    const plots = [];
    for (let i = 0; i < country.plotsCount; i += 1) {
      const zoneType = BUILDING_TYPES[i % BUILDING_TYPES.length];
      const npcOwned = i === 0 && country.id !== "EG";
      plots.push({
        index: i,
        price: Math.round(country.basePrice * (1 + (i % 4) * 0.18)),
        ownerId: npcOwned ? "npc_bloc" : null,
        buildingId: null,
        level: 0,
        suggestedType: zoneType.id,
        underDispute: country.tension >= 70 && i === country.plotsCount - 1
      });
    }
    world[country.id] = {
      relations: country.relations,
      allied: country.id === "SA" || country.id === "AE",
      sanctioned: false,
      tension: country.tension,
      plots,
      ownerHint: ownerId
    };
  }
  return world;
}

export function getPlotIncome(plot) {
  if (!plot || !plot.buildingId || !plot.level) return 0;
  const b = BUILDING_TYPES.find((item) => item.id === plot.buildingId) || BUILDING_TYPES[0];
  return Math.round(b.baseIncome * (1 + (plot.level - 1) * 0.45));
}

export function getUpgradeCost(plot) {
  const b = BUILDING_TYPES.find((item) => item.id === (plot?.buildingId || plot?.suggestedType)) || BUILDING_TYPES[0];
  const nextLevel = (plot?.level || 0) + 1;
  return Math.round(b.baseCost * Math.pow(1.42, nextLevel - 1));
}
