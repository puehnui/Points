(function (global) {
  'use strict';
  const Scorer = global.Scorer;

  Scorer.safeGetStorage = function (key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  };

  Scorer.safeSetStorage = function (key, val) {
    try { localStorage.setItem(key, val); return true; } catch (e) { return false; }
  };

  function clampInt(val, fallback, min, max) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    const c = Math.round(n);
    if (min !== undefined && c < min) return min;
    if (max !== undefined && c > max) return max;
    return c;
  }

  function clampFloat(val, fallback, min, max) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    const c = Math.round(n * 100) / 100;
    if (min !== undefined && c < min) return min;
    if (max !== undefined && c > max) return max;
    return c;
  }

  const LEGACY_SNITCH_DEFAULTS = {
    snitchHit: '🕵️ {snitcher} הלשין על {target} ({emoji}) וגנב +{amount}!',
    snitchMiss: '🕵️ {snitcher} הלשין על {target} ({emoji}) וטעה ({fee}- לקופה).',
    magnetCollision: '{names} נדבקו אחד לשני עם 🧲 ({penalty}-)!'
  };

  Scorer.normalizeTemplates = function (rawTpl) {
    const out = { ...Scorer.DEFAULT_TEMPLATES };
    if (rawTpl && typeof rawTpl === 'object') {
      Object.keys(Scorer.DEFAULT_TEMPLATES).forEach(function (k) {
        if (typeof rawTpl[k] === 'string' && rawTpl[k].trim()) {
          const val = rawTpl[k].trim();
          if (LEGACY_SNITCH_DEFAULTS[k] && val === LEGACY_SNITCH_DEFAULTS[k]) return;
          out[k] = val;
        }
      });
    }
    return out;
  };

  Scorer.normalizeRules = function (rawRules, legacyMaxNumber) {
    const d = Scorer.DEFAULT_RULES;
    const r = (rawRules && typeof rawRules === 'object') ? rawRules : {};

    const maxNumber = r.maxNumber !== undefined
      ? clampInt(r.maxNumber, d.maxNumber, 5, 9999)
      : (legacyMaxNumber === 999 ? 999 : d.maxNumber);

    return {
      maxNumber: maxNumber,
      remainderDivisor: clampInt(r.remainderDivisor, d.remainderDivisor, 2, 10),
      avgBonusMultiplier: clampFloat(r.avgBonusMultiplier, d.avgBonusMultiplier, 0, 1000),
      avgTiePenalty: clampInt(r.avgTiePenalty, d.avgTiePenalty, 0, 1000000),
      impTiePenalty: clampInt(r.impTiePenalty, d.impTiePenalty, 0, 1000000),
      doubleTiePenaltyCap: clampInt(r.doubleTiePenaltyCap, d.doubleTiePenaltyCap, 0, 1000000),
      impProximityRange: clampInt(r.impProximityRange, d.impProximityRange, 0, 500),
      impProximityPenalty: clampInt(r.impProximityPenalty, d.impProximityPenalty, 0, 1000000),
      bankSoloBonus: clampInt(r.bankSoloBonus, d.bankSoloBonus, 0, 1000000),
      rpsSoloBonus: clampInt(r.rpsSoloBonus, d.rpsSoloBonus, 0, 1000000),
      rpsTrianglePenalty: clampInt(r.rpsTrianglePenalty, d.rpsTrianglePenalty, 0, 1000000),
      rpsScoreMultiplier: clampFloat(r.rpsScoreMultiplier, d.rpsScoreMultiplier, 0, 10),
      magnetStealAmount: clampInt(r.magnetStealAmount, d.magnetStealAmount, 0, 1000000),
      magnetMissPenalty: clampInt(r.magnetMissPenalty, d.magnetMissPenalty, 0, 1000000),
      magnetCollisionPenalty: clampInt(r.magnetCollisionPenalty, d.magnetCollisionPenalty, 0, 1000000),
      magnetCollisionDivisor: clampFloat(r.magnetCollisionDivisor, d.magnetCollisionDivisor, 1, 10),
      absentPenaltyPct: clampFloat(r.absentPenaltyPct, d.absentPenaltyPct, 0, 100),
      absentPenaltyMin: clampInt(r.absentPenaltyMin, d.absentPenaltyMin, 0, 1000000),
      absentPenaltyMax: clampInt(r.absentPenaltyMax, d.absentPenaltyMax, 0, 1000000),
      nearAvgRange: clampInt(r.nearAvgRange, d.nearAvgRange, 0, 100),
      nearAvgPotPercent: clampFloat(r.nearAvgPotPercent, d.nearAvgPotPercent, 0, 100),
      divisionBankSharePct: clampFloat(r.divisionBankSharePct, d.divisionBankSharePct, 0, 100),
      allowNegativeScores: typeof r.allowNegativeScores === 'boolean' ? r.allowNegativeScores : d.allowNegativeScores,
      enablePrizeBank: typeof r.enablePrizeBank === 'boolean' ? r.enablePrizeBank : d.enablePrizeBank,
      noImpOnSinglePlayer: typeof r.noImpOnSinglePlayer === 'boolean' ? r.noImpOnSinglePlayer : d.noImpOnSinglePlayer,
      noBankPayoutOnSinglePlayer: typeof r.noBankPayoutOnSinglePlayer === 'boolean' ? r.noBankPayoutOnSinglePlayer : d.noBankPayoutOnSinglePlayer,
      impPayoutFromPot: typeof r.impPayoutFromPot === 'boolean' ? r.impPayoutFromPot : d.impPayoutFromPot,
      impExcludeBankFromAvg: typeof r.impExcludeBankFromAvg === 'boolean' ? r.impExcludeBankFromAvg : d.impExcludeBankFromAvg,
      impPayoutPotCapMode: r.impPayoutPotCapMode === 'topup' ? 'topup' : 'cap',
      enableBirthdayBonus: typeof r.enableBirthdayBonus === 'boolean' ? r.enableBirthdayBonus : d.enableBirthdayBonus,
      birthdayBonusAmount: clampInt(r.birthdayBonusAmount, d.birthdayBonusAmount, 0, 1000000),
      trophyBaseCost: clampInt(r.trophyBaseCost, d.trophyBaseCost, 100, 10000000),
      trophyCostIncrement: clampInt(r.trophyCostIncrement, d.trophyCostIncrement, 0, 10000000),
      timeTurnCost: clampInt(r.timeTurnCost, d.timeTurnCost, 0, 10000000),
      enableDeposits: typeof r.enableDeposits === 'boolean' ? r.enableDeposits : d.enableDeposits,
      depositMaxPercent: clampFloat(r.depositMaxPercent, d.depositMaxPercent, 1, 100),
      depositMaxAmount: clampInt(r.depositMaxAmount, d.depositMaxAmount, 1, 10000000),
      depositMult3: clampFloat(r.depositMult3, d.depositMult3, 1, 10),
      depositMult5: clampFloat(r.depositMult5, d.depositMult5, 1, 10),
      skipSaturdayMorning: typeof r.skipSaturdayMorning === 'boolean' ? r.skipSaturdayMorning : d.skipSaturdayMorning,
      enableSpecialRounds: typeof r.enableSpecialRounds === 'boolean' ? r.enableSpecialRounds : d.enableSpecialRounds,
      snitchMode: ['morning', 'all', 'off'].includes(r.snitchMode) ? r.snitchMode : d.snitchMode,
      snitchFee: clampInt(r.snitchFee, d.snitchFee, 0, 100000),
      snitchStealAmount: clampInt(r.snitchStealAmount, d.snitchStealAmount, 0, 1000000),
      snitchCapToBalance: typeof r.snitchCapToBalance === 'boolean' ? r.snitchCapToBalance : d.snitchCapToBalance
    };
  };

  Scorer.normalizeSpecialSettings = function (rawSr) {
    const d = Scorer.DEFAULT_SPECIAL_SETTINGS;
    const s = (rawSr && typeof rawSr === 'object') ? rawSr : {};
    const xl = (s.extraLarge && typeof s.extraLarge === 'object') ? s.extraLarge : {};
    const hu = (s.hunters && typeof s.hunters === 'object') ? s.hunters : {};
    const ex = (s.extreme && typeof s.extreme === 'object') ? s.extreme : {};
    const br = (s.bribe && typeof s.bribe === 'object') ? s.bribe : {};
    const xs = (s.extraSmall && typeof s.extraSmall === 'object') ? s.extraSmall : {};

    return {
      extraLarge: {
        maxNumber: clampInt(xl.maxNumber, d.extraLarge.maxNumber, 10, 99999),
        impProximityRange: clampInt(xl.impProximityRange, d.extraLarge.impProximityRange, 0, 5000),
        avgBonusMultiplier: clampFloat(xl.avgBonusMultiplier, d.extraLarge.avgBonusMultiplier, 0, 1000),
        nearAvgRange: clampInt(xl.nearAvgRange, d.extraLarge.nearAvgRange, 0, 500),
        remainderMultiplier: clampFloat(xl.remainderMultiplier, d.extraLarge.remainderMultiplier, 0, 100)
      },
      hunters: {
        reward: clampInt(hu.reward, d.hunters.reward, 0, 1000000),
        impFine: clampInt(hu.impFine, d.hunters.impFine, 0, 1000000),
        jailCancelsImpPayout: typeof hu.jailCancelsImpPayout === 'boolean' ? hu.jailCancelsImpPayout : d.hunters.jailCancelsImpPayout,
        includeRpsSameEmoji: typeof hu.includeRpsSameEmoji === 'boolean' ? hu.includeRpsSameEmoji : d.hunters.includeRpsSameEmoji
      },
      extreme: {
        closestPenalty: clampInt(ex.closestPenalty, d.extreme.closestPenalty, 0, 1000000),
        impBonus: clampInt(ex.impBonus, d.extreme.impBonus, 0, 1000000),
        replacesImpPassive: typeof ex.replacesImpPassive === 'boolean' ? ex.replacesImpPassive : d.extreme.replacesImpPassive,
        impBonusFromPot: typeof ex.impBonusFromPot === 'boolean' ? ex.impBonusFromPot : d.extreme.impBonusFromPot,
        cancelImpTiePenalty: typeof ex.cancelImpTiePenalty === 'boolean' ? ex.cancelImpTiePenalty : d.extreme.cancelImpTiePenalty,
        cancelImpProx: typeof ex.cancelImpProx === 'boolean' ? ex.cancelImpProx : d.extreme.cancelImpProx
      },
      bribe: {
        shieldMultiplier: clampFloat(br.shieldMultiplier, d.bribe.shieldMultiplier, 0, 100),
        nonRefundableForImp: typeof br.nonRefundableForImp === 'boolean' ? br.nonRefundableForImp : d.bribe.nonRefundableForImp
      },
      extraSmall: {
        maxNumber: clampInt(xs.maxNumber, d.extraSmall.maxNumber, 1, 999),
        impProximityRange: clampInt(xs.impProximityRange, d.extraSmall.impProximityRange, 0, 100),
        avgBonusMultiplier: clampFloat(xs.avgBonusMultiplier, d.extraSmall.avgBonusMultiplier, 0, 1000),
        nearAvgRange: clampInt(xs.nearAvgRange, d.extraSmall.nearAvgRange, 0, 100)
      }
    };
  };

  Scorer.getActiveRules = function (st) {
    const s = (st && st.settings) ? st.settings : {};
    return Scorer.normalizeRules(s.rules, s.maxNumber);
  };

  Scorer.getSpecialSettings = function (st) {
    const s = (st && st.settings) ? st.settings : {};
    return Scorer.normalizeSpecialSettings(s.specialSettings);
  };

  Scorer.hasCustomRules = function (st) {
    const cur = Scorer.getActiveRules(st);
    const def = Scorer.DEFAULT_RULES;
    if (Object.keys(def).some(function (k) { return cur[k] !== def[k]; })) return true;
    const curSr = Scorer.getSpecialSettings(st);
    const defSr = Scorer.DEFAULT_SPECIAL_SETTINGS;
    return JSON.stringify(curSr) !== JSON.stringify(defSr);
  };

  Scorer.getEffectiveRoundContext = function (state) {
    const rules = Scorer.getActiveRules(state);
    const sr = Scorer.getSpecialSettings(state);
    const weekday = (typeof state.weekday === 'number' && state.weekday >= 0 && state.weekday <= 6)
      ? state.weekday : ((Math.max(1, state.day || 1) - 1) % 7);
    const slot = state.slot || '10:00';
    const override = state.specialOverride || 'auto';

    let specialId = 'none';
    if (override !== 'auto' && Scorer.SPECIAL_ROUNDS[override]) {
      specialId = override;
    } else if (rules.enableSpecialRounds && slot === '20:00' && Scorer.WEEKDAY_SPECIAL_MAP[weekday]) {
      specialId = Scorer.WEEKDAY_SPECIAL_MAP[weekday];
    }

    const specialMeta = Scorer.SPECIAL_ROUNDS[specialId] || Scorer.SPECIAL_ROUNDS.none;

    const slots = (state.settings && Array.isArray(state.settings.timeSlots) && state.settings.timeSlots.length > 0)
      ? state.settings.timeSlots
      : Scorer.DEFAULT_TIME_SLOTS;
    const slotTrim = String(slot || '').trim();
    const isMorningSlot = slotTrim === '10:00' || /^10:00\b/i.test(slotTrim) || (slots.length > 1 && slotTrim === String(slots[0] || '').trim());
    const snitchOverride = ['auto', 'on', 'off'].includes(state.snitchOverride) ? state.snitchOverride : 'auto';
    const snitchAutoActive =
      rules.snitchMode === 'all' ||
      (rules.snitchMode === 'morning' && isMorningSlot);
    const snitchActive = snitchOverride === 'on'
      ? true
      : (snitchOverride === 'off' ? false : snitchAutoActive);

    const eff = {
      maxNumber: rules.maxNumber,
      remainderDivisor: rules.remainderDivisor,
      avgBonusMultiplier: rules.avgBonusMultiplier,
      impProximityRange: rules.impProximityRange,
      nearAvgRange: rules.nearAvgRange,
      remainderMultiplier: 1
    };

    if (specialId === 'extraLarge') {
      eff.maxNumber = sr.extraLarge.maxNumber;
      eff.impProximityRange = sr.extraLarge.impProximityRange;
      eff.avgBonusMultiplier = sr.extraLarge.avgBonusMultiplier;
      eff.nearAvgRange = sr.extraLarge.nearAvgRange;
      eff.remainderMultiplier = sr.extraLarge.remainderMultiplier;
    } else if (specialId === 'extraSmall') {
      eff.maxNumber = sr.extraSmall.maxNumber;
      eff.impProximityRange = sr.extraSmall.impProximityRange;
      eff.avgBonusMultiplier = sr.extraSmall.avgBonusMultiplier;
      eff.nearAvgRange = sr.extraSmall.nearAvgRange;
    }

    return {
      weekday: weekday,
      weekdayMeta: Scorer.WEEKDAYS[weekday],
      slot: slot,
      specialId: specialId,
      specialMeta: specialMeta,
      isHunters: specialId === 'hunters',
      isExtreme: specialId === 'extreme',
      isBribe: specialId === 'bribe',
      isExtraLarge: specialId === 'extraLarge',
      isExtraSmall: specialId === 'extraSmall',
      snitchActive: snitchActive,
      snitchAutoActive: snitchAutoActive,
      snitchOverride: snitchOverride,
      rules: rules,
      sr: sr,
      eff: eff
    };
  };

  Scorer.getNextSchedulePosition = function (state) {
    const rules = Scorer.getActiveRules(state);
    const slots = (state.settings && Array.isArray(state.settings.timeSlots) && state.settings.timeSlots.length > 0)
      ? state.settings.timeSlots
      : Scorer.DEFAULT_TIME_SLOTS;

    let day = state.day || 1;
    let weekday = (typeof state.weekday === 'number' && state.weekday >= 0 && state.weekday <= 6)
      ? state.weekday : ((day - 1) % 7);
    let slotIdx = slots.indexOf(state.slot);
    if (slotIdx < 0) slotIdx = 0;

    if (slotIdx < slots.length - 1) {
      slotIdx += 1;
    } else {
      slotIdx = 0;
      day += 1;
      weekday = (weekday + 1) % 7;
    }

    if (rules.skipSaturdayMorning && weekday === 6 && slots[slotIdx] === '10:00' && slots.length > 1) {
      slotIdx += 1;
    }

    return {
      day: day,
      weekday: weekday,
      slot: slots[slotIdx]
    };
  };

  Scorer.computeAbsentPenalty = function (score, rules) {
    const s = Math.max(0, Number(score) || 0);
    const pct = rules.absentPenaltyPct;
    const afterPct = s > 0 ? Math.ceil(s * (1 - pct / 100)) : 0;
    const pctLoss = Math.max(0, s - afterPct);
    const minP = rules.absentPenaltyMin;
    const maxP = Math.max(minP, rules.absentPenaltyMax);
    return Math.min(maxP, Math.max(minP, pctLoss));
  };

  Scorer.getNextTrophyCost = function (player, rules) {
    const count = (player && typeof player.trophies === 'number' && player.trophies > 0) ? Math.floor(player.trophies) : 0;
    return rules.trophyBaseCost + count * rules.trophyCostIncrement;
  };

  Scorer.getMaxDeposit = function (score, rules) {
    const s = Math.max(0, Number(score) || 0);
    const pctCap = Math.floor(s * (rules.depositMaxPercent / 100));
    return Math.min(rules.depositMaxAmount, pctCap);
  };

  Scorer.getTrophyLeaderInfo = function (players) {
    const list = Array.isArray(players) ? players : [];
    if (list.length === 0) return { leaders: [], maxTrophies: 0, isTie: false, hasTrophies: false };
    const maxTrophies = Math.max.apply(null, list.map(function (p) { return p.trophies || 0; }));
    const topTrophy = list.filter(function (p) { return (p.trophies || 0) === maxTrophies; });
    if (topTrophy.length <= 1) {
      return { leaders: topTrophy, maxTrophies: maxTrophies, isTie: false, hasTrophies: maxTrophies > 0 };
    }
    const maxScore = Math.max.apply(null, topTrophy.map(function (p) { return p.score || 0; }));
    const topBoth = topTrophy.filter(function (p) { return (p.score || 0) === maxScore; });
    return {
      leaders: topBoth,
      maxTrophies: maxTrophies,
      isTie: topBoth.length > 1,
      hasTrophies: maxTrophies > 0
    };
  };

  Scorer.normalizeDeposit = function (raw) {
    if (!raw || typeof raw !== 'object') return null;
    const amount = Math.round(Number(raw.amount) || 0);
    const term = Number(raw.term) === 5 ? 5 : (Number(raw.term) === 3 ? 3 : 0);
    if (amount <= 0 || !term) return null;
    const roundsRemaining = Math.max(0, Math.floor(Number(raw.roundsRemaining) || 0));
    const multiplier = (typeof raw.multiplier === 'number' && raw.multiplier > 0)
      ? raw.multiplier : (term === 5 ? 2 : 1.5);
    const payout = (typeof raw.payout === 'number' && raw.payout > 0)
      ? Math.round(raw.payout) : Math.ceil(amount * multiplier);
    return {
      amount: amount,
      term: term,
      roundsRemaining: roundsRemaining,
      multiplier: multiplier,
      payout: payout,
      createdRound: Math.max(1, Math.floor(Number(raw.createdRound) || 1))
    };
  };

  Scorer.clonePlayers = function (players) {
    return (players || []).map(function (p) {
      return {
        ...p,
        trophies: p.trophies || 0,
        timeTurn: Boolean(p.timeTurn),
        deposit: p.deposit ? { ...p.deposit } : null
      };
    });
  };

  Scorer.createDefaultState = function () {
    return {
      players: [
        { id: 'p1', name: 'Player 1', score: 0, color: Scorer.PLAYER_COLORS[0], trophies: 0, timeTurn: false, deposit: null },
        { id: 'p2', name: 'Player 2', score: 0, color: Scorer.PLAYER_COLORS[1], trophies: 0, timeTurn: false, deposit: null },
        { id: 'p3', name: 'Player 3', score: 0, color: Scorer.PLAYER_COLORS[2], trophies: 0, timeTurn: false, deposit: null },
        { id: 'p4', name: 'Player 4', score: 0, color: Scorer.PLAYER_COLORS[3], trophies: 0, timeTurn: false, deposit: null }
      ],
      prizeBank: 0,
      day: 1,
      weekday: 0,
      slot: '10:00',
      specialOverride: 'auto',
      snitchOverride: 'auto',
      roundNumber: 1,
      settings: {
        maxNumber: 99,
        impPayoutMode: 'bonuses',
        prizeBankTiming: 'afterLosses',
        waIncludeRoundHeader: false,
        waIncludeBank: true,
        waIncludeScores: false,
        waIncludeInteractions: true,
        timeSlots: Scorer.DEFAULT_TIME_SLOTS.slice(),
        rules: { ...Scorer.DEFAULT_RULES },
        specialSettings: Scorer.normalizeSpecialSettings(Scorer.DEFAULT_SPECIAL_SETTINGS),
        templates: { ...Scorer.DEFAULT_TEMPLATES }
      },
      history: [],
      auditLog: [],
      rev: 0,
      updatedAt: Date.now()
    };
  };

  Scorer.normalizeState = function (raw) {
    const def = Scorer.createDefaultState();
    if (!raw || typeof raw !== 'object') return def;

    const s = (raw.settings && typeof raw.settings === 'object') ? raw.settings : {};
    const rules = Scorer.normalizeRules(s.rules, s.maxNumber);
    const specialSettings = Scorer.normalizeSpecialSettings(s.specialSettings);
    const allowNeg = rules.allowNegativeScores;

    let players = def.players;
    if (Array.isArray(raw.players) && raw.players.length >= 2 && raw.players.length <= 12) {
      players = raw.players.map(function (p, i) {
        const rawScore = (p && typeof p.score === 'number' && Number.isFinite(p.score)) ? Math.round(p.score) : 0;
        return {
          id: (p && typeof p.id === 'string' && p.id) ? p.id : 'p' + (i + 1),
          name: (p && typeof p.name === 'string' && p.name.trim()) ? p.name.trim() : 'Player ' + (i + 1),
          score: allowNeg ? rawScore : Math.max(0, rawScore),
          color: (p && typeof p.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(p.color))
            ? p.color
            : Scorer.PLAYER_COLORS[i % Scorer.PLAYER_COLORS.length],
          trophies: (p && typeof p.trophies === 'number' && Number.isFinite(p.trophies) && p.trophies >= 0) ? Math.floor(p.trophies) : 0,
          timeTurn: Boolean(p && p.timeTurn),
          deposit: Scorer.normalizeDeposit(p && p.deposit)
        };
      });
    }

    const timeSlots = (Array.isArray(s.timeSlots) && s.timeSlots.length > 0)
      ? s.timeSlots.map(function (x) { return String(x).trim(); }).filter(Boolean)
      : Scorer.DEFAULT_TIME_SLOTS.slice();
    if (timeSlots.length === 0) timeSlots.push('10:00', '20:00');

    const prizeBank = (typeof raw.prizeBank === 'number' && Number.isFinite(raw.prizeBank))
      ? Math.max(0, Math.round(raw.prizeBank)) : 0;
    const day = (typeof raw.day === 'number' && raw.day >= 1) ? Math.floor(raw.day) : 1;
    const weekday = (typeof raw.weekday === 'number' && raw.weekday >= 0 && raw.weekday <= 6)
      ? Math.floor(raw.weekday) : ((day - 1) % 7);
    let slot = (typeof raw.slot === 'string' && timeSlots.includes(raw.slot)) ? raw.slot : timeSlots[0];
    if (rules.skipSaturdayMorning && weekday === 6 && slot === '10:00' && timeSlots.length > 1) {
      slot = timeSlots[1];
    }
    const specialOverride = (typeof raw.specialOverride === 'string' && (raw.specialOverride === 'auto' || Scorer.SPECIAL_ROUNDS[raw.specialOverride]))
      ? raw.specialOverride : 'auto';
    const snitchOverride = ['auto', 'on', 'off'].includes(raw.snitchOverride) ? raw.snitchOverride : 'auto';
    const roundNumber = (typeof raw.roundNumber === 'number' && raw.roundNumber >= 1) ? Math.floor(raw.roundNumber) : 1;

    return {
      players: players,
      prizeBank: prizeBank,
      day: day,
      weekday: weekday,
      slot: slot,
      specialOverride: specialOverride,
      snitchOverride: snitchOverride,
      roundNumber: roundNumber,
      settings: {
        maxNumber: rules.maxNumber,
        impPayoutMode: s.impPayoutMode === 'net' ? 'net' : 'bonuses',
        prizeBankTiming: s.prizeBankTiming === 'beforeLosses' ? 'beforeLosses' : 'afterLosses',
        waIncludeRoundHeader: typeof s.waIncludeRoundHeader === 'boolean' ? s.waIncludeRoundHeader : false,
        waIncludeBank: typeof s.waIncludeBank === 'boolean' ? s.waIncludeBank : true,
        waIncludeScores: typeof s.waIncludeScores === 'boolean' ? s.waIncludeScores : false,
        waIncludeInteractions: typeof s.waIncludeInteractions === 'boolean' ? s.waIncludeInteractions : true,
        timeSlots: timeSlots,
        rules: rules,
        specialSettings: specialSettings,
        templates: Scorer.normalizeTemplates(s.templates)
      },
      history: Array.isArray(raw.history) ? raw.history : [],
      auditLog: Array.isArray(raw.auditLog) ? raw.auditLog : [],
      rev: (typeof raw.rev === 'number' && raw.rev >= 0) ? Math.floor(raw.rev) : 0,
      updatedAt: (typeof raw.updatedAt === 'number' && raw.updatedAt > 0) ? raw.updatedAt : Date.now()
    };
  };

  Scorer.encodeStateToHash = function (obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };

  Scorer.decodeStateFromHash = function (str) {
    const b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json);
  };

  Scorer.loadInitialState = function () {
    try {
      if (window.location.hash && window.location.hash.startsWith('#state=')) {
        const encoded = window.location.hash.slice('#state='.length);
        if (encoded) {
          const decoded = Scorer.decodeStateFromHash(encoded);
          const norm = Scorer.normalizeState(decoded);
          Scorer.safeSetStorage(Scorer.STORAGE_KEY, JSON.stringify(norm));
          return norm;
        }
      }
    } catch (e) { /* ignore */ }

    try {
      const raw = Scorer.safeGetStorage(Scorer.STORAGE_KEY);
      if (raw) return Scorer.normalizeState(JSON.parse(raw));
    } catch (e) { /* fallback */ }

    return Scorer.createDefaultState();
  };

  Scorer.loadPrefs = function () {
    const def = { theme: 'auto', accent: 'slate', compact: false, autoPollSec: 0, rulesLang: 'en' };
    try {
      const raw = Scorer.safeGetStorage(Scorer.PREFS_KEY);
      if (!raw) return def;
      const p = JSON.parse(raw);
      return {
        theme: ['auto', 'light', 'dark'].includes(p.theme) ? p.theme : 'auto',
        accent: ['slate', 'emerald', 'indigo', 'amber', 'rose'].includes(p.accent) ? p.accent : 'slate',
        compact: Boolean(p.compact),
        autoPollSec: [0, 15, 30, 60].includes(Number(p.autoPollSec)) ? Number(p.autoPollSec) : 0,
        rulesLang: p.rulesLang === 'he' ? 'he' : 'en'
      };
    } catch (e) {
      return def;
    }
  };

  Scorer.savePrefs = function (prefs) {
    Scorer.safeSetStorage(Scorer.PREFS_KEY, JSON.stringify(prefs));
  };

  Scorer.getStateByteSize = function (obj) {
    try {
      return new TextEncoder().encode(JSON.stringify(obj)).length;
    } catch (e) {
      return JSON.stringify(obj).length;
    }
  };
})(window);
