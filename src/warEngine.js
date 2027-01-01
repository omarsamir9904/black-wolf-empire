export const CABINET_ROLES = [
  { id: "president", nameAr: "الرئيس", nameEn: "President", cash: 500000, army: 30000, media: 35, lawyers: 4, bonusAr: "قيادة شاملة ورفع سقف السيادة", bonusEn: "Supreme command & sovereignty cap" },
  { id: "defense", nameAr: "وزير الدفاع", nameEn: "Defense Minister", cash: 250000, army: 15000, media: 10, lawyers: 1, bonusAr: "تقوية العمليات وخفض خسائر الجيش", bonusEn: "Stronger ops & lower army losses" },
  { id: "governor", nameAr: "المحافظ", nameEn: "Governor", cash: 180000, army: 5000, media: 15, lawyers: 2, bonusAr: "إدارة الأقاليم وزيادة عوائد الضم", bonusEn: "Regional control & annex yield" },
  { id: "advisor", nameAr: "المستشار", nameEn: "Advisor", cash: 160000, army: 0, media: 25, lawyers: 3, bonusAr: "خفض التوتر وتقليل العقوبات", bonusEn: "Lower tension & sanction risk" },
  { id: "economy", nameAr: "وزير الاقتصاد", nameEn: "Economy Minister", cash: 200000, army: 0, media: 20, lawyers: 3, bonusAr: "رفع دخل العقارات وتخفيف التكلفة", bonusEn: "Higher estate income & lower cost" },
  { id: "diplomacy", nameAr: "وزير الخارجية", nameEn: "Foreign Minister", cash: 180000, army: 0, media: 30, lawyers: 3, bonusAr: "تسهيل التحالفات والضم السلمي", bonusEn: "Easier alliances & peaceful annex" },
  { id: "interior", nameAr: "وزير الداخلية", nameEn: "Interior Minister", cash: 150000, army: 8000, media: 12, lawyers: 2, bonusAr: "تهدئة الـ Heat وحماية الأراضي", bonusEn: "Lower Heat & plot security" },
  { id: "media", nameAr: "وزير الإعلام", nameEn: "Media Minister", cash: 130000, army: 0, media: 40, lawyers: 1, bonusAr: "توليد نفوذ إعلامي وتغطية الحروب", bonusEn: "Media power & war framing" }
];

export const MINISTER_COSTS = Object.fromEntries(
  CABINET_ROLES.map((r) => [r.id, { cash: r.cash, army: r.army, media: r.media, lawyers: r.lawyers }])
);

export const WAR_MODES = {
  deter: {
    id: "deter",
    labelAr: "ردع",
    labelEn: "Deter",
    armyCost: 12000,
    heatDelta: 6,
    successRate: 0.78,
    lootFactor: 0.15,
    capturePlots: 0
  },
  partial: {
    id: "partial",
    labelAr: "سيطرة جزئية",
    labelEn: "Partial Control",
    armyCost: 28000,
    heatDelta: 14,
    successRate: 0.64,
    lootFactor: 0.35,
    capturePlots: 1
  },
  full: {
    id: "full",
    labelAr: "غزو كامل",
    labelEn: "Full Invasion",
    armyCost: 55000,
    heatDelta: 26,
    successRate: 0.5,
    lootFactor: 0.65,
    capturePlots: 3
  }
};

export function canAssumeRole(state, roleId = "defense", isOwner = false) {
  if (isOwner) return true;
  const cost = MINISTER_COSTS[roleId] || MINISTER_COSTS.defense;
  const s = state || {};
  return (
    Number(s.cash || 0) >= cost.cash &&
    Number(s.army || 0) >= cost.army &&
    Number(s.media || 0) >= cost.media &&
    Number(s.lawyers || 0) >= (cost.lawyers || 0)
  );
}

export function canBecomeDefenseMinister(state, isOwner = false) {
  return canAssumeRole(state, "defense", isOwner);
}

