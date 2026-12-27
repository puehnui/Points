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

    if (lang === 'he') {
      const snitchDesc = r.snitchMode === 'all' ? 'בכל הסיבובים' : (r.snitchMode === 'morning' ? 'בסיבובי 10:00 בלבד' : 'כבוי כרגע');
      return [
        {
          id: 'core',
          title: '1. מהלך סיבוב, לוח שבועי (13 סיבובים) וחישוב בסיסי',
          open: true,
          bullets: [
            '<strong>לוח שבועי:</strong> סיבובים מתקיימים ב-<strong>10:00 וב-20:00</strong> בכל יום בשבוע' + (r.skipSaturdayMorning ? ' מלבד <strong>שבת ב-10:00</strong> (13 סיבובים בשבוע).' : ' (14 סיבובים בשבוע).'),
            'בכל סיבוב, כל שחקן פעיל בוחר בסתר: <strong>מספר שלם</strong> (0–' + r.maxNumber + '), <strong>ניחוש שארית</strong> (0 עד ' + (r.remainderDivisor - 1) + '), ו<strong>אימוג\'י אחד</strong> מתוך 8 (+ שדה רביעי בהלשנה או שוחד).',
            '<strong>סכום (S):</strong> סכום המספרים של השחקנים הפעילים בלבד.',
            '<strong>שארית (R):</strong> <code>S % ' + r.remainderDivisor + '</code>. כל מי שניחש נכון מקבל <strong>+S</strong> נקודות.',
            '<strong>ממוצע (A):</strong> <code>ceil(S / N)</code> — תמיד <strong>מתעגל כלפי מעלה</strong>.',
            '<strong>מרחק מהממוצע:</strong> <code>|מספר - A|</code>. השחקן היחיד שהכי קרוב ל-A מקבל <strong>' + avgBonusLabel + '</strong>. בתיקו של 2+ הכי קרובים: אף אחד לא מקבל ' + avgBonusLabel + ' וכולם מפסידים <strong>-' + fmt(r.avgTiePenalty) + '</strong> לקופה.',
            '<strong>סדר חישוב:</strong> קנסות → ' + (r.allowNegativeScores ? 'מותר מינוס' : 'רצפת 0') + ' → חלוקה ב-2 (עיגול למעלה) → בונוסים בסוף.'
          ]
        },
        {
          id: 'imp',
          title: '2. אימפוסטר (Imp) רטרואקטיבי וגניבה מהקופה 🗡️',
          open: true,
          bullets: [
            '<strong>שחקן אחד בלבד (N = 1):</strong> ' + (r.noImpOnSinglePlayer ? 'אין אימפוסטר בסיבוב — השחקן משחק כרגיל!' : 'השחקן היחיד הופך לאימפוסטר.'),
            'האימפוסטר הוא השחקן הפעיל עם ה<strong>מרחק הגדול ביותר והיחיד</strong> מהממוצע A. בתיקו על המרחק הגדול ביותר → קנס <strong>-' + fmt(r.impTiePenalty) + '</strong> והאימפוסטר עובר הלאה.',
            '<strong>קנס קרבה לאימפוסטר:</strong> ' + (r.impProximityRange > 0 ? 'שחקן לא-אימפוסטר בטווח <strong>±' + r.impProximityRange + '</strong> מהמספר של האימפוסטר מפסיד <strong>-' + fmt(r.impProximityPenalty) + '</strong>.' : 'כבוי.'),
            '<strong>איפוס ותגמול פסיבי:</strong> האימפוסטר משתתף בכל חישובי הסיבוב (והשפעותיו על אחרים ועל הקופה נשארות), ואז מתאפס ומקבל את הממוצע המעוגל למעלה של הרווחים של השאר (' + (impMode ? 'רווח נקי חיובי' : 'בונוסים חיוביים') + (r.impExcludeBankFromAvg ? ', <strong>ללא זכיות מהקופה</strong>' : '') + ').',
            '<strong>מקור התגמול של האימפוסטר:</strong> ' + (r.impPayoutFromPot ? 'הכסף שהאימפוסטר מקבל <strong>נגנב ישירות מהקופה (Prize Bank)</strong>! (' + (r.impPayoutPotCapMode === 'cap' ? 'מוגבל למה שיש בקופה בפועל — אם הקופה קטנה מהממוצע, האימפוסטר לוקח רק את מה שבקופה.' : 'מרוקן את הקופה והיתרה נוצרת.') + ')' : 'נוצר כבונוס רגיל (לא מהקופה).')
          ]
        },
        {
          id: 'snitch',
          title: '3. הלשנה (Snitching) 🕵️',
          open: true,
          bullets: [
            '<strong>מתי פעיל:</strong> ' + snitchDesc + '.',
            '<strong>עלות:</strong> תשלום רשות של <strong>' + fmt(r.snitchFee) + '</strong> לקופה (מי שלא רוצה להלשין משאיר ריק).',
            '<strong>איך זה עובד:</strong> בוחרים שחקן אחר ואימוג\'י שחושבים שהוא יבחר. אם השחקן פעיל ובחר בדיוק באימוג\'י הזה — גונבים ממנו <strong>' + fmt(r.snitchStealAmount) + '</strong> נקודות!',
            '<strong>תקרת גניבה:</strong> ' + (r.snitchCapToBalance ? 'אפשר לגנוב רק עד מה שיש לקורבן בפועל (אם 2 מלשינים צדקו על אותו קורבן עם ניקוד נמוך, היתרה מתחלקת ביניהם).' : 'גניבה קבועה של +' + fmt(r.snitchStealAmount) + ' / -' + fmt(r.snitchStealAmount) + ' (רצפת 0).')
          ]
        },
        {
          id: 'specials',
          title: '4. סיבובים מיוחדים (א׳–ה׳ ב-20:00) ✨',
          open: true,
          bullets: [
            '<strong>1️⃣ 🫈 אקסטרה-לארג\' (ראשון 20:00):</strong> טווח המספרים <strong>0–' + sr.extraLarge.maxNumber + '</strong> | טווח התנקשות אימפוסטר <strong>±' + sr.extraLarge.impProximityRange + '</strong> | מכפיל ממוצע <strong>×' + sr.extraLarge.avgBonusMultiplier + '</strong> | טווח קרוב לממוצע (50% קופה): <strong>' + sr.extraLarge.nearAvgRange + '</strong>.',
            '<strong>2️⃣ 🙃 ציידים (שני 20:00):</strong> כל מי שמתנגש עם האימפוסטר באימוג\'י לא מפסיד כלום מההתנגשות ומקבל פרס <strong>+' + fmt(sr.hunters.reward) + '</strong>! האימפוסטר נכנס לכלא ונקנס ב-<strong>-' + fmt(sr.hunters.impFine) + '</strong> לקופה' + (sr.hunters.jailCancelsImpPayout ? ' (ומפסיד את התגמול הפסיבי שלו).' : '.'),
            '<strong>3️⃣ ⛰️ אקסטרים (שלישי 20:00):</strong> הכי קרובים לממוצע מפסידים <strong>-' + fmt(sr.extreme.closestPenalty) + '</strong>, האימפוסטר מרוויח <strong>+' + fmt(sr.extreme.impBonus) + '</strong>, וכל שאר חוקי הממוצע (בונוס ממוצע, קופה על בול/קרוב' + (sr.extreme.cancelImpTiePenalty ? ', קנס תיקו אימפוסטר' : '') + ') מבוטלים לחלוטין מלבד קביעת האימפוסטר.',
            '<strong>4️⃣ 💰 שוחד (רביעי 20:00):</strong> שדה רביעי לשוחד שיורד מיד בתחילת הסיבוב מהניקוד האישי לקופה לפני החישובים. מגן מהפסדים עד <strong>' + sr.bribe.shieldMultiplier + '×</strong> מגובה השוחד (למשל שוחד 500 מגן עד ' + fmt(500 * sr.bribe.shieldMultiplier) + '). <strong>לא חל על התנגשויות באימוג\'ים</strong> (קבוצת הבנק ומגנט): שם רק מי ששילם שוחד גבוה יותר ניצל (ללא חציה/קנס), והאחרים מפסידים ללא קשר לשוחד שלהם.',
            '<strong>5️⃣ 👶 אקסטרה-סמול (חמישי 20:00):</strong> טווח המספרים <strong>0–' + sr.extraSmall.maxNumber + '</strong> | טווח התנקשות אימפוסטר <strong>±' + sr.extraSmall.impProximityRange + '</strong> | מכפיל ממוצע <strong>×' + sr.extraSmall.avgBonusMultiplier + '</strong> | טווח קרוב לממוצע: <strong>' + sr.extraSmall.nearAvgRange + '</strong>.'
          ]
        },
        {
          id: 'emojis',
          title: '5. שמונת האימוג\'ים והקופה 🏦',
          open: false,
          bullets: [
            '<strong>קבוצת הבנק (😶‍🌫️ 🎩 💀 🔥):</strong> יחיד +' + fmt(r.bankSoloBonus) + ' (+' + fmt(bankKept) + ' מול מגנט). התנגשות → חציה ב-2 (עיגול למעלה) לקופה.',
            '<strong>אבן · נייר · מספריים (🪨 📃 ✂️):</strong> סמל אחד → +' + fmt(r.rpsSoloBonus) + '. שני סמלים → המנצח לוקח את סכום הניקוד של המפסידים והמפסידים מאבדים את סכום המנצחים (לא נכנס לקופה). שלושה סמלים → -' + fmt(r.rpsTrianglePenalty) + ' לקופה.',
            '<strong>מגנט (🧲):</strong> יחיד גונב ' + fmt(actualSteal) + ' מכל זוכה יחיד בבנק; בלי זוכי בנק → החטאה -' + fmt(r.magnetMissPenalty) + '. 2+ מגנטים → התנגשות -' + fmt(r.magnetCollisionPenalty) + '.',
            '<strong>קופה (Prize Bank):</strong> פגיעה בול (d=0) → 100% קופה; קרוב (d≤' + r.nearAvgRange + ') → 50% קופה. תזמון: ' + (bankAfter ? 'הפסדי הסיבוב נכנסים לפני החלוקה.' : 'חלוקה מהיתרה שלפני הסיבוב.'),
            '<strong>נעדר (🪦):</strong> -' + fmt(r.absentPenalty) + ' לקופה.'
          ]
        },
        {
          id: 'edges',
          title: '6. מקרי קצה מלאים (Edge Cases) ⚠️',
          open: true,
          edgeCases: [
            {
              title: 'שחקן אחד בלבד (N = 1)',
              body: 'אין אימפוסטר! השחקן משחק כרגיל, יכול לזכות בשארית (+S), בממוצע (' + avgBonusLabel + '), בקופה על פגיעה בול, ובאימוג\'י יחיד (+' + fmt(r.bankSoloBonus) + ').'
            },
            {
              title: 'אין מספיק כסף בקופה עבור התגמול של האימפוסטר',
              body: 'האימפוסטר לוקח מהקופה רק אחרי חלוקת בול/קרוב לממוצע. אם הקופה קטנה מהממוצע שמגיע לאימפוסטר (או ריקה), ' + (r.impPayoutPotCapMode === 'cap' ? 'האימפוסטר מקבל רק את מה שנשאר בקופה (והקופה מתאפסת ל-0).' : 'הקופה מתרוקנת ל-0 והיתרה מושלמת.')
            },
            {
              title: 'שוחד: תיקו בגובה השוחד בהתנגשות אימוג\'ים (או 3 מתנגשים)',
              body: 'רק מי ששילם שוחד גבוה יותר באופן יחיד ניצל מהתנגשות (ללא בונוס +500 — פשוט לא מפסיד). אם שני שחקנים שילמו אותו שוחד בדיוק (למשל 500 מול 500 או 0 מול 0) — שניהם מפסידים!'
            },
            {
              title: 'שוחד: האימפוסטר שילם שוחד',
              body: 'השוחד יורד מראש לקופה לפני הסיבוב. ' + (sr.bribe.nonRefundableForImp ? 'כדי למנוע ניצול של שכפול כסף בקופה, השוחד ששולם מראש אינו מוחזר לאימפוסטר באיפוס!' : 'האימפוסטר מתאפס לניקוד שלפני השוחד.')
            },
            {
              title: 'שוחד: אבן-נייר-מספריים (RPS) משתמש בניקוד שאחרי השוחד',
              body: 'מאחר שהשוחד יורד מיד בתחילת הסיבוב לפני כל החישובים, הרווח וההפסד ב-RPS מחושבים לפי הניקוד שאחרי הורדת השוחד (והשוחד מגן גם מהפסדי RPS ומהלשנה!).'
            },
            {
              title: 'ציידים (🙃): תפיסת האימפוסטר בבנק, מגנט או RPS',
              body: 'אם שחקן אחד או יותר בוחרים באותו אימוג\'י כמו האימפוסטר, כולם מקבלים +' + fmt(sr.hunters.reward) + ' ולא מפסידים כלום מההתנגשות. האימפוסטר נכנס לכלא ומשלם -' + fmt(sr.hunters.impFine) + ' לקופה (במקום הפסדי טרום-איפוס).'
            },
            {
              title: 'אקסטרים (⛰️): תיקו על הכי קרוב לממוצע (אין קנס כפול!)',
              body: 'באקסטרים, גם שחקן יחיד הכי קרוב וגם 2+ שחקנים בתיקו הכי קרוב מפסידים בדיוק -' + fmt(sr.extreme.closestPenalty) + ' (לא קנס כפול), ובול/קרוב לממוצע לא מזכים בקופה.'
            },
            {
              title: 'הלשנה + שוחד באותו סיבוב / הלשנה על שחקן עם 0 נקודות / הלשנה על האימפוסטר',
              body: 'עמלת הלשנה (' + fmt(r.snitchFee) + ') נגבית מראש לקופה ואינה מוחזרת על ידי שוחד. מותר להלשין על האימפוסטר (והמלשין מרוויח כרגיל). אי אפשר להלשין על עצמך, והלשנה על נעדר נחשבת החטאה.'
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
          'Each round, every active player picks an <strong>integer</strong> (0–' + r.maxNumber + '), a <strong>Remainder Guess</strong> (0 to ' + (r.remainderDivisor - 1) + '), and <strong>1 of 8 Emojis</strong> (+ optional Snitch or Bribe field when active).',
          '<strong>Sum (S):</strong> Sum of all active players\' numbers. <strong>Remainder (R):</strong> <code>S % ' + r.remainderDivisor + '</code> → correct guess earns <strong>+S</strong>.',
          '<strong>Average (A):</strong> <code>ceil(S / N)</code> (always rounded UP). Distance = <code>|num - A|</code>.',
          '<strong>Closest to Average:</strong> Uniquely closest earns <strong>' + avgBonusLabel + '</strong>. On a 2+ tie: nobody earns ' + avgBonusLabel + ' and all tied closest lose <strong>-' + fmt(r.avgTiePenalty) + '</strong> (to Prize Bank).',
          '<strong>Order of Operations:</strong> Upfront fees/bribes → Penalties & Bribe Shield → ' + (r.allowNegativeScores ? 'Negative allowed' : '0 floor') + ' → Halving (<code>ceil(score/2)</code>) → Bonuses last.'
        ]
      },
      {
        id: 'imp',
        title: '2. Retroactive Impostor (Imp) & Pot Payout 🗡️',
        open: true,
        bullets: [
          '<strong>Single Player (N = 1):</strong> ' + (r.noImpOnSinglePlayer ? 'There is NO Impostor — the sole player scores normally!' : 'Sole player becomes Imp.'),
          '<strong>Selection:</strong> Active player with the <strong>uniquely largest distance</strong> from A. Ties at farthest distance lose <strong>-' + fmt(r.impTiePenalty) + '</strong> and pass Imp down.',
          '<strong>Imp Proximity:</strong> ' + (r.impProximityRange > 0 ? 'Non-Imp active players within <strong>±' + r.impProximityRange + '</strong> of Imp\'s number lose <strong>-' + fmt(r.impProximityPenalty) + '</strong>.' : 'Disabled.'),
          '<strong>Reset & Passive Payout:</strong> Imp participates normally (all effects on others & pot persist), then resets and earns the rounded-up average of other active players\' gains (' + (impMode ? 'net positive gains' : 'positive bonuses') + (r.impExcludeBankFromAvg ? ', <strong>excluding Prize Bank payouts</strong>' : '') + ').',
          '<strong>Paid from the Pot:</strong> ' + (r.impPayoutFromPot ? 'Imp\'s passive payout is <strong>stolen directly from the Prize Bank</strong>! (' + (r.impPayoutPotCapMode === 'cap' ? 'Capped to available pot — if pot is lower, Imp only steals what is in the pot.' : 'Drains pot first, remainder minted.') + ')' : 'Minted directly (not taken from pot).')
        ]
      },
      {
        id: 'snitch',
        title: '3. Snitching (4th Field) 🕵️',
        open: true,
        bullets: [
          '<strong>Active When:</strong> ' + snitchDescEn + ' (configurable in Settings).',
          '<strong>Optional Fee:</strong> Leave blank to skip, or pay <strong>' + fmt(r.snitchFee) + '</strong> upfront to the pot to name another player + emoji.',
          '<strong>Reward:</strong> If that player is active and picked that exact emoji, steal <strong>' + fmt(r.snitchStealAmount) + '</strong> from them!',
          '<strong>Balance Cap:</strong> ' + (r.snitchCapToBalance ? 'Capped to the target\'s available post-fee balance (split evenly if multiple players snitch on the same low-score target).' : 'Flat +' + fmt(r.snitchStealAmount) + ' / -' + fmt(r.snitchStealAmount) + ' (subject to 0 floor).')
        ]
      },
      {
        id: 'specials',
        title: '4. Weekly Special Rounds (Sun–Thu at 20:00) ✨',
        open: true,
        bullets: [
          '<strong>1️⃣ 🫈 Extra-Large (Sun 20:00):</strong> Range <strong>0–' + sr.extraLarge.maxNumber + '</strong> | Imp Proximity <strong>±' + sr.extraLarge.impProximityRange + '</strong> | Avg Multiplier <strong>×' + sr.extraLarge.avgBonusMultiplier + '</strong> | Near-Avg Bank Dist <strong>' + sr.extraLarge.nearAvgRange + '</strong>.',
          '<strong>2️⃣ 🙃 Hunters (Mon 20:00):</strong> Anyone colliding with the Imp on emojis loses NOTHING from the collision and wins <strong>+' + fmt(sr.hunters.reward) + '</strong>! The Imp goes to jail and is fined <strong>-' + fmt(sr.hunters.impFine) + '</strong> to the Bank' + (sr.hunters.jailCancelsImpPayout ? ' (passive payout canceled in jail).' : '.'),
          '<strong>3️⃣ ⛰️ Extreme (Tue 20:00):</strong> Closest player(s) to Average lose <strong>-' + fmt(sr.extreme.closestPenalty) + '</strong>, Imp earns <strong>+' + fmt(sr.extreme.impBonus) + '</strong>, and ALL other average rules (Avg bonus, Exact/Near Avg Bank payouts' + (sr.extreme.cancelImpTiePenalty ? ', Imp Tie penalty' : '') + ') are canceled except determining the Imp.',
          '<strong>4️⃣ 💰 Bribe (Wed 20:00):</strong> Optional upfront bribe deducted from your score into the pot BEFORE calculations. Protects against losses up to <strong>' + sr.bribe.shieldMultiplier + '×</strong> your bribe (e.g. bribe 500 blocks up to ' + fmt(500 * sr.bribe.shieldMultiplier) + '). <strong>Does NOT apply to emoji collisions</strong> (Bank of 4 & Magnet): the colliding player with the strictly highest bribe loses nothing (not halved/fined), while all others lose regardless of their bribe.',
          '<strong>5️⃣ 👶 Extra-Small (Thu 20:00):</strong> Range <strong>0–' + sr.extraSmall.maxNumber + '</strong> | Imp Proximity <strong>±' + sr.extraSmall.impProximityRange + '</strong> | Avg Multiplier <strong>×' + sr.extraSmall.avgBonusMultiplier + '</strong> | Near-Avg Bank Dist <strong>' + sr.extraSmall.nearAvgRange + '</strong>.'
        ]
      },
      {
        id: 'emojis',
        title: '5. Emojis, Prize Bank & Absences 🏦',
        open: false,
        bullets: [
          '<strong>Bank of 4 (😶‍🌫️ 🎩 💀 🔥):</strong> Solo +' + fmt(r.bankSoloBonus) + ' (+' + fmt(bankKept) + ' if Magnet steals). Collision halves score (<code>ceil(postPenalty/2)</code>) into Bank.',
          '<strong>RPS (🪨 📃 ✂️):</strong> 1 symbol → +' + fmt(r.rpsSoloBonus) + '. 2 symbols → winners gain sum of losers\' working scores; losers lose sum of winners\' working scores (not to Bank). 3 symbols → -' + fmt(r.rpsTrianglePenalty) + ' to Bank.',
          '<strong>Magnet (🧲):</strong> Solo steals ' + fmt(actualSteal) + ' per solo Bank winner; 0 targets → Miss -' + fmt(r.magnetMissPenalty) + '. 2+ Magnets → Collision -' + fmt(r.magnetCollisionPenalty) + '.',
          '<strong>Prize Bank:</strong> Exact Avg (d=0) takes 100%; Near Avg (d≤' + r.nearAvgRange + ') takes 50%. Timing: ' + (bankAfter ? 'Round losses enter Bank before payouts.' : 'Pre-round Bank pays first.'),
          '<strong>Absent (🪦):</strong> Excluded from round; loses -' + fmt(r.absentPenalty) + ' to Bank.'
        ]
      },
      {
        id: 'edges',
        title: '6. Complete Edge Cases Reference ⚠️',
        open: true,
        edgeCases: [
          {
            title: 'Only 1 Active Player (N = 1)',
            body: 'No Impostor is assigned! The sole player scores normally (Remainder +S, Closest ' + avgBonusLabel + ', Exact Avg Bank if pot > 0, and solo Emoji).'
          },
          {
            title: 'Pot Smaller Than Imp Passive Payout',
            body: 'Exact/Near Avg payouts resolve before Imp steals from the pot. If remaining pot < Imp average, ' + (r.impPayoutPotCapMode === 'cap' ? 'Imp payout is capped to the remaining pot (draining it to 0).' : 'pot drains to 0 and remainder is minted.')
          },
          {
            title: 'Bribe: Tied Highest Bribe in Emoji Collision (or 3-Way Collision)',
            body: 'Only a strictly unique highest briber avoids the collision loss (and does NOT get solo +500). If 2+ colliding players tie for highest bribe (e.g. 500 vs 500, or 0 vs 0), ALL colliding players lose regardless of their bribe shield.'
          },
          {
            title: 'Bribe: Impostor Pays a Bribe (Anti-Exploit)',
            body: 'Upfront bribes enter the pot before calculations. ' + (sr.bribe.nonRefundableForImp ? 'Even when the Imp resets at turn end, their upfront bribe is NOT refunded (preventing an infinite pot-duplication exploit).' : 'Imp resets to pre-bribe score.')
          },
          {
            title: 'Bribe: Shield Priority & Pre-Round Deductions',
            body: 'Bribe is deducted before RPS pre-round score snapshots. Bribe shield blocks Bank penalties first, then direct player losses (RPS / Snitch), and NEVER blocks emoji collisions or refunds voluntary Snitch fees.'
          },
          {
            title: 'Hunters: Multiple Hunters, Magnet/RPS Collisions & Jail Fine',
            body: 'If 2+ non-Imp players collide with the Imp on the same emoji, ALL of them win +' + fmt(sr.hunters.reward) + ' and lose nothing from the collision. Caught Imp pays only the -' + fmt(sr.hunters.impFine) + ' jail fine to the Bank (no double-charge from pre-reset penalties) and ' + (sr.hunters.jailCancelsImpPayout ? 'gets no passive payout.' : 'still gets passive payout.')
          },
          {
            title: 'Extreme: Closest Tie, All-Tied No-Imp, and Imp as Closest',
            body: 'Both solo closest and tied closest lose exactly -' + fmt(sr.extreme.closestPenalty) + ' (never double-penalized). Exact & Near Avg Bank payouts are canceled. If 2+ tie farthest leaving 1 player at minDist as Imp, that player resets and earns the Extreme Imp bonus.'
          },
          {
            title: 'Snitching: Self-Snitch, Absent Target, Multiple Snitchers & Imp',
            body: 'Self-snitching is blocked. Snitching on an absent player still costs the ' + fmt(r.snitchFee) + ' fee and misses. Snitching on the Imp works normally for the snitcher. If multiple players snitch on the same low-balance target (with balance cap on), the target\'s available score is split evenly.'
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
