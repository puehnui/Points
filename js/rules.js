(function (global) {
  'use strict';
  const Scorer = global.Scorer;

  function getRuleSections(state, lang) {
    const r = Scorer.getActiveRules(state);
    const sr = Scorer.getSpecialSettings(state);
    const actualSteal = Math.min(r.magnetStealAmount, r.bankSoloBonus);
    const bankKept = Math.max(0, r.bankSoloBonus - actualSteal);
    const impMode = state.settings.impPayoutMode === 'net';
    const bankAfter = state.settings.prizeBankTiming !== 'beforeLosses';
    const fmt = function (n) { return Number(n).toLocaleString('en-US'); };
    const avgBonusLabel = r.avgBonusMultiplier === 1 ? '+A' : ('+' + r.avgBonusMultiplier + '×A');
    const nearPctHe = r.nearAvgPotPercent === 25 ? 'רבע (25%)' : (r.nearAvgPotPercent + '%');
    const nearPctEn = r.nearAvgPotPercent === 25 ? '25% (quarter)' : (r.nearAvgPotPercent + '%');

    if (lang === 'he') {
      const snitchDesc = r.snitchMode === 'all' ? 'בכל הסיבובים' : (r.snitchMode === 'morning' ? 'בסיבובי 10:00 בלבד' : 'כבוי כרגע');
      return [
        {
          id: 'core',
          title: '1. מהלך סיבוב, לוח שבועי (13 סיבובים) וחישוב בסיסי',
          open: true,
          bullets: [
            '<strong>לוח שבועי:</strong> סיבובים מתקיימים ב-<strong>10:00 וב-20:00</strong> בכל יום בשבוע' + (r.skipSaturdayMorning ? ' מלבד <strong>שבת ב-10:00</strong> (13 סיבובים בשבוע).' : ' (14 סיבובים בשבוע).'),
            'בכל סיבוב, כל שחקן פעיל בוחר בסתר: <strong>מספר שלם</strong> (0–' + r.maxNumber + '), <strong>ניחוש שארית</strong> (0 עד ' + (r.remainderDivisor - 1) + '), ו<strong>אימוג\'י אחד</strong> מתוך 8 (+ שדות רשות: פיקדון, הלשנה או שוחד).',
            '<strong>סכום (S):</strong> סכום המספרים של השחקנים הפעילים בלבד. <strong>שארית (R):</strong> <code>S % ' + r.remainderDivisor + '</code> ← ניחוש נכון מעניק <strong>+S</strong>.',
            '<strong>ממוצע (A):</strong> <code>ceil(S / N)</code> — תמיד <strong>מתעגל כלפי מעלה</strong>.',
            '<strong>מרחק מהממוצע:</strong> <code>|מספר - A|</code>. השחקן היחיד שהכי קרוב ל-A מקבל <strong>' + avgBonusLabel + '</strong>. בתיקו של 2+ הכי קרובים: אף אחד לא מקבל ' + avgBonusLabel + ' וכולם מפסידים <strong>-' + fmt(r.avgTiePenalty) + '</strong> לקופה.',
            '<strong>התנגשות כפולה (תקרת קנס):</strong> שחקן לא יכול לשלם גם קנס תיקו ממוצע וגם קנס תיקו אימפוסטר באותו סבב — <strong>מקסימום -' + fmt(r.doubleTiePenaltyCap) + ' סה"כ</strong> (תקף גם בסבב של 2 שחקנים).',
            '<strong>סדר חישוב:</strong> פירעון פיקדונות ← הפקדה/שוחד/עמלת הלשנה מראש ← קנסות + מגן שוחד ← ' + (r.allowNegativeScores ? 'מותר מינוס' : 'רצפת 0') + ' ← חלוקות (÷2 / ÷' + r.magnetCollisionDivisor + ') ← בונוסים ← אימפוסטר ← מזל טוב (000) ← קניית גביע אוטומטית.'
          ]
        },
        {
          id: 'imp',
          title: '2. אימפוסטר (Imp) רטרואקטיבי וגניבה מהקופה 🗡️',
          open: true,
          bullets: [
            '<strong>שחקן אחד בלבד (N = 1):</strong> ' + (r.noImpOnSinglePlayer ? 'אין אימפוסטר בסיבוב' : 'השחקן היחיד הופך לאימפוסטר') + (r.noBankPayoutOnSinglePlayer ? ' ו<strong>אין זכיות מהקופה</strong> (בול/קרוב לממוצע)!' : '.'),
            'האימפוסטר הוא השחקן הפעיל עם ה<strong>מרחק הגדול ביותר והיחיד</strong> מהממוצע A. בתיקו על המרחק הגדול ביותר → קנס <strong>-' + fmt(r.impTiePenalty) + '</strong> (בכפוף לתקרת -' + fmt(r.doubleTiePenaltyCap) + ' מול תיקו ממוצע) והאימפוסטר עובר הלאה.',
            '<strong>קנס קרבה לאימפוסטר:</strong> ' + (r.impProximityRange > 0 ? 'שחקן לא-אימפוסטר בטווח <strong>±' + r.impProximityRange + '</strong> מהמספר של האימפוסטר מפסיד <strong>-' + fmt(r.impProximityPenalty) + '</strong>.' : 'כבוי.'),
            '<strong>איפוס ותגמול פסיבי:</strong> האימפוסטר משתתף בכל חישובי הסיבוב (והשפעותיו על אחרים ועל הקופה נשארות), ואז מתאפס ומקבל את הממוצע המעוגל למעלה של הרווחים של השאר (' + (impMode ? 'רווח נקי חיובי' : 'בונוסים חיוביים') + (r.impExcludeBankFromAvg ? ', <strong>ללא זכיות מהקופה</strong>' : '') + ').',
            '<strong>מקור התגמול של האימפוסטר:</strong> ' + (r.impPayoutFromPot ? 'הכסף שהאימפוסטר מקבל <strong>נגנב ישירות מהקופה (Prize Bank)</strong>! (' + (r.impPayoutPotCapMode === 'cap' ? 'מוגבל למה שיש בקופה בפועל.' : 'מרוקן את הקופה והיתרה נוצרת.') + ')' : 'נוצר כבונוס רגיל.')
          ]
        },
        {
          id: 'emojis',
          title: '3. שמונת האימוג\'ים, הקופה, נעדרים ומזל טוב 🏦🥳',
          open: true,
          bullets: [
            '<strong>קבוצת הבנק (😶‍🌫️ 🎩 💀 🔥):</strong> יחיד +' + fmt(r.bankSoloBonus) + ' (+' + fmt(bankKept) + ' מול מגנט). התנגשות → חלוקה ב-2 (עיגול למעלה).',
            '<strong>אבן · נייר · מספריים (🪨 📃 ✂️):</strong> סמל אחד → +' + fmt(r.rpsSoloBonus) + '. שני סמלים → המפסידים מפסידים <strong>חצי מממוצע נקודות המנצחים</strong>, והמנצחים מרוויחים <strong>חצי מממוצע נקודות המפסידים</strong> (לא נכנס לקופה). שלושה סמלים → -' + fmt(r.rpsTrianglePenalty) + ' לקופה.',
            '<strong>מגנט (🧲):</strong> יחיד גונב ' + fmt(actualSteal) + ' מכל זוכה יחיד בבנק; בלי זוכי בנק → החטאה -' + fmt(r.magnetMissPenalty) + '. <strong>התנגשות מגנטים (2+):</strong> הגבוה מבין <strong>חלוקה ב-' + r.magnetCollisionDivisor + '</strong> ובין <strong>-' + fmt(r.magnetCollisionPenalty) + '</strong>!',
            '<strong>נרף לקופה:</strong> בול בממוצע (d=0) → <strong>100% קופה</strong>; קרוב לממוצע (d≤' + r.nearAvgRange + ') → <strong>' + nearPctHe + ' מהקופה</strong>. הבנק מקבל קנסות רגילים כרגיל (100%), אבל רק <strong>' + r.divisionBankSharePct + '% מההפסדים של חלוקות</strong> (חלוקה ב-2 וב-' + r.magnetCollisionDivisor + '). תזמון: ' + (bankAfter ? 'הפסדי הסיבוב נכנסים לפני החלוקה.' : 'חלוקה מהיתרה שלפני הסיבוב.'),
            '<strong>לא משתתפים / נעדרים (😶):</strong> מי שלא משתתף מפסיד <strong>' + r.absentPenaltyPct + '% מהניקוד</strong> (מעגלים למעלה את הניקוד אחרי החישוב) או <strong>' + fmt(r.absentPenaltyMin) + '</strong> — הגבוה מביניהם, עד מקסימום <strong>' + fmt(r.absentPenaltyMax) + '</strong>, ובנוסף <strong>מפסיד את הפיקדון הפעיל שלו לבנק</strong>.',
            '<strong>מזל טוב! (🥳):</strong> אם הניקוד שלך בסוף החישובים מסתיים ב-<strong>000</strong> (פרט ל-0) ו<strong>אין לך פיקדון פעיל בבנק</strong> — הבנק מעניק לך <strong>+' + fmt(r.birthdayBonusAmount) + '</strong> מתנת יומולדת!'
          ]
        },
        {
          id: 'shop_deposits',
          title: '4. חנות, גביעים, משחזר (Time Turn) והשקעות בבנק 🏪🏆💸',
          open: true,
          bullets: [
            '<strong>גביעים (🏆):</strong> ברגע ששחקן מגיע ל-<strong>' + fmt(r.trophyBaseCost) + '</strong> נקודות או יותר, הוא קונה אוטומטית מהחנות גביע. אחרי כל קניית גביע, מחיר הגביע הבא שלו עולה ב-<strong>+' + fmt(r.trophyCostIncrement) + '</strong> (20,000 ← 25,000 ← 30,000...).',
            '<strong>קביעת ספיישל שבת:</strong> השחקן עם הכי הרבה גביעים (שובר שוויון: יותר נקודות; בתיקו יחליטו ביחד) קובע איזה ספיישל יהיה בשישי בערב (שבת).',
            '<strong>משחזר — Time Turn (⏱️):</strong> עולה <strong>' + fmt(r.timeTurnCost) + '</strong> בחנות (נקנה לפני סבב, מקסימום 1 מוחזק). מופעל אחרי פרסום התוצאות (לפני הסבב הבא) ומחזיר <strong>רק את הניקוד האישי שלך</strong> למה שהיה לפני הסבב (לא יכול לבטל גביע).',
            '<strong>השקעות / פיקדון בבנק (💸):</strong> ניתן להפקיד עד <strong>' + r.depositMaxPercent + '%</strong> מהניקוד (מקסימום <strong>' + fmt(r.depositMaxAmount) + '</strong>), פיקדון פעיל אחד בלבד בכל רגע. בוחרים <strong>3 סבבים (×' + r.depositMult3 + ')</strong> או <strong>5 סבבים (×' + r.depositMult5 + ')</strong>. הכסף מופחת מראש בתחילת הסבב ונכנס לבנק (ולכן חלוקות לא פוגעות בו).',
            '<strong>פירעון ופשיטת רגל:</strong> בסבב הפירעון ההחזר משולם לפני שאר החישובים. אם אין בבנק מספיק כדי להחזיר <strong>לכל</strong> מי שצריך באותו סבב — <strong>אף אחד לא מקבל כלום והכסף נשאר בבנק</strong>!'
          ]
        },
        {
          id: 'snitch',
          title: '5. הלשנה (Snitching) 🕵️',
          open: false,
          bullets: [
            '<strong>מתי פעיל:</strong> ' + snitchDesc + '.',
            '<strong>עלות:</strong> תשלום רשות של <strong>' + fmt(r.snitchFee) + '</strong> לקופה (מי שלא רוצה להלשין משאיר ריק).',
            '<strong>איך זה עובד:</strong> בוחרים שחקן אחר ואימוג\'י שחושבים שהוא יבחר. אם השחקן פעיל ובחר בדיוק באימוג\'י הזה — גונבים ממנו <strong>' + fmt(r.snitchStealAmount) + '</strong> נקודות!',
            '<strong>תקרת גניבה:</strong> ' + (r.snitchCapToBalance ? 'אפשר לגנוב רק עד מה שיש לקורבן בפועל (אם 2 מלשינים צדקו על אותו קורבן עם ניקוד נמוך, היתרה מתחלקת ביניהם).' : 'גניבה קבועה של +' + fmt(r.snitchStealAmount) + ' / -' + fmt(r.snitchStealAmount) + '.')
          ]
        },
        {
          id: 'specials',
          title: '6. סיבובים מיוחדים (א׳–ה׳ ב-20:00 + שישי בערב לפי מוביל הגביעים) ✨',
          open: false,
          bullets: [
            '<strong>1️⃣ 🫈 אקסטרה-לארג\' (ראשון 20:00):</strong> טווח המספרים <strong>0–' + sr.extraLarge.maxNumber + '</strong> | קרבת אימפוסטר <strong>±' + sr.extraLarge.impProximityRange + '</strong> | מכפיל ממוצע <strong>×' + sr.extraLarge.avgBonusMultiplier + '</strong> | טווח קרוב לממוצע: <strong>' + sr.extraLarge.nearAvgRange + '</strong>.',
            '<strong>2️⃣ 🙃 ציידים (שני 20:00):</strong> כל מי שמתנגש עם האימפוסטר באימוג\'י לא מפסיד כלום מההתנגשות ומקבל פרס <strong>+' + fmt(sr.hunters.reward) + '</strong>! האימפוסטר נכנס לכלא ונקנס ב-<strong>-' + fmt(sr.hunters.impFine) + '</strong> לקופה' + (sr.hunters.jailCancelsImpPayout ? ' (ומפסיד את התגמול הפסיבי שלו).' : '.'),
            '<strong>3️⃣ ⛰️ אקסטרים (שלישי 20:00):</strong> הכי קרובים לממוצע מפסידים <strong>-' + fmt(sr.extreme.closestPenalty) + '</strong>, האימפוסטר מרוויח <strong>+' + fmt(sr.extreme.impBonus) + '</strong>, וכל שאר חוקי הממוצע מבוטלים מלבד קביעת האימפוסטר.',
            '<strong>4️⃣ 💰 שוחד (רביעי 20:00):</strong> יורד מראש לקופה, מגן עד <strong>' + sr.bribe.shieldMultiplier + '×</strong> מהפסדים (לא חל על התנגשויות באימוג\'ים — שם רק השוחד הגבוה ביותר באופן יחיד ניצל).',
            '<strong>5️⃣ 👶 אקסטרה-סמול (חמישי 20:00):</strong> טווח המספרים <strong>0–' + sr.extraSmall.maxNumber + '</strong> | קרבת אימפוסטר <strong>±' + sr.extraSmall.impProximityRange + '</strong> | מכפיל ממוצע <strong>×' + sr.extraSmall.avgBonusMultiplier + '</strong> | טווח קרוב לממוצע: <strong>' + sr.extraSmall.nearAvgRange + '</strong>.'
          ]
        },
        {
          id: 'edges',
          title: '7. מקרי קצה מלאים (Edge Cases) ⚠️',
          open: true,
          edgeCases: [
            {
              title: 'התנגשות כפולה (תיקו ממוצע + תיקו אימפוסטר)',
              body: 'בסבב של 2 שחקנים (או כל תיקו סימטרי שבו אותם שחקנים הם גם הכי קרובים וגם הכי רחוקים מהממוצע), השחקנים משלמים קנס מאוחד של מקסימום -' + fmt(r.doubleTiePenaltyCap) + ' בלבד (לא -2,000).'
            },
            {
              title: 'שחקן אחד בלבד (N = 1)',
              body: 'אין אימפוסטר ואין זכיות מהקופה (בול/קרוב לממוצע)! השחקן עדיין משחק על שארית (+S), ממוצע (' + avgBonusLabel + ') ואימוג\'י יחיד.'
            },
            {
              title: 'פיקדון + היעדרות / אימפוסטר / פשיטת רגל',
              body: 'נעדר מפסיד את הפיקדון הפעיל שלו לבנק (גם אם היה אמור להיפרע באותו סבב!). אימפוסטר שהפקיד באותו סבב לא מקבל החזר על ההפקדה באיפוס (כי הכסף כבר בפיקדון בבנק), אך שומר על החזר פיקדון שנפרע בתחילת הסבב. אם הקופה קטנה מסך כל הפירעונות בסבב — אף אחד לא מקבל והכסף נשאר בבנק.'
            },
            {
              title: 'מזל טוב (000) מול פיקדון, קופה ריקה, גביע והיעדרות',
              body: 'מענק +' + fmt(r.birthdayBonusAmount) + ' ניתן בסוף החישובים לשחקן פעיל בלבד שניקודו מסתיים ב-000 (לא 0) ואין לו פיקדון פעיל. המענק יורד מהבנק (אם הקופה קטנה מהנדרש, מתחלק מה שיש בקופה). אם הניקוד קפץ ל-20,000+ בזכות המענק — נקנה גביע אוטומטית מיד אחר כך!'
            },
            {
              title: 'התנגשות מגנטים ונרף הבנק בחלוקות',
              body: 'מעל 3,000 נקודות חלוקה ב-' + r.magnetCollisionDivisor + ' כואבת יותר מ-' + fmt(r.magnetCollisionPenalty) + '- ולכן היא חלה (והבנק מקבל רק ' + r.divisionBankSharePct + '% מההפסד כי זו חלוקה). ב-3,000 ומטה חל קנס קבוע של -' + fmt(r.magnetCollisionPenalty) + ' (ו-100% ממנו נכנס לבנק).'
            },
            {
              title: 'משחזר (Time Turn) מול גביעים ואחרים',
              body: 'המשחזר מחזיר רק את הניקוד האישי של המפעיל למה שהיה לפני הסבב האחרון — לא משנה ניקוד של אחרים, לא משנה את הקופה, ולא יכול לבטל גביע שנקנה בסבב.'
            }
          ]
        }
      ];
    }

    const snitchDescEn = r.snitchMode === 'all' ? 'All rounds' : (r.snitchMode === 'morning' ? '10:00 rounds only' : 'Disabled');
    return [
      {
        id: 'core',
        title: '1. Core Round Flow & Weekly Schedule (13 Rounds/Week)',
        open: true,
        bullets: [
          '<strong>Weekly Schedule:</strong> Rounds run at <strong>10:00 and 20:00</strong> every day' + (r.skipSaturdayMorning ? ' except <strong>Saturday at 10:00</strong> (13 rounds/week).' : ' (14 rounds/week).'),
          'Each round, every active player picks an <strong>integer</strong> (0–' + r.maxNumber + '), a <strong>Remainder Guess</strong> (0 to ' + (r.remainderDivisor - 1) + '), and <strong>1 of 8 Emojis</strong> (+ optional Deposit, Snitch, or Bribe).',
          '<strong>Sum (S):</strong> Sum of active players\' numbers. <strong>Remainder (R):</strong> <code>S % ' + r.remainderDivisor + '</code> → correct guess earns <strong>+S</strong>.',
          '<strong>Average (A):</strong> <code>ceil(S / N)</code> (always rounded UP). Distance = <code>|num - A|</code>.',
          '<strong>Closest to Average:</strong> Uniquely closest earns <strong>' + avgBonusLabel + '</strong>. On a 2+ tie: nobody earns ' + avgBonusLabel + ' and all tied closest lose <strong>-' + fmt(r.avgTiePenalty) + '</strong> (to Prize Bank).',
          '<strong>Double-Tie Penalty Cap:</strong> A player cannot pay BOTH the Avg Tie penalty and the Imp Tie penalty in the same round — <strong>max -' + fmt(r.doubleTiePenaltyCap) + ' total</strong> (including 2-player rounds).',
          '<strong>Order of Operations:</strong> Maturing Deposits → Upfront Deposit/Bribe/Snitch Fee → Penalties & Bribe Shield → ' + (r.allowNegativeScores ? 'Negative allowed' : '0 floor') + ' → Divisions (÷2 / ÷' + r.magnetCollisionDivisor + ') → Bonuses → Imp Reset → Birthday (000) → Auto Trophy.'
        ]
      },
      {
        id: 'imp',
        title: '2. Retroactive Impostor (Imp) & Pot Payout 🗡️',
        open: true,
        bullets: [
          '<strong>Single Player (N = 1):</strong> ' + (r.noImpOnSinglePlayer ? 'No Impostor is assigned' : 'Sole player becomes Imp') + (r.noBankPayoutOnSinglePlayer ? ', and <strong>NO Prize Bank payouts</strong> (Exact/Near Avg) can be won!' : '.'),
          '<strong>Selection:</strong> Active player with the <strong>uniquely largest distance</strong> from A. Ties at farthest distance lose <strong>-' + fmt(r.impTiePenalty) + '</strong> (capped at -' + fmt(r.doubleTiePenaltyCap) + ' combined with Avg Tie) and pass Imp down.',
          '<strong>Imp Proximity:</strong> ' + (r.impProximityRange > 0 ? 'Non-Imp active players within <strong>±' + r.impProximityRange + '</strong> of Imp\'s number lose <strong>-' + fmt(r.impProximityPenalty) + '</strong>.' : 'Disabled.'),
          '<strong>Reset & Passive Payout:</strong> Imp participates normally (effects on others & pot persist), then resets and earns the rounded-up average of other active players\' gains (' + (impMode ? 'net positive gains' : 'positive bonuses') + (r.impExcludeBankFromAvg ? ', <strong>excluding Prize Bank payouts</strong>' : '') + ').',
          '<strong>Paid from the Pot:</strong> ' + (r.impPayoutFromPot ? 'Imp\'s passive payout is <strong>stolen directly from the Prize Bank</strong> (' + (r.impPayoutPotCapMode === 'cap' ? 'capped to available pot.' : 'drains pot first, remainder minted.') + ')' : 'Minted directly.')
        ]
      },
      {
        id: 'emojis',
        title: '3. Emojis, Prize Bank Nerfs, Absences & Birthday Bonus 🏦🥳',
        open: true,
        bullets: [
          '<strong>Bank of 4 (😶‍🌫️ 🎩 💀 🔥):</strong> Solo +' + fmt(r.bankSoloBonus) + ' (+' + fmt(bankKept) + ' if Magnet steals). Collision divides score by 2 (<code>ceil(postPenalty/2)</code>).',
          '<strong>RPS (🪨 📃 ✂️):</strong> 1 symbol → +' + fmt(r.rpsSoloBonus) + '. 2 symbols → winners gain <strong>half the average of losers\' working scores</strong>; losers lose <strong>half the average of winners\' working scores</strong> (not to Bank). 3 symbols → -' + fmt(r.rpsTrianglePenalty) + ' to Bank.',
          '<strong>Magnet (🧲):</strong> Solo steals ' + fmt(actualSteal) + ' per solo Bank winner; 0 targets → Miss -' + fmt(r.magnetMissPenalty) + '. <strong>2+ Magnets Collision:</strong> higher loss between <strong>dividing by ' + r.magnetCollisionDivisor + '</strong> and <strong>-' + fmt(r.magnetCollisionPenalty) + '</strong>!',
          '<strong>Prize Bank Nerfs:</strong> Exact Avg (d=0) takes <strong>100%</strong>; Near Avg (d≤' + r.nearAvgRange + ') takes <strong>' + nearPctEn + '</strong>. Bank receives 100% of flat penalties, but only <strong>' + r.divisionBankSharePct + '% of division losses</strong> (÷2 and ÷' + r.magnetCollisionDivisor + '). Timing: ' + (bankAfter ? 'Round losses enter Bank before payouts.' : 'Pre-round Bank pays first.'),
          '<strong>Absent (😶):</strong> Loses <strong>' + r.absentPenaltyPct + '% of score</strong> (remaining score rounded UP) or <strong>' + fmt(r.absentPenaltyMin) + '</strong> — whichever is higher, capped at <strong>' + fmt(r.absentPenaltyMax) + '</strong> — AND <strong>forfeits any active Bank deposit</strong>.',
          '<strong>Birthday Bonus (🥳):</strong> If your score at the end of calculations ends in <strong>000</strong> (excluding 0) and you have <strong>no active deposit</strong>, the Bank grants you <strong>+' + fmt(r.birthdayBonusAmount) + '</strong>!'
        ]
      },
      {
        id: 'shop_deposits',
        title: '4. Shop, Trophies, Time Turn & Bank Deposits 🏪🏆💸',
        open: true,
        bullets: [
          '<strong>Trophies (🏆):</strong> Automatically purchased whenever a player reaches <strong>' + fmt(r.trophyBaseCost) + '</strong>+ points. Each Trophy increases that player\'s next Trophy cost by <strong>+' + fmt(r.trophyCostIncrement) + '</strong> (20,000 → 25,000 → 30,000...).',
          '<strong>Friday Night Special Picker:</strong> The player with the most Trophies (tie-breaker: highest score; if still tied, decide together) chooses the Friday 20:00 (Shabbat) special round.',
          '<strong>Time Turn — משחזר (⏱️):</strong> Costs <strong>' + fmt(r.timeTurnCost) + '</strong> in the Shop (buy before a round, max 1 held). Activate after results are posted (before next round) to revert <strong>ONLY your own score</strong> to what it was before the round (cannot undo a Trophy).',
          '<strong>Bank Deposits (💸):</strong> Deposit up to <strong>' + r.depositMaxPercent + '%</strong> of your score (max <strong>' + fmt(r.depositMaxAmount) + '</strong>), max 1 active deposit at a time. Choose <strong>3 rounds (×' + r.depositMult3 + ')</strong> or <strong>5 rounds (×' + r.depositMult5 + ')</strong>. Deducted upfront into the Bank (protected from score divisions).',
          '<strong>Maturity & Bankruptcy:</strong> Paid back before calculations on the maturation round. If the Bank cannot cover ALL maturing deposits that round, <strong>nobody gets paid and the money stays in the Bank</strong>!'
        ]
      },
      {
        id: 'snitch',
        title: '5. Snitching (הלשנה) 🕵️',
        open: false,
        bullets: [
          '<strong>Active When:</strong> ' + snitchDescEn + '.',
          '<strong>Optional Fee:</strong> Leave blank to skip, or pay <strong>' + fmt(r.snitchFee) + '</strong> upfront to the pot to name another player + emoji.',
          '<strong>Reward:</strong> If that player is active and picked that exact emoji, steal <strong>' + fmt(r.snitchStealAmount) + '</strong> from them!'
        ]
      },
      {
        id: 'specials',
        title: '6. Weekly Special Rounds (Sun–Thu 20:00 + Fri 20:00 Trophy Leader Pick) ✨',
        open: false,
        bullets: [
          '<strong>1️⃣ 🫈 Extra-Large (Sun 20:00):</strong> Range <strong>0–' + sr.extraLarge.maxNumber + '</strong> | Imp Proximity <strong>±' + sr.extraLarge.impProximityRange + '</strong> | Avg Multiplier <strong>×' + sr.extraLarge.avgBonusMultiplier + '</strong> | Near-Avg Dist <strong>' + sr.extraLarge.nearAvgRange + '</strong>.',
          '<strong>2️⃣ 🙃 Hunters (Mon 20:00):</strong> Colliding with the Imp loses nothing and wins <strong>+' + fmt(sr.hunters.reward) + '</strong>! Imp goes to jail (-' + fmt(sr.hunters.impFine) + ' to Bank).',
          '<strong>3️⃣ ⛰️ Extreme (Tue 20:00):</strong> Closest to Average lose <strong>-' + fmt(sr.extreme.closestPenalty) + '</strong>, Imp earns <strong>+' + fmt(sr.extreme.impBonus) + '</strong>, other average rules canceled.',
          '<strong>4️⃣ 💰 Bribe (Wed 20:00):</strong> Upfront bribe to pot protects up to <strong>' + sr.bribe.shieldMultiplier + '×</strong> losses (emoji collisions: strictly highest briber survives, others lose).',
          '<strong>5️⃣ 👶 Extra-Small (Thu 20:00):</strong> Range <strong>0–' + sr.extraSmall.maxNumber + '</strong> | Imp Proximity <strong>±' + sr.extraSmall.impProximityRange + '</strong> | Avg Multiplier <strong>×' + sr.extraSmall.avgBonusMultiplier + '</strong> | Near-Avg Dist <strong>' + sr.extraSmall.nearAvgRange + '</strong>.'
        ]
      },
      {
        id: 'edges',
        title: '7. Complete Edge Cases Reference ⚠️',
        open: true,
        edgeCases: [
          {
            title: 'Double-Tie Penalty Cap (Avg Tie + Imp Tie)',
            body: 'In 2-player rounds or symmetric ties where the same players tie for both closest and farthest from A, their combined tie penalty is capped at -' + fmt(r.doubleTiePenaltyCap) + ' (never -2,000).'
          },
          {
            title: 'Only 1 Active Player (N = 1)',
            body: 'No Impostor is assigned AND no Prize Bank payouts (Exact/Near Avg) are paid! The sole player still scores Remainder (+S), Closest (' + avgBonusLabel + '), and solo Emoji.'
          },
          {
            title: 'Deposits: Absence, Impostor & Bankruptcy',
            body: 'Absent players forfeit their active deposit to the Bank (even on its maturation round!). If the Imp placed a new deposit this round, it stays locked in the Bank (not refunded on reset); if their deposit matured at round start, they keep the matured payout. If the Bank cannot cover all maturing deposits in a round, nobody is paid and the pot stays in the Bank.'
          },
          {
            title: 'Birthday Bonus (000) vs Deposits, Low Pot, Trophies & Absence',
            body: 'Runs at the end of calculations for active players only whose score ends in 000 (> 0) with no active deposit. Paid from the Bank (if pot is insufficient, split evenly across eligible players). Runs before Trophy auto-purchase, so hitting 19,000 → 20,001 or 20,000 → 21,001 grants the bonus and then buys the Trophy.'
          },
          {
            title: 'Magnet Collision (÷' + r.magnetCollisionDivisor + ' vs -' + fmt(r.magnetCollisionPenalty) + ') & Division Bank Share',
            body: 'Above 3,000 points, dividing by ' + r.magnetCollisionDivisor + ' loses more than ' + fmt(r.magnetCollisionPenalty) + ', so division applies and the Bank receives only ' + r.divisionBankSharePct + '% of that division loss. At 3,000 or below, flat -' + fmt(r.magnetCollisionPenalty) + ' applies and 100% goes to the Bank.'
          },
          {
            title: 'Time Turn (משחזר) Restrictions',
            body: 'Reverts ONLY the activating player\'s score to what it was before the most recently saved round. Does not alter other players\' scores or the Prize Bank, and cannot be used to undo a round in which you bought a Trophy.'
          }
        ]
      }
    ];
  }

  Scorer.renderRules = function (state, lang, searchQuery) {
    const container = document.getElementById('rulesContent');
    if (!container) return;

    const q = String(searchQuery || '').trim().toLowerCase();
    const sections = getRuleSections(state, lang);
    container.className = 'stack' + (lang === 'he' ? ' rules-rtl' : '');

    let html = '';
    let matchCount = 0;

    sections.forEach(function (sec) {
      let bullets = sec.bullets || [];
      let edgeCases = sec.edgeCases || [];

      if (q) {
        const titleMatches = sec.title.toLowerCase().includes(q);
        if (!titleMatches) {
          bullets = bullets.filter(function (b) { return b.toLowerCase().includes(q); });
          edgeCases = edgeCases.filter(function (ec) {
            return ec.title.toLowerCase().includes(q) || ec.body.toLowerCase().includes(q);
          });
        }
        if (bullets.length === 0 && edgeCases.length === 0) return;
      }

      matchCount++;
      const openAttr = (q || sec.open) ? ' open' : '';

      html += '<details class="rule-section"' + openAttr + '>';
      html += '<summary><span>' + Scorer.esc(sec.title) + '</span></summary>';

      if (bullets.length > 0) {
        html += '<ul class="rule-list">';
        bullets.forEach(function (b) { html += '<li>' + b + '</li>'; });
        html += '</ul>';
      }

      if (edgeCases.length > 0) {
        edgeCases.forEach(function (ec) {
          html += '<div class="edge-case-card">';
          html += '<div class="edge-case-title">' + Scorer.esc(ec.title) + '</div>';
          html += '<div>' + Scorer.esc(ec.body) + '</div>';
          html += '</div>';
        });
      }

      html += '</details>';
    });

    if (matchCount === 0) {
      html = '<div class="muted">' + (lang === 'he' ? 'לא נמצאו חוקים תואמים לחיפוש.' : 'No rules or edge cases match your search.') + '</div>';
    }

    container.innerHTML = html;
  };

  Scorer.buildRulesWhatsAppText = function (state, lang) {
    const sections = getRuleSections(state, lang);
    const stripTags = function (s) {
      return String(s).replace(/<strong>(.*?)<\/strong>/g, '*$1*').replace(/<[^>]+>/g, '');
    };
    const lines = [];
    lines.push(lang === 'he' ? '*📜 חוקי המשחק ומקרי קצה*' : '*📜 Full Game Rules & Edge Cases*');
    lines.push('');
    sections.forEach(function (sec) {
      lines.push('*' + sec.title + '*');
      (sec.bullets || []).forEach(function (b) { lines.push('• ' + stripTags(b)); });
      (sec.edgeCases || []).forEach(function (ec) { lines.push('⚠️ *' + ec.title + ':* ' + ec.body); });
      lines.push('');
    });
    return lines.join('\n').trim();
  };
})(window);
