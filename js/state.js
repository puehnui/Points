(function (global) {
  'use strict';
  const Scorer = global.Scorer;

  Scorer.safeGetStorage = function (key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  };

  Scorer.safeSetStorage = function (key, val) {
    try { localStorage.setItem(key, val); return true; } catch (e) { return false; }
  };

  Scorer.normalizeTemplates = function (rawTpl) {
    const out = { ...Scorer.DEFAULT_TEMPLATES };
    if (rawTpl && typeof rawTpl === 'object') {
      Object.keys(Scorer.DEFAULT_TEMPLATES).forEach(function (k) {
        if (typeof rawTpl[k] === 'string' && rawTpl[k].trim()) {
          out[k] = rawTpl[k].trim();
        }
      });
    }
    return out;
  };

  Scorer.normalizeRules = function (rawRules, legacyMaxNumber) {
    const d = Scorer.DEFAULT_RULES;
    const r = (rawRules && typeof rawRules === 'object') ? rawRules : {};
    const num = function (val, fallback, min, max) {
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      const clamped = Math.round(n);
      if (min !== undefined && clamped < min) return min;
      if (max !== undefined && clamped > max) return max;
      return clamped;
    };

    const maxNumber = r.maxNumber !== undefined
      ? num(r.maxNumber, d.maxNumber, 5, 9999)
      : (legacyMaxNumber === 999 ? 999 : d.maxNumber);

    return {
      maxNumber: maxNumber,
      remainderDivisor: num(r.remainderDivisor, d.remainderDivisor, 2, 10),
      avgBonusMultiplier: num(r.avgBonusMultiplier, d.avgBonusMultiplier, 0, 1000),
      avgTiePenalty: num(r.avgTiePenalty, d.avgTiePenalty, 0, 1000000),
      impTiePenalty: num(r.impTiePenalty, d.impTiePenalty, 0, 1000000),
      impProximityRange: num(r.impProximityRange, d.impProximityRange, 0, 500),
      impProximityPenalty: num(r.impProximityPenalty, d.impProximityPenalty, 0, 1000000),
      bankSoloBonus: num(r.bankSoloBonus, d.bankSoloBonus, 0, 1000000),
      rpsSoloBonus: num(r.rpsSoloBonus, d.rpsSoloBonus, 0, 1000000),
      rpsTrianglePenalty: num(r.rpsTrianglePenalty, d.rpsTrianglePenalty, 0, 1000000),
      magnetStealAmount: num(r.magnetStealAmount, d.magnetStealAmount, 0, 1000000),
      magnetMissPenalty: num(r.magnetMissPenalty, d.magnetMissPenalty, 0, 1000000),
      magnetCollisionPenalty: num(r.magnetCollisionPenalty, d.magnetCollisionPenalty, 0, 1000000),
      absentPenalty: num(r.absentPenalty, d.absentPenalty, 0, 1000000),
      nearAvgRange: num(r.nearAvgRange, d.nearAvgRange, 0, 100),
      allowNegativeScores: typeof r.allowNegativeScores === 'boolean' ? r.allowNegativeScores : d.allowNegativeScores,
      enablePrizeBank: typeof r.enablePrizeBank === 'boolean' ? r.enablePrizeBank : d.enablePrizeBank
    };
  };

  Scorer.hasCustomRules = function (st) {
    const cur = Scorer.getActiveRules(st);
    const def = Scorer.DEFAULT_RULES;
    return Object.keys(def).some(function (k) { return cur[k] !== def[k]; });
  };

  Scorer.getActiveRules = function (st) {
    const s = (st && st.settings) ? st.settings : {};
    return Scorer.normalizeRules(s.rules, s.maxNumber);
  };

  Scorer.createDefaultState = function () {
    return {
      players: [
        { id: 'p1', name: 'Player 1', score: 0, color: Scorer.PLAYER_COLORS[0] },
        { id: 'p2', name: 'Player 2', score: 0, color: Scorer.PLAYER_COLORS[1] },
        { id: 'p3', name: 'Player 3', score: 0, color: Scorer.PLAYER_COLORS[2] },
        { id: 'p4', name: 'Player 4', score: 0, color: Scorer.PLAYER_COLORS[3] }
      ],
      prizeBank: 0,
      day: 1,
      slot: '10:00',
      roundNumber: 1,
      settings: {
        maxNumber: 99,
        impPayoutMode: 'bonuses',
        prizeBankTiming: 'afterLosses',
        waIncludeRoundHeader: false,
        waIncludeBank: true,
        waIncludeScores: false,
        timeSlots: Scorer.DEFAULT_TIME_SLOTS.slice(),
        rules: { ...Scorer.DEFAULT_RULES },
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
            : Scorer.PLAYER_COLORS[i % Scorer.PLAYER_COLORS.length]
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
    const slot = (typeof raw.slot === 'string' && timeSlots.includes(raw.slot)) ? raw.slot : timeSlots[0];
    const roundNumber = (typeof raw.roundNumber === 'number' && raw.roundNumber >= 1) ? Math.floor(raw.roundNumber) : 1;

    return {
      players: players,
      prizeBank: prizeBank,
      day: day,
      slot: slot,
      roundNumber: roundNumber,
      settings: {
        maxNumber: rules.maxNumber,
        impPayoutMode: s.impPayoutMode === 'net' ? 'net' : 'bonuses',
        prizeBankTiming: s.prizeBankTiming === 'beforeLosses' ? 'beforeLosses' : 'afterLosses',
        waIncludeRoundHeader: typeof s.waIncludeRoundHeader === 'boolean' ? s.waIncludeRoundHeader : false,
        waIncludeBank: typeof s.waIncludeBank === 'boolean' ? s.waIncludeBank : true,
        waIncludeScores: typeof s.waIncludeScores === 'boolean' ? s.waIncludeScores : false,
        timeSlots: timeSlots,
        rules: rules,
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
