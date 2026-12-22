(function (global) {
  'use strict';
  const Scorer = global.Scorer;

  function getRuleSections(state, lang) {
    const r = Scorer.getActiveRules(state);
    const actualSteal = Math.min(r.magnetStealAmount, r.bankSoloBonus);
    const bankKept = Math.max(0, r.bankSoloBonus - actualSteal);
    const impMode = state.settings.impPayoutMode === 'net';
    const bankAfter = state.settings.prizeBankTiming !== 'beforeLosses';
    const fmt = function (n) { return Number(n).toLocaleString('en-US'); };
    const avgBonusLabel = r.avgBonusMultiplier === 1 ? '+A' : ('+' + r.avgBonusMultiplier + '×A');

    if (lang === 'he') {
      return [
        {
          id: 'core',
          title: '1. מהלך סיבוב וחישוב בסיסי',
          open: true,
          bullets: [
            'בכל סיבוב, כל שחקן פעיל בוחר 3 דברים בסתר: <strong>מספר שלם</strong> בין 0 ל-' + r.maxNumber + ', <strong>ניחוש שארית</strong> (0 עד ' + (r.remainderDivisor - 1) + '), ו<strong>אימוג\'י אחד</strong> מתוך 8.',
            '<strong>סכום (S):</strong> סכום המספרים של כל השחקנים הפעילים בלבד (נעדרים לא נספרים).',
            '<strong>שארית (R):</strong> <code>S % ' + r.remainderDivisor + '</code>. כל מי שניחש נכון מקבל <strong>+S</strong> נקודות.',
            '<strong>ממוצע (A):</strong> <code>ceil(S / N)</code> — תמיד <strong>מתעגל כלפי מעלה</strong>.',
            '<strong>מרחק מהממוצע:</strong> <code>|מספר - A|</code>. השחקן היחיד שהכי קרוב ל-A מקבל <strong>' + avgBonusLabel + '</strong> נקודות.',
            '<strong>תיקו על הכי קרוב:</strong> אם 2 שחקנים או יותר חולקים את המרחק הקטן ביותר, אף אחד לא מקבל ' + avgBonusLabel + ' וכולם מפסידים <strong>-' + fmt(r.avgTiePenalty) + '</strong> (נכנס לקופה).',
            '<strong>סדר חישוב (לטובת השחקן):</strong> קודם מורידים קנסות → ' + (r.allowNegativeScores ? 'אין רצפת 0 (מותר מינוס)' : 'רצפת 0 (אי אפשר לרדת מתחת ל-0)') + ' → חלוקה ב-2 (עיגול כלפי מעלה) → בסוף מוסיפים בונוסים.'
          ]
        },
        {
          id: 'imp',
          title: '2. אימפוסטר (Imp) רטרואקטיבי 🗡️',
          open: true,
          bullets: [
            'האימפוסטר נקבע <strong>רטרואקטיבית</strong> אחרי חשיפת המספרים: השחקן עם ה<strong>מרחק הגדול ביותר והיחיד</strong> מהממוצע A.',
            '<strong>תיקו על אימפוסטר:</strong> אם 2 שחקנים או יותר חולקים את המרחק הגדול ביותר, הם <strong>לא</strong> אימפוסטר — כולם מקבלים קנס <strong>-' + fmt(r.impTiePenalty) + '</strong> והאימפוסטר עובר למרחק הגדול הבא שהוא יחיד.',
            '<strong>אין אימפוסטר:</strong> אם כל השחקנים הפעילים נמצאים בתיקו של מרחקים, אין אימפוסטר בסיבוב הזה.',
            '<strong>קנס קרבה לאימפוסטר:</strong> ' + (r.impProximityRange > 0 ? 'כל שחקן פעיל (שאינו אימפוסטר) שהמספר שלו במרחק של עד <strong>±' + r.impProximityRange + '</strong> מהמספר של האימפוסטר מפסיד <strong>-' + fmt(r.impProximityPenalty) + '</strong>.' : 'כבוי כרגע בהגדרות.'),
            '<strong>מהלך האימפוסטר ואיפוס:</strong> האימפוסטר <strong>כן משתתף</strong> בכל חישובי הסיבוב (סכום, ממוצע, התנגשויות אימוג\'ים, אבן-נייר-מספריים, מגנט ואפילו קופה). בסוף הסיבוב הניקוד האישי שלו <strong>מתאפס</strong> לניקוד שלפני הסיבוב — בזמן שכל הנזקים וההשפעות שגרם לאחרים ולקופה <strong>נשארים</strong>!',
            '<strong>תגמול פסיבי לאימפוסטר:</strong> אחרי האיפוס, האימפוסטר מקבל את הממוצע המעוגל למעלה של הרווחים של שאר השחקנים הפעילים (מצב נוכחי: <strong>' + (impMode ? 'רווח נקי חיובי בסוף הסיבוב' : 'בונוסים חיוביים לפני קנסות') + '</strong>).'
          ]
        },
        {
          id: 'emojis',
          title: '3. שמונת האימוג\'ים (3 קבוצות)',
          open: true,
          bullets: [
            '<strong>קבוצת הבנק (😶‍🌫️ עננים, 🎩 כובע, 💀 גולגולת, 🔥 אש):</strong> בחירה יחידה מזכה ב-<strong>+' + fmt(r.bankSoloBonus) + '</strong> (או +' + fmt(bankKept) + ' אם מגנט גנב). התנגשות של 2+ שחקנים על אותו אימוג\'י <strong>חוצה את הניקוד ב-2</strong> (עיגול למעלה, אחרי קנסות). החצי שנאבד נכנס לקופה.',
            '<strong>אבן · נייר · מספריים (🪨 📃 ✂️):</strong> סמל אחד בלבד (שחקן אחד או יותר על אותו סמל) → כל אחד מקבל <strong>+' + fmt(r.rpsSoloBonus) + '</strong>. שני סמלים → המנצח מנצח (🪨>✂️>📃>🪨): כל מנצח מקבל את <strong>סכום הניקוד הקודם של כל המפסידים</strong>, וכל מפסיד מאבד את <strong>סכום הניקוד הקודם של כל המנצחים</strong> (הפסד זה לא נכנס לקופה). שלושה סמלים (משולש) → כולם מפסידים <strong>-' + fmt(r.rpsTrianglePenalty) + '</strong> לקופה.',
            '<strong>מגנט (🧲):</strong> מגנט יחיד גונב <strong>' + fmt(actualSteal) + '</strong> מכל זוכה יחיד בקבוצת הבנק (משאיר להם +' + fmt(bankKept) + '). אם אין אף זוכה יחיד בבנק → החטאה (<strong>-' + fmt(r.magnetMissPenalty) + '</strong> לקופה). 2+ מגנטים → התנגשות מגנטים (<strong>-' + fmt(r.magnetCollisionPenalty) + '</strong> לכל אחד, ואין גניבה — זוכי הבנק שומרים על +' + fmt(r.bankSoloBonus) + ').'
          ]
        },
        {
          id: 'bank',
          title: '4. הקופה (Prize Bank) ונעדרים 🏦',
          open: false,
          bullets: [
            '<strong>מצב קופה:</strong> ' + (r.enablePrizeBank ? 'פעילה.' : 'כבויה כרגע בהגדרות.'),
            '<strong>מה נכנס לקופה:</strong> כל הנקודות ש<strong>באמת אבדו</strong> מקנסות, חלוקה ב-2 והיעדרויות (למעט הפסדי אבן-נייר-מספריים שעוברים למנצחים). אם לשחקן היו 300 נק\' וקיבל קנס 1,000-, רק 300 נכנסים לקופה.',
            '<strong>פגיעה בול בממוצע (מרחק 0):</strong> לוקח <strong>100% מהקופה</strong> (אם יש תיקו, מתחלק שווה עם עיגול למעלה).',
            '<strong>קרוב לממוצע (מרחק 1' + (r.nearAvgRange > 1 ? ' עד ' + r.nearAvgRange : '') + '):</strong> ' + (r.nearAvgRange > 0 ? 'אם אף אחד לא פגע בול, לוקח <strong>50% מהקופה</strong> (<code>ceil(קופה / 2)</code>).' : 'כבוי כרגע.'),
            '<strong>תזמון הקופה:</strong> ' + (bankAfter ? 'הפסדי הסיבוב הנוכחי נכנסים לקופה <strong>לפני</strong> החלוקה (מקסימום זכייה).' : 'הזכייה משולמת מהקופה שלפני הסיבוב, ורק אחר כך נכנסים הפסדי הסיבוב.'),
            '<strong>נעדר (🪦):</strong> לא משתתף בחישוב הסיבוב ומפסיד <strong>-' + fmt(r.absentPenalty) + '</strong> (נכנס לקופה).'
          ]
        },
        {
          id: 'edges',
          title: '5. מקרי קצה מלאים (Edge Cases) ⚠️',
          open: true,
          edgeCases: [
            {
              title: 'כולם בתיקו מרחקים (אין אימפוסטר)',
              body: 'דוגמה: 2 שחקנים בוחרים 10 ו-20 (ממוצע 15, מרחק 5 לשניהם). שניהם חוטפים תיקו אימפוסטר (-' + fmt(r.impTiePenalty) + ') וגם תיקו הכי קרוב (-' + fmt(r.avgTiePenalty) + '), ואין אימפוסטר בסיבוב.'
            },
            {
              title: 'אימפוסטר פוגע בול / קרוב לממוצע (מרוקן קופה!)',
              body: 'יכול לקרות אם 2+ שחקנים היו בתיקו רחוק ונשאר שחקן יחיד במרחק 0 או 1 (או שיש רק שחקן אחד פעיל). האימפוסטר עדיין מפעיל את זכיית הקופה (ומרוקן אותה!), ואז הניקוד שלו מתאפס והוא מקבל רק את התגמול הפסיבי. הקופה נשארת מרוקנת.'
            },
            {
              title: 'אימפוסטר בוחר מגנט (🧲)',
              body: 'אם האימפוסטר הוא המגנט היחיד, הוא עדיין גונב ' + fmt(actualSteal) + ' מזוכי הבנק היחידים (והם נשארים עם +' + fmt(bankKept) + '), ורק אז הרווח שלו מתאפס. אם יש 2 מגנטים ואחד מהם אימפוסטר, השחקן השני עדיין חוטף -' + fmt(r.magnetCollisionPenalty) + '.'
            },
            {
              title: 'אימפוסטר מתנגש באימוג\'י בנק או אבן-נייר-מספריים',
              body: 'ההתנגשות של האימפוסטר אמיתית לחלוטין עבור שאר השחקנים: היריב בבנק עדיין נחצה ב-2, יריב ב-RPS עדיין מפסיד/מנצח לפי הניקוד הקודם של האימפוסטר, והאימפוסטר יכול ליצור משולש RPS (-' + fmt(r.rpsTrianglePenalty) + '). הפסדי הקנסות/חציה של האימפוסטר לפני האיפוס אפילו נכנסים לקופה.'
            },
            {
              title: 'תיקו על בול בממוצע (d=0) או קרוב לממוצע',
              body: 'שני שחקנים פוגעים באותו מרחק 0: שניהם מקבלים קנס תיקו הכי קרוב (-' + fmt(r.avgTiePenalty) + '). ' + (bankAfter ? 'הקנס הזה נכנס קודם לקופה, ואז הקופה (כולל הקנס שלהם!) מתחלקת ביניהם (עיגול למעלה)!' : 'הקופה מתחלקת ביניהם מהיתרה שלפני הסיבוב, והקנס נכנס לקופה לאחר מכן.')
            },
            {
              title: 'קנס + חציה ב-2 באותו סיבוב',
              body: 'קודם מורידים את הקנסות (עם רצפת 0), ורק אז חוצים ב-2 (עיגול למעלה), ובונוסים נוספים בסוף. דוגמה: 1,000 נק\' עם קנס 500- והתנגשות 💀 → 1,000-500=500 → חלוקה ב-2 = 250 (750 נכנסו לקופה).'
            },
            {
              title: 'הפסד RPS + קנס קופה כשנגמר הניקוד',
              body: 'אם שחקן מאבד את כל הניקוד שלו (מגיע ל-0) בגלל שילוב של הפסד RPS וקנס קופה, ההפסד של RPS מקבל קדימות ורק העודף שמעבר להפסד ה-RPS נכנס לקופה.'
            },
            {
              title: 'רק שחקן אחד פעיל (N = 1) או כולם נעדרים (N = 0)',
              body: 'במצב N=1, השחקן היחיד הוא אוטומטית האימפוסטר, ואין שחקנים אחרים (K=0), ולכן בסוף האיפוס הוא מקבל +0. במצב N=0, כולם מפסידים -' + fmt(r.absentPenalty) + ' לקופה ואין אימפוסטר.'
            },
            {
              title: 'עיגול למעלה בכל מקום (Always Ceil)',
              body: 'כל חלוקה במשחק מתעגלת כלפי מעלה: ממוצע A, חלוקה ב-2, חצי קופה, פיצול קופה בין זוכים, ותגמול אימפוסטר.'
            }
          ]
        }
      ];
    }

    // English version
    return [
      {
        id: 'core',
        title: '1. Core Round Flow & Math',
        open: true,
        bullets: [
          'Each round, every active player secretly picks 3 things: an <strong>integer</strong> from 0 to ' + r.maxNumber + ', a <strong>Remainder Guess</strong> (0 to ' + (r.remainderDivisor - 1) + '), and <strong>1 of 8 Emojis</strong>.',
          '<strong>Sum (S):</strong> Total of all active players\' numbers (absent players excluded).',
          '<strong>Remainder (R):</strong> <code>S % ' + r.remainderDivisor + '</code>. Every active player who guessed R gets <strong>+S</strong> points.',
          '<strong>Average (A):</strong> <code>ceil(S / N)</code> — always <strong>rounded UP</strong>.',
          '<strong>Closest to Average:</strong> Distance is <code>|number - A|</code>. The uniquely closest active player gets <strong>' + avgBonusLabel + '</strong> points.',
          '<strong>Closest Tie:</strong> If 2+ active players share the minimum distance, NOBODY gets ' + avgBonusLabel + ' and all tied closest players lose <strong>-' + fmt(r.avgTiePenalty) + '</strong> (to Prize Bank).',
          '<strong>Order of Operations (Player-Favorable):</strong> Penalties first → ' + (r.allowNegativeScores ? 'No 0 floor (negative allowed)' : '0-point floor (cannot go negative)') + ' → Halving (<code>ceil(score/2)</code>) → Bonuses added last.'
        ]
      },
      {
        id: 'imp',
        title: '2. Retroactive Imposter (Imp) 🗡️',
        open: true,
        bullets: [
          'The Imp is determined <strong>retroactively</strong> after numbers are revealed: the active player with the <strong>uniquely largest distance</strong> from Average A.',
          '<strong>Imp Tie Rule:</strong> If 2+ active players tie for the farthest distance, they are NOT the Imp — all tied farthest players lose <strong>-' + fmt(r.impTiePenalty) + '</strong> (to Prize Bank), and the Imp check passes down to the next farthest unique distance.',
          '<strong>No Imp:</strong> If all active players are tied in distance buckets, there is no Imp this round.',
          '<strong>Imp Proximity Penalty:</strong> ' + (r.impProximityRange > 0 ? 'Any active non-Imp player within <strong>±' + r.impProximityRange + '</strong> of the Imp\'s number loses <strong>-' + fmt(r.impProximityPenalty) + '</strong>.' : 'Currently disabled in settings.'),
          '<strong>Imp Plays Normally, Then Resets:</strong> During the round, the Imp participates in everything (Sum, Avg, collisions, RPS, Magnet, and even Prize Bank hits). At the end of the round, the Imp\'s own score <strong>resets</strong> back to their pre-round score — while every effect they caused on other players and the Prize Bank <strong>stays</strong>!',
          '<strong>Imp Passive Payout:</strong> After resetting, the Imp gains the rounded-up average of all other active players\' gains (current mode: <strong>' + (impMode ? 'net positive round change' : 'positive bonuses before penalties') + '</strong>).'
        ]
      },
      {
        id: 'emojis',
        title: '3. The 8 Emojis (3 Groups)',
        open: true,
        bullets: [
          '<strong>Bank of 4 (😶‍🌫️ Clouds, 🎩 Top Hat, 💀 Skull, 🔥 Fire):</strong> Solo pick earns <strong>+' + fmt(r.bankSoloBonus) + '</strong> (or +' + fmt(bankKept) + ' if stolen by a solo Magnet). Collision (2+ active players on the same Bank emoji) <strong>halves</strong> their score (<code>ceil(postPenalty / 2)</code>), with the lost half going to the Prize Bank.',
          '<strong>Rock · Paper · Scissors (🪨 📃 ✂️):</strong> 1 unique symbol played → everyone on it gets <strong>+' + fmt(r.rpsSoloBonus) + '</strong>. 2 symbols → standard beats (🪨>✂️>📃>🪨): each winner gains the <strong>sum of all losers\' pre-round scores</strong>, and each loser loses the <strong>sum of all winners\' pre-round scores</strong> (RPS losses do NOT enter the Prize Bank). 3 symbols (Triangle) → all RPS players lose <strong>-' + fmt(r.rpsTrianglePenalty) + '</strong> to the Prize Bank.',
          '<strong>Magnet (🧲):</strong> Solo Magnet steals <strong>' + fmt(actualSteal) + '</strong> from every solo Bank winner (leaving them +' + fmt(bankKept) + '). Solo Magnet with zero solo Bank winners → Magnet Miss (<strong>-' + fmt(r.magnetMissPenalty) + '</strong> to Bank). 2+ Magnets → Magnet Collision (<strong>-' + fmt(r.magnetCollisionPenalty) + '</strong> each, no steal — solo Bank winners keep full +' + fmt(r.bankSoloBonus) + ').'
        ]
      },
      {
        id: 'bank',
        title: '4. Prize Bank & Absences 🏦',
        open: false,
        bullets: [
          '<strong>Bank Status:</strong> ' + (r.enablePrizeBank ? 'Enabled.' : 'Currently disabled in settings.'),
          '<strong>What Feeds the Bank:</strong> Actual points lost by players from penalties, halving, and absences (excluding RPS losses). If a player with 300 pts gets -1,000, only 300 actual pts enter the Bank.',
          '<strong>Exact Average Hit (dist = 0):</strong> Wins <strong>100%</strong> of the available Prize Bank (split with ceiling division on ties).',
          '<strong>Near Average Hit (dist ≤ ' + r.nearAvgRange + '):</strong> ' + (r.nearAvgRange > 0 ? 'If nobody hits exact 0, wins <strong>50%</strong> (<code>ceil(Bank / 2)</code>) of the available Prize Bank.' : 'Currently disabled.'),
          '<strong>Payout Timing:</strong> ' + (bankAfter ? 'Current round losses enter the Bank <strong>before</strong> payouts are calculated ("get most possible").' : 'Payouts come from pre-round Bank first, then current round losses are added.'),
          '<strong>Absent (🪦):</strong> Excluded from N, S, A, Imp, and Emoji resolution; loses <strong>-' + fmt(r.absentPenalty) + '</strong> (actual loss goes to Bank).'
        ]
      },
      {
        id: 'edges',
        title: '5. Complete Edge Cases Reference ⚠️',
        open: true,
        edgeCases: [
          {
            title: 'All Active Players Tied in Distance (No Imp)',
            body: 'Example: 2 players pick 10 & 20 (A=15, both dist=5), or 4 players pick 10, 10, 20, 20. Every player suffers Imp Tie (-' + fmt(r.impTiePenalty) + ') AND Closest Tie (-' + fmt(r.avgTiePenalty) + ') if at minDist. No Imp is assigned.'
          },
          {
            title: 'Imp Hits Exact (d=0) or Near Average (Drains the Bank!)',
            body: 'Possible when 2+ players tie farthest away leaving 1 player at d=0/1, or when N=1. The Imp STILL triggers the Bank payout (emptying/halving the Bank!), then the Imp\'s own score resets to oldScore and receives only their passive payout. The Bank remains drained.'
          },
          {
            title: 'Imp Plays Magnet (🧲)',
            body: 'If the Imp is a solo Magnet, solo Bank winners STILL lose ' + fmt(actualSteal) + ' (receiving only +' + fmt(bankKept) + '), even though the Imp\'s stolen points reset at the end of the turn. If the Imp collides with another Magnet, the other Magnet STILL gets -' + fmt(r.magnetCollisionPenalty) + '.'
          },
          {
            title: 'Imp Collides in Bank or Plays RPS',
            body: 'Imp\'s interactions with other players stay permanent: Bank partners still get halved, RPS opponents still win/lose using the Imp\'s pre-round score, and an Imp can complete a 3-way RPS Triangle (-' + fmt(r.rpsTrianglePenalty) + '). Any pre-reset penalty/halving loss the Imp took also feeds the Prize Bank.'
          },
          {
            title: 'Multiple Players Tie for Exact (d=0) or Near Average',
            body: 'Tied hitters suffer Closest Tie (-' + fmt(r.avgTiePenalty) + '), and split the Bank payout using ceiling division (ceil(payout / winners)). ' + (bankAfter ? 'Under default timing, their tie penalty enters the Bank BEFORE they split it!' : 'Under beforeLosses timing, they split the pre-round Bank first.')
          },
          {
            title: 'Bank Penalty + Halving in the Same Round',
            body: 'Penalties apply first (floored at 0 unless negative scores are enabled), then the remainder is halved rounded up, and bonuses are added last. Example: 1,000 pts with -500 Imp Prox + 💀 Collision → 1,000-500=500 → /2 = 250 (750 added to Bank).'
          },
          {
            title: 'RPS Loss + Bank Penalty Exceeding Current Score',
            body: 'If a player hits the 0 floor from combined RPS Loss and Bank penalties, RPS loss takes priority out of actual points lost: bankContrib = max(0, actualLost - rpsLoss).'
          },
          {
            title: 'Single Active Player (N = 1) or All Absent (N = 0)',
            body: 'If N=1, the sole active player has the unique largest distance and becomes Imp with K=0 non-Imp players → +0 passive payout after reset. If N=0, everyone loses -' + fmt(r.absentPenalty) + ' to Bank with no Imp.'
          },
          {
            title: 'Ceiling Rounding Everywhere',
            body: 'Every division rounds UP to favor points: Average A = ceil(S/N), Halving = ceil(score/2), Near-Avg Half Bank = ceil(Bank/2), Split Bank = ceil(payout/winners), and Imp Payout = ceil(sum/K).'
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
        bullets.forEach(function (b) {
          html += '<li>' + b + '</li>';
        });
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
      (sec.bullets || []).forEach(function (b) {
        lines.push('• ' + stripTags(b));
      });
      (sec.edgeCases || []).forEach(function (ec) {
        lines.push('⚠️ *' + ec.title + ':* ' + ec.body);
      });
      lines.push('');
    });
    return lines.join('\n').trim();
  };
})(window);
