export function canBecomeDefenseMinister(state, profile) {
  if (profile?.role === "owner") return true;
  return (state.army ?? 0) >= 25 && (state.media ?? 0) >= 20 && (state.parcels ?? 0) >= 2;
}

export function runWarOperation({ country, opType, state, heat, isOwner }) {
  const army = state.army ?? 0;
  const lawyers = state.lawyers ?? 0;

  const ops = {
    deterrence: { powerReq: 15, heatAdd: 6, caseAdd: 0, parcelGain: 0, cashReward: 180000 },
    partial:    { powerReq: 30, heatAdd: 14, caseAdd: 1, parcelGain: 1, cashReward: 420000 },
    invasion:   { powerReq: 55, heatAdd: 26, caseAdd: 2, parcelGain: 2, cashReward: 950000 }
  };

  const cfg = ops[opType] || ops.deterrence;
  const effectivePower = army + lawyers * 3 + (state.defenseMinister ? 15 : 0);
  const success = isOwner || effectivePower >= cfg.powerReq;

  const nextState = { ...state };
  let nextHeat = heat;

  if (success) {
    nextState.parcels = (nextState.parcels ?? 0) + cfg.parcelGain;
    nextState.cases = (nextState.cases ?? 0) + (isOwner ? 0 : cfg.caseAdd);
    if (!isOwner) {
      nextState.cash = (nextState.cash ?? 0) + cfg.cashReward;
      nextState.army = Math.max(1, army - Math.ceil(cfg.powerReq * 0.15));
      nextHeat = Math.min(100, heat + cfg.heatAdd);
    }
    const wars = Array.isArray(nextState.wars) ? nextState.wars.slice(-14) : [];
    wars.push({
      countryId: country.id,
      opType,
      status: "victory",
      at: new Date().toISOString()
    });
    nextState.wars = wars;

    return {
      ok: true,
      state: nextState,
      heat: nextHeat,
      messageAr: `عملية ناجحة في ${country.nameAr} (${opType})`,
      messageEn: `Operation succeeded in ${country.nameEn} (${opType})`
    };
  }

  nextState.army = Math.max(0, army - 8);
  nextState.cases = (nextState.cases ?? 0) + 1;
  nextHeat = Math.min(100, heat + cfg.heatAdd + 5);

  return {
    ok: false,
    state: nextState,
    heat: nextHeat,
    messageAr: `تعثر العملية في ${country.nameAr} — زوّد الجيش أو المحامين`,
    messageEn: `Operation stalled in ${country.nameEn} — boost army or lawyers`
  };
}
