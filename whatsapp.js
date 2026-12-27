(function (global) {
  'use strict';
  const Scorer = global.Scorer;

  Scorer.formatHebrewList = function (names) {
    if (!names || names.length === 0) return 'אף אחד';
    if (names.length === 1) return names[0];
    if (names.length === 2) return names[0] + ' ו' + names[1];
    return names.slice(0, -1).join(', ') + ' ו' + names[names.length - 1];
  };

  Scorer.fillTemplate = function (tpl, vars) {
    return String(tpl || '').replace(/\{(\w+)\}/g, function (_, key) {
      return vars[key] !== undefined ? String(vars[key]) : '{' + key + '}';
    });
  };

  Scorer.copyText = function (text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(function () {});
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  };

  function buildSpecialInteractionsLines(state, calc) {
    const rules = Scorer.getActiveRules(state);
    const sr = Scorer.getSpecialSettings(state);
    const EMOJI_MAP = Scorer.EMOJI_MAP;
    const fmtList = Scorer.formatHebrewList;
    const fmtNum = function (n) { return Number(n).toLocaleString('en-US'); };

    const records = Array.isArray(calc.records) ? calc.records : [];
    const active = records.filter(function (r) { return !r.absent; });
    const activeNonImp = active.filter(function (r) { return !r.isImp; });
    const impRec = active.find(function (r) { return r.isImp; }) || null;
    const specialId = calc.specialId || 'none';
    const isExtreme = specialId === 'extreme';
    const isHunters = specialId === 'hunters';
    const isBribe = specialId === 'bribe';
    const remDiv = calc.remDivisor || rules.remainderDivisor || 3;

    const effProxRange = specialId === 'extraLarge' ? sr.extraLarge.impProximityRange
      : (specialId === 'extraSmall' ? sr.extraSmall.impProximityRange : rules.impProximityRange);
    const effAvgMult = specialId === 'extraLarge' ? sr.extraLarge.avgBonusMultiplier
      : (specialId === 'extraSmall' ? sr.extraSmall.avgBonusMultiplier : rules.avgBonusMultiplier);
    const effRemMult = specialId === 'extraLarge' ? sr.extraLarge.remainderMultiplier : 1;
    const effNearRange = specialId === 'extraLarge' ? sr.extraLarge.nearAvgRange
      : (specialId === 'extraSmall' ? sr.extraSmall.nearAvgRange : rules.nearAvgRange);

    const hunterNameSet = new Set(Array.isArray(calc.hunterNames) ? calc.hunterNames : []);

    const out = [];
    out.push('פירוט מספרים ואינטראקציות מיוחדות 🔍:');

    // 1. Player choices & core numbers
    if (active.length > 0) {
      const sumExpr = active.map(function (r) { return r.number; }).join(' + ');
      out.push('• בחירות שחקנים (סכום ' + sumExpr + ' = ' + calc.S + ', ממוצע ceil(' + calc.S + '/' + active.length + ') = ' + calc.A + ', שארית ' + calc.S + '%' + remDiv + ' = ' + calc.rem + '):');
      records.forEach(function (r) {
        if (r.absent) {
          out.push('  - ' + r.name + ': נעדר (' + fmtNum(rules.absentPenalty) + '- לקופה)');
          return;
        }
        const emU = EMOJI_MAP[r.emoji] ? EMOJI_MAP[r.emoji].unicode : r.emoji;
        const dist = typeof r.dist === 'number' ? r.dist : Math.abs(r.number - calc.A);
        const impTag = r.isImp ? ' [אימפוסטר]' : '';
        const bribeTag = r.bribePaid > 0 ? (' | שוחד ' + fmtNum(r.bribePaid)) : '';
        const dStr = r.delta > 0 ? ('+' + fmtNum(r.delta)) : fmtNum(r.delta);
        out.push('  - ' + r.name + impTag + ': מספר ' + r.number + ' (מרחק ' + dist + '), שארית ' + r.remainder + ', ' + emU + bribeTag + ' ← ' + fmtNum(r.oldScore) + ' → ' + fmtNum(r.newScore) + ' (' + dStr + ')');
      });
    } else if (records.length > 0) {
      out.push('• כל השחקנים נעדרו (' + fmtNum(rules.absentPenalty) + '- לקופה לכל אחד).');
    }

    // 2. Remainder & Average math
    const remWinners = active.filter(function (r) { return r.remainder === calc.rem; });
    if (remWinners.length > 0) {
      const remGain = Math.ceil(calc.S * effRemMult);
      out.push('• שארית (' + calc.rem + '): ' + fmtList(remWinners.map(function (r) { return r.name + (r.isImp ? ' [מתאפס]' : ''); })) + ' קיבלו +' + fmtNum(remGain) + (effRemMult !== 1 ? ' (' + effRemMult + '×S)' : '') + '.');
    }

    if (active.length > 0) {
      const dists = active.map(function (r) { return typeof r.dist === 'number' ? r.dist : Math.abs(r.number - calc.A); });
      const minDist = Math.min.apply(null, dists);
      const closestActive = active.filter(function (r) {
        return (typeof r.dist === 'number' ? r.dist : Math.abs(r.number - calc.A)) === minDist;
      });
      if (isExtreme) {
        out.push('• אקסטרים (ממוצע ' + calc.A + '): ' + fmtList(closestActive.map(function (r) { return r.name + ' (' + r.number + ', מרחק ' + minDist + ')'; })) + ' היו הכי קרובים והפסידו ' + fmtNum(sr.extreme.closestPenalty) + '- (בונוס ממוצע וזכיות קופה בוטלו).');
      } else if (closestActive.length === 1) {
        const avgGain = Math.ceil(calc.A * effAvgMult);
        out.push('• הכי קרוב לממוצע (' + calc.A + '): ' + closestActive[0].name + ' עם ' + closestActive[0].number + ' (מרחק ' + minDist + ') ← +' + fmtNum(avgGain) + ' (' + effAvgMult + '×' + calc.A + ')' + (closestActive[0].isImp ? ' [מתאפס כי אימפוסטר]' : '') + '.');
      } else if (closestActive.length >= 2) {
        out.push('• תיקו על הכי קרוב לממוצע (מרחק ' + minDist + '): ' + fmtList(closestActive.map(function (r) { return r.name + ' (' + r.number + ')'; })) + ' הפסידו ' + fmtNum(rules.avgTiePenalty) + '- כל אחד.');
      }
    }

    // Exact / Near Avg Prize Bank Payout
    if (!isExtreme && rules.enablePrizeBank && calc.bankPayoutType && Array.isArray(calc.bankPayoutWinners) && calc.bankPayoutWinners.length > 0) {
      const share = calc.prizeBankPaid > 0 ? Math.ceil(calc.prizeBankPaid / calc.bankPayoutWinners.length) : 0;
      const wonVerb = calc.bankPayoutWinners.length === 1 ? 'זכה' : 'זכו';
      if (calc.bankPayoutType === 'exact') {
        out.push('• קופה — בול בממוצע (מרחק 0): ' + fmtList(calc.bankPayoutWinners) + (calc.prizeBankPaid > 0 ? (' ' + wonVerb + ' ב-100% מהקופה (' + fmtNum(calc.prizeBankPaid) + (calc.bankPayoutWinners.length > 1 ? ', ' + fmtNum(share) + ' לכל אחד' : '') + ').') : ' (הקופה הייתה 0).'));
      } else if (calc.bankPayoutType === 'near') {
        out.push('• קופה — קרוב לממוצע (מרחק ≤' + effNearRange + '): ' + fmtList(calc.bankPayoutWinners) + (calc.prizeBankPaid > 0 ? (' ' + wonVerb + ' ב-50% מהקופה (' + fmtNum(calc.prizeBankPaid) + (calc.bankPayoutWinners.length > 1 ? ', ' + fmtNum(share) + ' לכל אחד' : '') + ').') : ' (הקופה הייתה 0).'));
      }
    }

    // 3. Impostor, Ties, Proximity, Hunters, Extreme
    if (impRec) {
      out.push('• אימפוסטר 🗡️: ' + impRec.name + ' נבחר עם המספר ' + impRec.number + ' (המרחק הייחודי הגדול ביותר: ' + impRec.dist + ' מהממוצע ' + calc.A + ').');
      if (Array.isArray(calc.impTieNames) && calc.impTieNames.length > 0 && !(isExtreme && sr.extreme.cancelImpTiePenalty)) {
        out.push('• תיקו רחוק מהממוצע: ' + fmtList(calc.impTieNames) + ' שילמו קנס ' + fmtNum(rules.impTiePenalty) + '- לקופה והאימפוסטר עבר הלאה.');
      }
      if (effProxRange > 0 && !(isExtreme && sr.extreme.cancelImpProx)) {
        const proxList = activeNonImp.filter(function (r) { return Math.abs(impRec.number - r.number) <= effProxRange; });
        if (proxList.length > 0) {
          const lostVerb = proxList.length === 1 ? 'הפסיד' : 'הפסידו';
          out.push('• קרבת אימפוסטר (±' + effProxRange + ' מ-' + impRec.number + '): ' +
            fmtList(proxList.map(function (r) { return r.name + ' (' + r.number + ', הפרש ' + Math.abs(impRec.number - r.number) + ')'; })) +
            ' ' + lostVerb + ' ' + fmtNum(rules.impProximityPenalty) + '-.');
        }
      }
      if (isHunters && calc.impCaught && Array.isArray(calc.hunterNames) && calc.hunterNames.length > 0) {
        const impEm = EMOJI_MAP[impRec.emoji] ? EMOJI_MAP[impRec.emoji].unicode : impRec.emoji;
        out.push('• ציידים 🙃: ' + fmtList(calc.hunterNames) + ' בחרו אותו אימוג\'י כמו האימפוסטר (' + impEm + '), ניצלו מההתנגשות וזכו ב-+' + fmtNum(sr.hunters.reward) + ' כל אחד; ' + impRec.name + ' נכנס לכלא ונקנס ב-' + fmtNum(sr.hunters.impFine) + '- לקופה' + (sr.hunters.jailCancelsImpPayout ? ' (התגמול הפסיבי בוטל).' : '.'));
      } else if (isExtreme) {
        out.push('• בונוס אימפוסטר באקסטרים ⛰️: ' + impRec.name + ' התאפס וקיבל +' + fmtNum(impRec.bonuses || sr.extreme.impBonus) + (calc.impPotTaken > 0 ? ' (מתוך הקופה: ' + fmtNum(calc.impPotTaken) + ')' : '') + '.');
      } else {
        const K = activeNonImp.length;
        const mode = state.settings.impPayoutMode;
        const excludeBank = typeof calc.impExcludeBankFromAvg === 'boolean' ? calc.impExcludeBankFromAvg : rules.impExcludeBankFromAvg;
        const vals = Array.isArray(calc.impPassiveVals)
          ? calc.impPassiveVals
          : activeNonImp.map(function (r) {
              const bankAmt = excludeBank ? (r.bankBonus || 0) : 0;
              return mode === 'net'
                ? Math.max(0, (r.newScore - bankAmt) - r.oldScore)
                : Math.max(0, (r.bonuses || 0) - bankAmt);
            });
        const sumVals = vals.reduce(function (a, b) { return a + b; }, 0);
        const rawAvg = typeof calc.impPassiveRaw === 'number' ? calc.impPassiveRaw : (K > 0 ? Math.ceil(sumVals / K) : 0);
        const actualPay = impRec.bonuses || 0;
        const exclNote = excludeBank ? ' (ללא זכיות מהקופה)' : '';
        const mathPart = K > 0 ? (' [ceil((' + vals.join('+') + ')/' + K + ') = ' + fmtNum(rawAvg) + (actualPay < rawAvg ? ', הוגבל לקופה ל-' + fmtNum(actualPay) : '') + ']') : '';
        out.push('• תשלום אימפוסטר: ' + impRec.name + ' התאפס וקיבל +' + fmtNum(actualPay) + mathPart + exclNote + (calc.impPotTaken > 0 ? ' (נגנב מהקופה)' : '') + '.');
      }
    } else if (Array.isArray(calc.impTieNames) && calc.impTieNames.length > 0) {
      out.push('• ללא אימפוסטר (תיקו בכל המרחקים): ' + fmtList(calc.impTieNames) + ' הפסידו ' + fmtNum(rules.impTiePenalty) + '- כל אחד.');
    }

    // 4. Emoji special interactions (Bank, Magnet, RPS)
    const bankGroups = {};
    active.forEach(function (r) {
      const em = EMOJI_MAP[r.emoji];
      if (em && em.group === 'bank') {
        if (!bankGroups[r.emoji]) bankGroups[r.emoji] = [];
        bankGroups[r.emoji].push(r);
      }
    });
    const magnetActive = active.filter(function (r) { return EMOJI_MAP[r.emoji] && EMOJI_MAP[r.emoji].group === 'magnet'; });
    const bankSolo = active.filter(function (r) {
      return EMOJI_MAP[r.emoji] && EMOJI_MAP[r.emoji].group === 'bank' && (bankGroups[r.emoji] || []).length === 1;
    });
    const actualSteal = Math.min(rules.magnetStealAmount, rules.bankSoloBonus);

    if (bankSolo.length > 0) {
      const soloGain = (magnetActive.length === 1) ? Math.max(0, rules.bankSoloBonus - actualSteal) : rules.bankSoloBonus;
      out.push('• בנק אימוג\'ים (יחידים): ' + fmtList(bankSolo.map(function (r) { return r.name + ' ' + EMOJI_MAP[r.emoji].unicode; })) + ' קיבלו +' + fmtNum(soloGain) + (magnetActive.length === 1 ? ' (אחרי גניבת מגנט של ' + fmtNum(actualSteal) + '-)' : '') + '.');
    }
    Object.keys(bankGroups).forEach(function (eid) {
      if (bankGroups[eid].length >= 2) {
        const desc = bankGroups[eid].map(function (r) {
          if (isHunters && hunterNameSet.has(r.name)) return r.name + ' (צייד +' + fmtNum(sr.hunters.reward) + ')';
          if (r.isImp) return r.name + ' (אימפוסטר)';
          return r.name + (r.halved ? ' (חצי ניקוד ÷2)' : ' (ניצל)');
        });
        out.push('• התנגשות ' + EMOJI_MAP[eid].unicode + ': ' + fmtList(desc) + '.');
      }
    });
    if (magnetActive.length === 1) {
      if (bankSolo.length > 0) {
        out.push('• מגנט 🧲: ' + magnetActive[0].name + ' גנב ' + fmtNum(actualSteal) + ' מ-' + bankSolo.length + ' שחקני בנק יחידים (סה"כ +' + fmtNum(actualSteal * bankSolo.length) + ').');
      } else {
        out.push('• מגנט 🧲: ' + magnetActive[0].name + ' פספס (אין בנקים יחידים) והפסיד ' + fmtNum(rules.magnetMissPenalty) + '-.');
      }
    } else if (magnetActive.length >= 2) {
      const desc = magnetActive.map(function (r) {
        if (isHunters && hunterNameSet.has(r.name)) return r.name + ' (צייד +' + fmtNum(sr.hunters.reward) + ')';
        if (r.isImp) return r.name + ' (אימפוסטר)';
        return r.name;
      });
      out.push('• התנגשות מגנטים 🧲: ' + fmtList(desc) + ' (קנס ' + fmtNum(rules.magnetCollisionPenalty) + '-).');
    }

    const rpsActive = active.filter(function (r) { return EMOJI_MAP[r.emoji] && EMOJI_MAP[r.emoji].group === 'rps'; });
    const rpsSymbols = Array.from(new Set(rpsActive.map(function (r) { return r.emoji; })));
    if (rpsSymbols.length === 1 && rpsActive.length > 0) {
      out.push('• אבן-נייר-מספריים (סמל אחד): ' + fmtList(rpsActive.map(function (r) { return r.name + ' ' + EMOJI_MAP[r.emoji].unicode; })) + ' קיבלו בונוס +' + fmtNum(rules.rpsSoloBonus) + '.');
    } else if (rpsSymbols.length === 2) {
      const hasRock = rpsSymbols.includes('rock');
      const hasPaper = rpsSymbols.includes('paper');
      const hasScissors = rpsSymbols.includes('scissors');
      let winSym = null;
      if (hasRock && hasScissors) winSym = 'rock';
      else if (hasScissors && hasPaper) winSym = 'scissors';
      else if (hasPaper && hasRock) winSym = 'paper';
      if (winSym) {
        const winners = rpsActive.filter(function (r) { return r.emoji === winSym; });
        const losers = rpsActive.filter(function (r) { return r.emoji !== winSym; });
        const winGain = losers.reduce(function (s, r) { return s + Math.max(0, r.workingScore !== undefined ? r.workingScore : r.oldScore); }, 0);
        const loseAmt = winners.reduce(function (s, r) { return s + Math.max(0, r.workingScore !== undefined ? r.workingScore : r.oldScore); }, 0);
        out.push('• קרב אבן-נייר-מספריים: ' + fmtList(winners.map(function (r) { return r.name + ' ' + EMOJI_MAP[r.emoji].unicode; })) + ' (+' + fmtNum(winGain) + ') ניצחו את ' + fmtList(losers.map(function (r) { return r.name + ' ' + EMOJI_MAP[r.emoji].unicode; })) + ' (' + fmtNum(loseAmt) + '-).');
      }
    } else if (rpsSymbols.length === 3) {
      out.push('• משולש אבן-נייר-מספריים: ' + fmtList(rpsActive.map(function (r) { return r.name + ' ' + EMOJI_MAP[r.emoji].unicode; })) + ' הפסידו ' + fmtNum(rules.rpsTrianglePenalty) + '- כל אחד.');
    }

    // 5. Bribe & Snitching details
    if (isBribe) {
      if (Array.isArray(calc.bribeCollisionEvents) && calc.bribeCollisionEvents.length > 0) {
        calc.bribeCollisionEvents.forEach(function (ev) {
          const emU = EMOJI_MAP[ev.emoji] ? EMOJI_MAP[ev.emoji].unicode : ev.emoji;
          out.push('• שוחד בהתנגשות ' + emU + ': ' + ev.winner + ' נתן את השוחד הגבוה ביותר (' + fmtNum(ev.winnerBribe) + ') וניצל; ' + fmtList(ev.losers) + ' הפסידו.');
        });
      }
      active.filter(function (r) { return r.bribePaid > 0; }).forEach(function (r) {
        const shieldTot = r.bribeShieldTotal !== undefined ? r.bribeShieldTotal : Math.ceil(r.bribePaid * sr.bribe.shieldMultiplier);
        out.push('• מגן שוחד 💰 (' + r.name + '): שולם ' + fmtNum(r.bribePaid) + ' לקופה → מגן עד ' + fmtNum(shieldTot) + ' (' + sr.bribe.shieldMultiplier + '×), נחסמו בפועל ' + fmtNum(r.bribeBlocked || 0) + '.');
      });
    }

    if (calc.snitchActive && Array.isArray(calc.snitchEvents) && calc.snitchEvents.length > 0) {
      calc.snitchEvents.forEach(function (ev) {
        const emU = EMOJI_MAP[ev.emoji] ? EMOJI_MAP[ev.emoji].unicode : ev.emoji;
        if (ev.hit) {
          out.push('• הלשנה מוצלחת 🕵️: ' + ev.snitcherName + ' שילם עמלה ' + fmtNum(ev.fee) + '- לקופה וניחש ' + ev.targetName + ' = ' + emU + ' ← גנב +' + fmtNum(ev.amount) + '.');
        } else {
          out.push('• הלשנה שגויה 🕵️: ' + ev.snitcherName + ' ניחש ' + ev.targetName + ' = ' + emU + ' וטעה (עמלה ' + fmtNum(ev.fee) + '- לקופה).');
        }
      });
    }

    // 6. Prize Bank flow
    if (rules.enablePrizeBank && typeof calc.prizeBankAfter === 'number') {
      const parts = [fmtNum(calc.prizeBankBefore)];
      if (calc.roundBankAdded > 0) parts.push('+' + fmtNum(calc.roundBankAdded) + ' קנסות/עמלות');
      if (calc.prizeBankPaid > 0) parts.push('-' + fmtNum(calc.prizeBankPaid) + ' זכייה בממוצע');
      if (calc.impPotTaken > 0) parts.push('-' + fmtNum(calc.impPotTaken) + ' אימפוסטר');
      out.push('• תנועת קופה 🏦: ' + parts.join(' ') + ' = ' + fmtNum(calc.prizeBankAfter) + '.');
    }

    return out;
  }

  Scorer.buildHebrewWhatsAppMessage = function (state, calc) {
    const t = Scorer.normalizeTemplates(state.settings.templates);
    const rules = Scorer.getActiveRules(state);
    const sr = Scorer.getSpecialSettings(state);
    const EMOJI_MAP = Scorer.EMOJI_MAP;
    const fmtList = Scorer.formatHebrewList;
    const fill = Scorer.fillTemplate;
    const fmtNum = function (n) { return Number(n).toLocaleString('en-US'); };

    const records = Array.isArray(calc.records) ? calc.records : [];
    const active = records.filter(function (r) { return !r.absent; });
    const absent = records.filter(function (r) { return r.absent; });
    const activeNonImp = active.filter(function (r) { return !r.isImp; });
    const impRec = active.find(function (r) { return r.isImp; }) || null;
    const specialId = calc.specialId || 'none';
    const specialMeta = Scorer.SPECIAL_ROUNDS[specialId] || Scorer.SPECIAL_ROUNDS.none;
    const isExtreme = specialId === 'extreme';
    const isHunters = specialId === 'hunters';
    const isBribe = specialId === 'bribe';

    const weekdayMeta = (typeof calc.weekday === 'number' && Scorer.WEEKDAYS[calc.weekday])
      ? Scorer.WEEKDAYS[calc.weekday] : null;

    let impTieNames = Array.isArray(calc.impTieNames) ? calc.impTieNames : [];

    const lines = [];
    lines.push(t.header || '*תוצאות:*');
    if (state.settings.waIncludeRoundHeader) {
      const wdStr = weekdayMeta ? ('יום ' + weekdayMeta.he + ' · ') : '';
      lines.push(wdStr + 'יום ' + calc.day + ' (' + calc.slot + ') — סיבוב ' + calc.roundNumber);
    }
    if (specialId !== 'none') {
      lines.push('ספיישל: ' + specialMeta.icon + ' *' + specialMeta.he + '*');
    }
    lines.push('');

    // Imposter section
    if (impRec) {
      lines.push('אימפוסטר 🗡️: ' + impRec.name);
      if (isHunters && calc.impCaught && Array.isArray(calc.hunterNames) && calc.hunterNames.length > 0) {
        lines.push(fill(t.hunterCatch, {
          hunters: fmtList(calc.hunterNames),
          imp: impRec.name,
          reward: fmtNum(sr.hunters.reward),
          fine: fmtNum(sr.hunters.impFine)
        }));
      }
      if (isExtreme) {
        lines.push('⛰️ אקסטרים: האימפוסטר קיבל +' + fmtNum(sr.extreme.impBonus) + '!');
      }
      if (impTieNames.length > 0 && !(isExtreme && sr.extreme.cancelImpTiePenalty)) {
        lines.push(fill(t.impTie, { names: fmtList(impTieNames), penalty: fmtNum(rules.impTiePenalty) }));
      }
      const effProxRange = specialId === 'extraLarge' ? sr.extraLarge.impProximityRange
        : (specialId === 'extraSmall' ? sr.extraSmall.impProximityRange : rules.impProximityRange);
      const proxVictims = (effProxRange > 0 && !(isExtreme && sr.extreme.cancelImpProx))
        ? activeNonImp.filter(function (r) { return Math.abs(impRec.number - r.number) <= effProxRange; }).map(function (r) { return r.name; })
        : [];
      if (proxVictims.length > 0) {
        lines.push(fill(t.impProx, { names: fmtList(proxVictims), imp: impRec.name, penalty: fmtNum(rules.impProximityPenalty) }));
      }
      if (typeof calc.impPotTaken === 'number' && calc.impPotTaken > 0) {
        lines.push('💸 האימפוסטר גנב מהקופה: +' + fmtNum(calc.impPotTaken));
      }
    } else {
      lines.push('אימפוסטר 🗡️: אין!' + (calc.N === 1 && rules.noImpOnSinglePlayer ? ' (שחקן אחד בלבד)' : ''));
      if (impTieNames.length > 0 && !(isExtreme && sr.extreme.cancelImpTiePenalty)) {
        lines.push(fill(t.impTie, { names: fmtList(impTieNames), penalty: fmtNum(rules.impTiePenalty) }));
      }
    }
    lines.push('');

    // Sum & Remainder
    lines.push('- סכום 🧮: ' + calc.S);
    lines.push('- שארית 🥮: ' + calc.rem);
    const remWinners = active
      .filter(function (r) { return r.remainder === calc.rem; })
      .map(function (r) { return r.isImp ? r.name + ' (אימפוסטר - מתאפס)' : r.name; });
    lines.push('לכן צדקו: ' + (remWinners.length > 0 ? fmtList(remWinners) : 'אף אחד') + '!');
    lines.push('');

    // Average
    lines.push('- ממוצע 📊: ' + calc.A);
    if (active.length === 0) {
      lines.push('לכן הכי קרוב: אף אחד!');
    } else {
      const dists = active.map(function (r) { return typeof r.dist === 'number' ? r.dist : Math.abs(r.number - calc.A); });
      const minDist = Math.min.apply(null, dists);
      const closestActive = active.filter(function (r) {
        return (typeof r.dist === 'number' ? r.dist : Math.abs(r.number - calc.A)) === minDist;
      });

      if (isExtreme) {
        lines.push('⛰️ אקסטרים — הכי קרובים לממוצע הפסידו ' + fmtNum(sr.extreme.closestPenalty) + '-: ' +
          fmtList(closestActive.map(function (r) { return r.name; })) + '!');
      } else if (closestActive.length === 1 && !closestActive[0].isImp) {
        lines.push('לכן הכי קרוב: ' + closestActive[0].name + '!');
      } else if (closestActive.length >= 2) {
        lines.push('תיקו על הכי קרוב (' + fmtNum(rules.avgTiePenalty) + '-): ' + fmtList(closestActive.map(function (r) { return r.name; })) + '!');
      } else if (closestActive.length === 1 && closestActive[0].isImp) {
        lines.push('לכן הכי קרוב: ' + closestActive[0].name + '! (אימפוסטר — מתאפס)');
      }
    }

    // Prize Bank
    if (!isExtreme) {
      const impWonBank = Boolean(
        calc.bankPayoutIncludesImp ||
        (impRec && Array.isArray(calc.bankPayoutWinners) && calc.bankPayoutWinners.includes(impRec.name))
      );
      if (calc.bankPayoutType === 'exact' && calc.prizeBankPaid > 0) {
        const resetSuffix = impWonBank ? ' — אימפוסטר מתאפס והקופה התרוקנה' : '';
        lines.push('בול בממוצע! ' + fmtList(calc.bankPayoutWinners) + ' לקח את כל הקופה (+' + calc.prizeBankPaid + resetSuffix + ')! 🏦');
      } else if (calc.bankPayoutType === 'near' && calc.prizeBankPaid > 0) {
        const resetSuffix = impWonBank ? ' — אימפוסטר מתאפס' : '';
        lines.push('קרוב לממוצע! ' + fmtList(calc.bankPayoutWinners) + ' לקח חצי מהקופה (+' + calc.prizeBankPaid + resetSuffix + ')! 🏦');
      }
    }
    if (rules.enablePrizeBank && state.settings.waIncludeBank && typeof calc.prizeBankAfter === 'number') {
      lines.push('- קופה 🏦: ' + calc.prizeBankAfter);
    }
    lines.push('');

    // Emoji Collisions & Battles
    lines.push('- התנגשויות באימוג\'ים 😈:');
    const eventLines = [];

    const bankGroups = {};
    active.forEach(function (r) {
      const em = EMOJI_MAP[r.emoji];
      if (em && em.group === 'bank') {
        if (!bankGroups[r.emoji]) bankGroups[r.emoji] = [];
        bankGroups[r.emoji].push(r);
      }
    });
    ['clouds', 'hat', 'skull', 'fire'].forEach(function (id) {
      const group = bankGroups[id] || [];
      if (group.length >= 2) {
        const em = EMOJI_MAP[id];
        eventLines.push(fill(t[id], { names: fmtList(group.map(function (r) { return r.name; })), emoji: em.unicode }));
      }
    });

    const rpsActive = active.filter(function (r) { return EMOJI_MAP[r.emoji] && EMOJI_MAP[r.emoji].group === 'rps'; });
    const rpsSymbols = Array.from(new Set(rpsActive.map(function (r) { return r.emoji; })));
    if (rpsSymbols.length === 3) {
      eventLines.push(fill(t.rpsTriangle, {
        names: fmtList(rpsActive.map(function (r) { return r.name; })),
        penalty: fmtNum(rules.rpsTrianglePenalty)
      }));
    } else if (rpsSymbols.length === 2) {
      const hasRock = rpsSymbols.includes('rock');
      const hasPaper = rpsSymbols.includes('paper');
      const hasScissors = rpsSymbols.includes('scissors');
      let winSym = null, tplKey = null;
      if (hasRock && hasScissors) { winSym = 'rock'; tplKey = 'rpsRockScissors'; }
      else if (hasScissors && hasPaper) { winSym = 'scissors'; tplKey = 'rpsScissorsPaper'; }
      else if (hasPaper && hasRock) { winSym = 'paper'; tplKey = 'rpsPaperRock'; }

      if (winSym && tplKey) {
        const winners = rpsActive.filter(function (r) { return r.emoji === winSym; }).map(function (r) { return r.name; });
        const losers = rpsActive.filter(function (r) { return r.emoji !== winSym; }).map(function (r) { return r.name; });
        eventLines.push(fill(t[tplKey], { winners: fmtList(winners), losers: fmtList(losers) }));
      }
    }

    const actualSteal = Math.min(rules.magnetStealAmount, rules.bankSoloBonus);
    const magnetActive = active.filter(function (r) { return EMOJI_MAP[r.emoji] && EMOJI_MAP[r.emoji].group === 'magnet'; });
    if (magnetActive.length >= 2) {
      eventLines.push(fill(t.magnetCollision, {
        names: fmtList(magnetActive.map(function (r) { return r.name; })),
        penalty: fmtNum(rules.magnetCollisionPenalty)
      }));
    } else if (magnetActive.length === 1) {
      const holder = magnetActive[0];
      const bankSoloAll = active.filter(function (r) {
        return EMOJI_MAP[r.emoji] && EMOJI_MAP[r.emoji].group === 'bank' && (bankGroups[r.emoji] || []).length === 1;
      });
      if (bankSoloAll.length > 0) {
        let line = fill(t.magnetSteal, {
          winner: holder.name,
          targets: fmtList(bankSoloAll.map(function (r) { return r.name; })),
          amount: actualSteal * bankSoloAll.length,
          stealEach: actualSteal
        });
        if (holder.isImp) line += ' (אימפוסטר — מתאפס)';
        eventLines.push(line);
      } else {
        let line = fill(t.magnetMiss, {
          names: holder.name,
          penalty: fmtNum(rules.magnetMissPenalty)
        });
        if (holder.isImp) line += ' (אימפוסטר — מתאפס)';
        eventLines.push(line);
      }
    }

    if (isBribe && Array.isArray(calc.bribeCollisionEvents) && calc.bribeCollisionEvents.length > 0) {
      calc.bribeCollisionEvents.forEach(function (ev) {
        const emU = EMOJI_MAP[ev.emoji] ? EMOJI_MAP[ev.emoji].unicode : ev.emoji;
        eventLines.push('💰 שוחד בהתנגשות ' + emU + ': ' + ev.winner + ' נתן יותר (' + fmtNum(ev.winnerBribe) + ') וניצל! ' + fmtList(ev.losers) + ' הפסידו.');
      });
    }

    if (eventLines.length > 0) eventLines.forEach(function (l) { lines.push(l); });
    else lines.push('אין!');

    // Bribe Summary
    if (isBribe) {
      const bribers = active.filter(function (r) { return r.bribePaid > 0; });
      if (bribers.length > 0) {
        lines.push('');
        lines.push('- שוחד 💰:');
        bribers.forEach(function (r) {
          let ln = '• ' + r.name + ' שילם ' + fmtNum(r.bribePaid);
          if (r.bribeBlocked > 0) ln += ' (נחסמו ' + fmtNum(r.bribeBlocked) + ' הפסדים)';
          lines.push(ln);
        });
      }
    }

    // Snitching Summary
    if (calc.snitchActive && Array.isArray(calc.snitchEvents) && calc.snitchEvents.length > 0) {
      lines.push('');
      lines.push('- הלשנות 🕵️:');
      const hits = calc.snitchEvents.filter(function (ev) { return ev.hit; });
      const misses = calc.snitchEvents.filter(function (ev) { return !ev.hit; });

      // Group hits sharing the same target + emoji
      const hitGroups = [];
      const hitGroupMap = {};
      hits.forEach(function (ev) {
        const key = (ev.targetId || ev.targetName) + '|' + ev.emoji;
        if (!hitGroupMap[key]) {
          hitGroupMap[key] = {
            targetName: ev.targetName,
            emoji: ev.emoji,
            snitchers: [],
            totalAmount: 0
          };
          hitGroups.push(hitGroupMap[key]);
        }
        hitGroupMap[key].snitchers.push(ev.snitcherName);
        hitGroupMap[key].totalAmount += (ev.amount || 0);
      });

      hitGroups.forEach(function (grp) {
        const emU = EMOJI_MAP[grp.emoji] ? EMOJI_MAP[grp.emoji].unicode : grp.emoji;
        let line = fill(t.snitchHit, {
          snitcher: fmtList(grp.snitchers),
          names: fmtList(grp.snitchers),
          target: grp.targetName,
          emoji: emU,
          amount: fmtNum(grp.totalAmount)
        });
        if (grp.snitchers.length > 1) {
          line = line.replace('הלשין בהצלחה', 'הלשינו בהצלחה');
        }
        lines.push(line);
      });

      // Group all missed snitches into one concise line (unless user set a custom per-target template)
      if (misses.length > 0) {
        const isPerEventMissTpl = t.snitchMiss.includes('{target}') || t.snitchMiss.includes('{snitcher}');
        if (isPerEventMissTpl) {
          misses.forEach(function (ev) {
            const emU = EMOJI_MAP[ev.emoji] ? EMOJI_MAP[ev.emoji].unicode : ev.emoji;
            lines.push(fill(t.snitchMiss, {
              snitcher: ev.snitcherName,
              names: ev.snitcherName,
              target: ev.targetName,
              emoji: emU,
              fee: fmtNum(ev.fee),
              totalFee: fmtNum(ev.fee)
            }));
          });
        } else {
          const missNames = misses.map(function (ev) { return ev.snitcherName; });
          const totalFee = misses.reduce(function (sum, ev) { return sum + (ev.fee || 0); }, 0);
          let line = fill(t.snitchMiss, {
            names: fmtList(missNames),
            totalFee: fmtNum(totalFee),
            fee: fmtNum(totalFee),
            count: misses.length
          });
          if (misses.length === 1) {
            line = line.replace('הלשינו וטעו', 'הלשין וטעה');
          }
          lines.push(line);
        }
      }
    }

    lines.push('');

    // Absent players
    lines.push('נעדרים 🪦:');
    if (absent.length === 0) {
      lines.push('אין!');
    } else {
      lines.push(fmtList(absent.map(function (r) { return r.name; })) + ' (' + rules.absentPenalty + '-)');
    }

    // Optional updated standings
    if (state.settings.waIncludeScores) {
      lines.push('');
      lines.push('*ניקוד מעודכן 🏆:*');
      const sorted = records.slice().sort(function (a, b) { return b.newScore - a.newScore; });
      sorted.forEach(function (r) {
        const dStr = r.delta > 0 ? '+' + r.delta : String(r.delta);
        lines.push('• ' + r.name + ': *' + r.newScore + '* (' + dStr + ')');
      });
    }

    // Optional detailed special interactions & numbers breakdown (at very end, collapsed behind WhatsApp "Read more")
    if (state.settings.waIncludeInteractions) {
      lines.push('');
      lines.push('\u200F'.repeat(4000));
      lines.push('');
      buildSpecialInteractionsLines(state, calc).forEach(function (ln) {
        lines.push(ln);
      });
    }

    return lines.join('\n');
  };

  Scorer.buildDetailedSummary = function (calc) {
    const EMOJI_MAP = Scorer.EMOJI_MAP;
    const remDiv = calc.remDivisor || 3;
    const wd = (typeof calc.weekday === 'number' && Scorer.WEEKDAYS[calc.weekday])
      ? Scorer.WEEKDAYS[calc.weekday].shortEn + ' ' : '';
    const sp = (calc.specialId && calc.specialId !== 'none' && calc.specialLabel) ? (' | ' + calc.specialLabel) : '';
    const lines = [];
    lines.push('*Day ' + calc.day + ' (' + wd + calc.slot + ') — Round ' + calc.roundNumber + sp + '*');
    lines.push('S = ' + calc.S + ' | S%' + remDiv + ' = ' + calc.rem + ' | A = ' + calc.A);
    if (typeof calc.prizeBankAfter === 'number') {
      const impPotStr = calc.impPotTaken > 0 ? (', -' + calc.impPotTaken + ' imp') : '';
      lines.push('Prize Bank: ' + calc.prizeBankBefore + ' (+' + calc.roundBankAdded + ', -' + calc.prizeBankPaid + impPotStr + ') → *' + calc.prizeBankAfter + '*');
    }
    lines.push('');
    calc.records.forEach(function (r) {
      const impTag = r.isImp ? ' [IMP]' : '';
      const choice = r.absent ? 'Absent' : (r.number + ' | r=' + r.remainder + ' | ' + (EMOJI_MAP[r.emoji] ? EMOJI_MAP[r.emoji].unicode : r.emoji));
      const dStr = r.delta > 0 ? '+' + r.delta : String(r.delta);
      lines.push('• *' + r.name + '*' + impTag + ': ' + choice);
      lines.push('  ' + r.oldScore + ' → *' + r.newScore + '* (' + dStr + ') [' + r.notes.join(', ') + ']');
    });
    lines.push('');
    lines.push('_' + calc.impMathText + '_');
    return lines.join('\n');
  };
})(window);
