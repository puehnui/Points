(function (global) {
  'use strict';
  const Scorer = global.Scorer = global.Scorer || {};

  // Supabase cloud sync defaults (safe public URL + publishable key only)
  Scorer.DEFAULT_SUPABASE_URL = "https://spckmxvlogzskosghfwz.supabase.co";
  Scorer.DEFAULT_SUPABASE_KEY = "sb_publishable_QPUN28FGxLYQC9wWep-MwA_4zVL0Jc4";
  Scorer.DEFAULT_ROOM_ID = "main";
  Scorer.SUPABASE_TABLE = "game_rooms";

  Scorer.STORAGE_KEY = 'wa_points_scorer_v3';
  Scorer.SUPABASE_CFG_KEY = 'wa_points_scorer_supabase_v1';
  Scorer.ACTOR_KEY = 'wa_points_scorer_actor_v3';
  Scorer.PREFS_KEY = 'wa_points_scorer_prefs_v1';

  Scorer.PLAYER_COLORS = [
    '#2563eb', '#dc2626', '#16a34a', '#d97706',
    '#9333ea', '#0891b2', '#db2777', '#4f46e5',
    '#65a30d', '#ea580c', '#0d9488', '#be123c'
  ];

  Scorer.WEEKDAYS = [
    { idx: 0, en: 'Sunday',    shortEn: 'Sun', he: 'ראשון' },
    { idx: 1, en: 'Monday',    shortEn: 'Mon', he: 'שני' },
    { idx: 2, en: 'Tuesday',   shortEn: 'Tue', he: 'שלישי' },
    { idx: 3, en: 'Wednesday', shortEn: 'Wed', he: 'רביעי' },
    { idx: 4, en: 'Thursday',  shortEn: 'Thu', he: 'חמישי' },
    { idx: 5, en: 'Friday',    shortEn: 'Fri', he: 'שישי' },
    { idx: 6, en: 'Saturday',  shortEn: 'Sat', he: 'שבת' }
  ];

  Scorer.SPECIAL_ROUNDS = {
    none:       { id: 'none',       icon: '🎲', en: 'Normal Round', he: 'סיבוב רגיל',      dayIdx: null },
    extraLarge: { id: 'extraLarge', icon: '🫈', en: 'Extra-Large',  he: 'אקסטרה-לארג\'',   dayIdx: 0 },
    hunters:    { id: 'hunters',    icon: '🙃', en: 'Hunters',      he: 'ציידים',          dayIdx: 1 },
    extreme:    { id: 'extreme',    icon: '⛰️', en: 'Extreme',      he: 'אקסטרים',         dayIdx: 2 },
    bribe:      { id: 'bribe',      icon: '💰', en: 'Bribe',        he: 'שוחד',            dayIdx: 3 },
    extraSmall: { id: 'extraSmall', icon: '👶', en: 'Extra-Small',  he: 'אקסטרה-סמול',     dayIdx: 4 }
  };

  // Default Sun–Thu 20:00 special round mapping
  Scorer.WEEKDAY_SPECIAL_MAP = {
    0: 'extraLarge',
    1: 'hunters',
    2: 'extreme',
    3: 'bribe',
    4: 'extraSmall'
  };

  // Customizable core scoring rules
  Scorer.DEFAULT_RULES = {
    maxNumber: 99,
    remainderDivisor: 3,
    avgBonusMultiplier: 5,
    avgTiePenalty: 1000,
    impTiePenalty: 1000,
    doubleTiePenaltyCap: 1000,
    impProximityRange: 2,
    impProximityPenalty: 500,
    bankSoloBonus: 500,
    rpsSoloBonus: 500,
    rpsTrianglePenalty: 500,
    rpsScoreMultiplier: 0.5,
    magnetStealAmount: 350,
    magnetMissPenalty: 500,
    magnetCollisionPenalty: 1000,
    magnetCollisionDivisor: 1.5,
    absentPenaltyPct: 10,
    absentPenaltyMin: 300,
    absentPenaltyMax: 1500,
    nearAvgRange: 1,
    nearAvgPotPercent: 25,
    divisionBankSharePct: 50,
    allowNegativeScores: false,
    enablePrizeBank: true,
    // New core rules
    noImpOnSinglePlayer: true,
    noBankPayoutOnSinglePlayer: true,
    impPayoutFromPot: true,
    impExcludeBankFromAvg: true,
    impPayoutPotCapMode: 'cap', // 'cap' | 'topup'
    // Birthday 000 bonus
    enableBirthdayBonus: true,
    birthdayBonusAmount: 1001,
    // Shop & Trophies
    trophyBaseCost: 20000,
    trophyCostIncrement: 5000,
    timeTurnCost: 4000,
    // Bank Deposits (Investments)
    enableDeposits: true,
    depositMaxPercent: 25,
    depositMaxAmount: 2500,
    depositMult3: 1.5,
    depositMult5: 2,
    // Schedule & Snitching
    skipSaturdayMorning: true,
    enableSpecialRounds: true,
    snitchMode: 'morning', // 'morning' (10:00) | 'all' | 'off'
    snitchFee: 10,
    snitchStealAmount: 500,
    snitchCapToBalance: true
  };

  // Customizable Special Round settings (Sun–Thu 20:00)
  Scorer.DEFAULT_SPECIAL_SETTINGS = {
    extraLarge: {
      maxNumber: 999,
      impProximityRange: 20,
      avgBonusMultiplier: 1,
      nearAvgRange: 1,
      remainderMultiplier: 1
    },
    hunters: {
      reward: 1500,
      impFine: 500,
      jailCancelsImpPayout: true,
      includeRpsSameEmoji: true
    },
    extreme: {
      closestPenalty: 1000,
      impBonus: 1000,
      replacesImpPassive: true,
      impBonusFromPot: false,
      cancelImpTiePenalty: true,
      cancelImpProx: false
    },
    bribe: {
      shieldMultiplier: 2,
      nonRefundableForImp: true
    },
    extraSmall: {
      maxNumber: 9,
      impProximityRange: 1,
      avgBonusMultiplier: 5,
      nearAvgRange: 0
    }
  };

  Scorer.RULE_PRESETS = {
    standard: { ...Scorer.DEFAULT_RULES },
    highStakes: {
      ...Scorer.DEFAULT_RULES,
      avgTiePenalty: 2000,
      impTiePenalty: 2000,
      doubleTiePenaltyCap: 2000,
      impProximityPenalty: 1000,
      bankSoloBonus: 1000,
      rpsSoloBonus: 1000,
      rpsTrianglePenalty: 1000,
      magnetStealAmount: 700,
      magnetMissPenalty: 1000,
      magnetCollisionPenalty: 2000,
      absentPenaltyMin: 600,
      absentPenaltyMax: 3000,
      snitchFee: 20,
      snitchStealAmount: 1000
    },
    chaos: {
      ...Scorer.DEFAULT_RULES,
      maxNumber: 999,
      impProximityRange: 10,
      nearAvgRange: 2,
      snitchMode: 'all'
    }
  };

  Scorer.DEFAULT_TIME_SLOTS = ['10:00', '20:00'];

  Scorer.DEFAULT_TEMPLATES = {
    header: '*תוצאות:*',
    clouds: '{names} עלו לשמיים עם {emoji}!',
    hat: '{names} נעלמו בתוך הכובע {emoji}!',
    skull: '{names} הפכו לגולגולת {emoji}!',
    fire: '{names} נשרפו ב{emoji}!',
    rpsRockScissors: '{winners} שבחר 🪨 שבר את {losers} שבחר ✂️!',
    rpsScissorsPaper: '{winners} שבחר ✂️ גזר את {losers} שבחר 📃!',
    rpsPaperRock: '{winners} שבחר 📃 עטף את {losers} שבחר 🪨!',
    rpsTriangle: 'משולש אבן-נייר-מספריים! {names} הפסידו {penalty}-!',
    magnetSteal: '{winner} עם 🧲 מגנט {stealEach} מ{targets} (סה"כ +{amount})!',
    magnetMiss: '{names} בחר 🧲 אבל לא היה ממי לגנוב ({penalty}-)!',
    magnetCollision: '{names} נדבקו אחד לשני עם 🧲 (הגבוה מבין ÷1.5 ו-{penalty}-)!',
    impTie: 'תיקו על אימפוסטר ({penalty}-): {names}!',
    impProx: 'קרוב לאימפוסטר ({penalty}-): {names}!',
    hunterCatch: '🙃 {hunters} תפסו את האימפוסטר ({imp}) וקיבלו +{reward}! {imp} נכנס לכלא ({fine}- לקופה)!',
    snitchHit: '{snitcher} הלשין בהצלחה על {target} {emoji}!',
    snitchMiss: '{names} הלשינו וטעו ({totalFee} לקופה)'
  };

  Scorer.EMOJIS = [
    {
      id: 'clouds',
      group: 'bank',
      label: 'Clouds',
      heLabel: 'עננים',
      aliases: ['clouds', 'cloud', 'עננים', 'ענן', '😶‍🌫️', '😶'],
      unicode: '😶‍🌫️',
      svg: `<svg viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="17" r="11" fill="#FDE047" stroke="#CA8A04" stroke-width="1.3"/>
        <circle cx="14.5" cy="14.5" r="1.4" fill="#1F2937"/>
        <circle cx="21.5" cy="14.5" r="1.4" fill="#1F2937"/>
        <path d="M14.5 19.5 Q18 22 21.5 19.5" fill="none" stroke="#1F2937" stroke-width="1.4" stroke-linecap="round"/>
        <path d="M5 24 C3 24 2 21 4.5 19.5 C4 16.5 7.5 15 10 16.5 C12 14.5 16 15.5 16.5 18 C18.5 17 21 18.5 21 20.5 C23 20 25 22 23.5 24 Z" fill="#FFFFFF" stroke="#9CA3AF" stroke-width="1.1"/>
        <path d="M13 28 C10.5 28 10 24.5 12.5 23.5 C13 20.5 16.5 19.5 19 21 C21.5 18.5 26 19.5 27 22.5 C29.5 22.5 31 24.5 30.5 26.5 C32 27.5 30.5 29.5 28 29.5 L13 29.5 Z" fill="#F9FAFB" stroke="#9CA3AF" stroke-width="1.1"/>
      </svg>`
    },
    {
      id: 'hat',
      group: 'bank',
      label: 'Top Hat',
      heLabel: 'כובע',
      aliases: ['hat', 'tophat', 'top', 'כובע', '🎩'],
      unicode: '🎩',
      svg: `<svg viewBox="0 0 36 36" aria-hidden="true">
        <rect x="10" y="7" width="16" height="17" rx="2" fill="#1F2937" stroke="#111827" stroke-width="1.2"/>
        <rect x="10" y="19" width="16" height="3.5" fill="#DC2626"/>
        <ellipse cx="18" cy="25" rx="14" ry="4" fill="#374151" stroke="#111827" stroke-width="1.2"/>
      </svg>`
    },
    {
      id: 'skull',
      group: 'bank',
      label: 'Skull',
      heLabel: 'גולגולת',
      aliases: ['skull', 'גולגולת', '💀'],
      unicode: '💀',
      svg: `<svg viewBox="0 0 36 36" aria-hidden="true">
        <path d="M18 5 C10.5 5 6 10 6 16.5 C6 21 8.5 24 11 25.5 L11 29.5 C11 30.5 12 31 13 31 L23 31 C24 31 25 30.5 25 29.5 L25 25.5 C27.5 24 30 21 30 16.5 C30 10 25.5 5 18 5 Z" fill="#F9FAFB" stroke="#374151" stroke-width="1.4"/>
        <circle cx="13.5" cy="17.5" r="3" fill="#1F2937"/>
        <circle cx="22.5" cy="17.5" r="3" fill="#1F2937"/>
        <path d="M18 20.5 L16.5 23.5 L19.5 23.5 Z" fill="#1F2937"/>
        <line x1="15" y1="27" x2="15" y2="31" stroke="#374151" stroke-width="1.3"/>
        <line x1="18" y1="27" x2="18" y2="31" stroke="#374151" stroke-width="1.3"/>
        <line x1="21" y1="27" x2="21" y2="31" stroke="#374151" stroke-width="1.3"/>
      </svg>`
    },
    {
      id: 'fire',
      group: 'bank',
      label: 'Fire',
      heLabel: 'אש',
      aliases: ['fire', 'אש', '🔥'],
      unicode: '🔥',
      svg: `<svg viewBox="0 0 36 36" aria-hidden="true">
        <path d="M18 4 C18 4 27 11.5 27 20.5 C27 26.5 23 31 18 31 C13 31 9 26.5 9 20.5 C9 16 11.5 13 13 11.5 C12.5 14 13.5 15.5 14.5 16 C14 11 16.5 7 18 4 Z" fill="#F97316" stroke="#C2410C" stroke-width="1.2"/>
        <path d="M18 14 C18 14 23 18.5 23 23 C23 26.5 20.8 29 18 29 C15.2 29 13 26.5 13 23 C13 20 15 17 18 14 Z" fill="#FACC15"/>
      </svg>`
    },
    {
      id: 'rock',
      group: 'rps',
      label: 'Rock',
      heLabel: 'אבן',
      aliases: ['rock', 'stone', 'אבן', '🪨'],
      unicode: '🪨',
      svg: `<svg viewBox="0 0 36 36" aria-hidden="true">
        <polygon points="7,24 11,11 21,7 29,14 30,25 20,30 9,29" fill="#9CA3AF" stroke="#374151" stroke-width="1.3" stroke-linejoin="round"/>
        <polygon points="11,11 21,7 22,17 12,18" fill="#D1D5DB"/>
        <polygon points="21,7 29,14 22,17" fill="#6B7280"/>
        <polygon points="22,17 29,14 30,25 20,30" fill="#4B5563"/>
        <polygon points="7,24 12,18 22,17 20,30 9,29" fill="#9CA3AF"/>
      </svg>`
    },
    {
      id: 'paper',
      group: 'rps',
      label: 'Paper',
      heLabel: 'נייר',
      aliases: ['paper', 'נייר', 'דף', '📃', '📄'],
      unicode: '📃',
      svg: `<svg viewBox="0 0 36 36" aria-hidden="true">
        <path d="M9 5 L22 5 L28 11 L28 31 L9 31 Z" fill="#FFFFFF" stroke="#374151" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M22 5 L22 11 L28 11 Z" fill="#E5E7EB" stroke="#374151" stroke-width="1.2" stroke-linejoin="round"/>
        <line x1="13" y1="15" x2="24" y2="15" stroke="#6B7280" stroke-width="1.6" stroke-linecap="round"/>
        <line x1="13" y1="20" x2="24" y2="20" stroke="#6B7280" stroke-width="1.6" stroke-linecap="round"/>
        <line x1="13" y1="25" x2="20" y2="25" stroke="#6B7280" stroke-width="1.6" stroke-linecap="round"/>
      </svg>`
    },
    {
      id: 'scissors',
      group: 'rps',
      label: 'Scissors',
      heLabel: 'מספריים',
      aliases: ['scissors', 'scissor', 'מספריים', '✂️', '✂'],
      unicode: '✂️',
      svg: `<svg viewBox="0 0 36 36" aria-hidden="true">
        <line x1="13" y1="23" x2="28" y2="8" stroke="#6B7280" stroke-width="2.6" stroke-linecap="round"/>
        <line x1="13" y1="13" x2="28" y2="28" stroke="#9CA3AF" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="19" cy="18" r="1.5" fill="#1F2937"/>
        <circle cx="10" cy="11" r="4.5" fill="none" stroke="#DC2626" stroke-width="2.4"/>
        <circle cx="10" cy="25" r="4.5" fill="none" stroke="#DC2626" stroke-width="2.4"/>
      </svg>`
    },
    {
      id: 'magnet',
      group: 'magnet',
      label: 'Magnet',
      heLabel: 'מגנט',
      aliases: ['magnet', 'מגנט', '🧲'],
      unicode: '🧲',
      svg: `<svg viewBox="0 0 36 36" aria-hidden="true">
        <path d="M9 7 L9 20 C9 26 13 30 18 30 C23 30 27 26 27 20 L27 7 L21.5 7 L21.5 20 C21.5 22.5 20 24.5 18 24.5 C16 24.5 14.5 22.5 14.5 20 L14.5 7 Z" fill="#DC2626" stroke="#991B1B" stroke-width="1.3" stroke-linejoin="round"/>
        <rect x="9" y="7" width="5.5" height="5.5" fill="#E5E7EB" stroke="#4B5563" stroke-width="1.2"/>
        <rect x="21.5" y="7" width="5.5" height="5.5" fill="#E5E7EB" stroke="#4B5563" stroke-width="1.2"/>
      </svg>`
    }
  ];

  Scorer.EMOJI_MAP = {};
  Scorer.EMOJIS.forEach(function (e) {
    Scorer.EMOJI_MAP[e.id] = e;
  });

  Scorer.esc = function (str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  };

  Scorer.fmtDelta = function (d) {
    if (d > 0) return '<span class="delta-pos">+' + d + '</span>';
    if (d < 0) return '<span class="delta-neg">' + d + '</span>';
    return '<span class="delta-zero">0</span>';
  };
})(window);
