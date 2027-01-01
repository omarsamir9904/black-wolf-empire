export const FEATURED_COUNTRIES = [
  { id: "EG", nameAr: "مصر", nameEn: "Egypt", region: "MENA", basePrice: 350000, yieldMult: 1.25, risk: 22, resource: "estate" },
  { id: "SA", nameAr: "السعودية", nameEn: "Saudi Arabia", region: "MENA", basePrice: 550000, yieldMult: 1.45, risk: 18, resource: "oil" },
  { id: "AE", nameAr: "الإمارات", nameEn: "UAE", region: "MENA", basePrice: 600000, yieldMult: 1.5, risk: 15, resource: "compound" },
  { id: "US", nameAr: "الولايات المتحدة", nameEn: "United States", region: "AMER", basePrice: 850000, yieldMult: 1.65, risk: 35, resource: "media" },
  { id: "GB", nameAr: "بريطانيا", nameEn: "United Kingdom", region: "EUR", basePrice: 750000, yieldMult: 1.45, risk: 26, resource: "towers" },
  { id: "DE", nameAr: "ألمانيا", nameEn: "Germany", region: "EUR", basePrice: 700000, yieldMult: 1.4, risk: 20, resource: "towers" },
  { id: "CN", nameAr: "الصين", nameEn: "China", region: "ASIA", basePrice: 800000, yieldMult: 1.6, risk: 32, resource: "oil" },
  { id: "JP", nameAr: "اليابان", nameEn: "Japan", region: "ASIA", basePrice: 760000, yieldMult: 1.42, risk: 17, resource: "compound" }
];

// قائمة مختصرة قابلة للتوسيع لباقي دول العالم (أو ربطها بـ GeoJSON/ISO لاحقاً)
const EXTRA_CODES = [
  ["QA", "قطر", "Qatar", "MENA"], ["KW", "الكويت", "Kuwait", "MENA"], ["MA", "المغرب", "Morocco", "MENA"],
  ["TR", "تركيا", "Turkey", "EUR"], ["FR", "فرنسا", "France", "EUR"], ["IT", "إيطاليا", "Italy", "EUR"],
  ["ES", "إسبانيا", "Spain", "EUR"], ["RU", "روسيا", "Russia", "EUR"], ["BR", "البرازيل", "Brazil", "AMER"],
  ["CA", "كندا", "Canada", "AMER"], ["MX", "المكسيك", "Mexico", "AMER"], ["IN", "الهند", "India", "ASIA"],
  ["KR", "كوريا الجنوبية", "South Korea", "ASIA"], ["SG", "سنغافورة", "Singapore", "ASIA"], ["AU", "أستراليا", "Australia", "OCE"],
  ["ZA", "جنوب أفريقيا", "South Africa", "AFR"], ["NG", "نيجيريا", "Nigeria", "AFR"]
];

const RESOURCES = ["oil", "compound", "towers", "media", "estate"];

function hashCode(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

export function getAllCountries() {
  const map = new Map();
  for (const c of FEATURED_COUNTRIES) map.set(c.id, c);

  for (const [id, nameAr, nameEn, region] of EXTRA_CODES) {
    if (map.has(id)) continue;
    const h = hashCode(id);
    map.set(id, {
      id,
      nameAr,
      nameEn,
      region,
      basePrice: 250000 + (h % 550000),
      yieldMult: Number((1 + ((h % 55) / 100)).toFixed(2)),
      risk: 10 + (h % 45),
      resource: RESOURCES[h % RESOURCES.length]
    });
  }
  return Array.from(map.values());
}

export const BUILDING_TYPES = {
  oil: { ar: "حقل بترول", en: "Oil Field", cost: 300000, heat: 4, icon: "🛢️" },
  compound: { ar: "كومباوند سكني", en: "Compound", cost: 500000, heat: 1, icon: "🏘️" },
  towers: { ar: "عماير وأبراج", en: "Towers", cost: 450000, heat: 2, icon: "🏙️" },
  media: { ar: "مركز إعلامي", en: "Media Hub", cost: 250000, heat: 3, icon: "📡" },
  security: { ar: "مقر أمني/قانوني", en: "HQ / Legal", cost: 220000, heat: -3, icon: "🛡️" }
};