export function evaluateWarOperation(state, country, modeId = "deter", isOwner = false) {
  const mode = WAR_MODES[modeId] || WAR_MODES.deter;
  const s = state || {};
  const cabinet = s.cabinet || {};
  const army = Number(s.army || 0);
  const media = Number(s.media || 0);
  const heat = Number(s.heat || 0);
  const enemyPower = Number(country?.military || 100000);

  const hasDefense = Boolean(cabinet.defense);
  const hasPresident = Boolean(cabinet.president);

  if (!isOwner && army < mode.armyCost) {
    return {
      ok: false,
      reasonAr: "قوات الجيش غير كافية لتنفيذ العملية.",
      reasonEn: "Insufficient army forces for this operation."
    };
  }

  const armyRatio = Math.min(1.45, (army + (isOwner ? 500000 : 0)) / Math.max(40000, enemyPower * 0.45));
  const mediaBonus = Math.min(0.14, media * 0.0015);
  const cabinetBonus = (hasDefense ? 0.08 : 0) + (hasPresident ? 0.06 : 0);
  const heatPenalty = Math.min(0.22, heat * 0.0025);
  const chance = Math.max(0.2, Math.min(0.96, mode.successRate * armyRatio + mediaBonus + cabinetBonus - heatPenalty));

  const won = isOwner ? true : Math.random() <= chance;
  const lossFactor = hasDefense ? 0.62 : 0.75;
  const nextArmy = isOwner
    ? army
    : Math.max(0, army - mode.armyCost + (won ? Math.round(mode.armyCost * (lossFactor - 0.5)) : 0));
  const heatDelta = Math.max(2, Math.round(mode.heatDelta * (cabinet.interior ? 0.78 : 1)));
  const nextHeat = Math.min(100, heat + (won ? heatDelta : Math.round(heatDelta * 1.25)));
  const cashDelta = won
    ? Math.round((country?.basePrice || 150000) * mode.lootFactor * (cabinet.governor ? 1.15 : 1))
    : -Math.round((country?.basePrice || 150000) * 0.15);

  return {
    ok: true,
    won,
    chance: Math.round(chance * 100),
    mode,
    capturePlots: won ? mode.capturePlots : 0,
    nextArmy,
    nextHeat,
    cashDelta
  };
}

/**
 * الدولة تشتري قطعة أرض وتضمها لأرضها (ضم سيادي داخل state_json.world).
 */
export function annexPlotToCountry(worldState, targetCountryId, plotIndex, sponsorCountryId = "EG", actorId = "state_annex") {
  const world = { ...(worldState || {}) };
  const target = world[targetCountryId];
  if (!target || !Array.isArray(target.plots)) {
    return { ok: false, world, cost: 0, reasonAr: "الدولة غير متاحة.", reasonEn: "Country unavailable." };
  }

  const plot = target.plots[plotIndex];
  if (!plot) {
    return { ok: false, world, cost: 0, reasonAr: "قطعة الأرض غير موجودة.", reasonEn: "Plot not found." };
  }

  const cost = Math.round((plot.price || 150000) * 1.15);
  const nextPlots = target.plots.map((p, idx) =>
    idx === plotIndex
      ? {
          ...p,
          ownerId: actorId,
          annexedByCountryId: sponsorCountryId,
          underDispute: false
        }
      : p
  );

  world[targetCountryId] = {
    ...target,
    annexedPlotsCount: Number(target.annexedPlotsCount || 0) + 1,
    tension: Math.min(100, Number(target.tension || 30) + (sponsorCountryId === targetCountryId ? 0 : 9)),
    plots: nextPlots
  };

  if (sponsorCountryId && sponsorCountryId !== targetCountryId && world[sponsorCountryId]) {
    const sponsor = world[sponsorCountryId];
    world[sponsorCountryId] = {
      ...sponsor,
      sovereignAnnexations: [
        ...(sponsor.sovereignAnnexations || []),
        { countryId: targetCountryId, plotIndex, at: Date.now() }
      ]
    };
  }

  return { ok: true, world, cost };
}

export function applySanctionEffect(countryState, active = true) {
  const current = countryState || {};
  return {
    ...current,
    sanctioned: Boolean(active),
    relations: active ? "hostile" : "neutral",
    tension: Math.min(100, Math.max(0, Number(current.tension || 30) + (active ? 18 : -10)))
  };
}

export function toggleAllianceState(countryState) {
  const current = countryState || {};
  const allied = !current.allied;
  return {
    ...current,
    allied,
    sanctioned: allied ? false : Boolean(current.sanctioned),
    relations: allied ? "allied" : "neutral",
    tension: Math.max(5, Math.min(100, Number(current.tension || 30) + (allied ? -14 : 8)))
  };
}
