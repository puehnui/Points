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
          const absPen = typeof r.absentPenaltyApplied === 'number' ? r.absentPenaltyApplied : Scorer.computeAbsentPenalty(r.oldScore, rules);
          const depForf = r.depositForfeited ? (' + הפסד פיקדון ' + fmtNum(r.depositForfeited.amount)) : '';
          out.push('  - ' + r.name + ': נעדר (' + fmtNum(absPen) + '- לקופה' + depForf + ') ← ' + fmtNum(r.oldScore) + ' → ' + fmtNum(r.newScore));
          return;
        }
        const emU = EMOJI_MAP[r.emoji] ? EMOJI_MAP[r.emoji].unicode : r.emoji;
        const dist = typeof r.dist === 'number' ? r.dist : Math.abs(r.number - calc.A);
        const impTag = r.isImp ? ' [אימפוסטר]' : '';
        const bribeTag = r.bribePaid > 0 ? (' | שוחד ' + fmtNum(r.bribePaid)) : '';
        const depTag = r.depositPlaced > 0 ? (' | פיקדון ' + fmtNum(r.depositPlaced) + ' ל-' + r.depositTerm) : '';
        const dStr = r.delta > 0 ? ('+' + fmtNum(r.delta)) : fmtNum(r.delta);
        out.push('  - ' + r.name + impTag + ': מספר ' + r.number + ' (מרחק ' + dist + '), שארית ' + r.remainder + ', ' + emU + depTag + bribeTag + ' ← ' + fmtNum(r.oldScore) + ' → ' + fmtNum(r.newScore) + ' (' + dStr + ')');
      });
    } else if (records.length > 0) {
      out.push('• כל השחקנים נעדרו (10% מהניקוד, מינימום ' + fmtNum(rules.absentPenaltyMin) + ' ומקסימום ' + fmtNum(rules.absentPenaltyMax) + ').');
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
        out.push('• קופה — קרוב לממוצע (מרחק ≤' + effNearRange + '): ' + fmtList(calc.bankPayoutWinners) + (calc.prizeBankPaid > 0 ? (' ' + wonVerb + ' ב-' + rules.nearAvgPotPercent + '% מהקופה (' + fmtNum(calc.prizeBankPaid) + (calc.bankPayoutWinners.length > 1 ? ', ' + fmtNum(share) + ' לכל אחד' : '') + ').') : ' (הקופה הייתה 0).'));
      }
    } else if (rules.noBankPayoutOnSinglePlayer && active.length === 1 && !isExtreme) {
      out.push('• סבב שחקן יחיד: אין זכיות מהקופה (בול/קרוב לממוצע).');
    }
    if (Array.isArray(calc.doubleTieCappedNames) && calc.doubleTieCappedNames.length > 0) {
      out.push('• תקרת התנגשות כפולה (תיקו ממוצע + תיקו אימפוסטר): ' + fmtList(calc.doubleTieCappedNames) + ' שילמו מקסימום ' + fmtNum(rules.doubleTiePenaltyCap) + '- סה"כ.');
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
        if (r.magnetCollisionType === 'div') return r.name + ' (÷' + rules.magnetCollisionDivisor + ', ' + fmtNum(r.divisionLoss) + '-)';
        return r.name + ' (' + fmtNum(rules.magnetCollisionPenalty) + '-)';
      });
      out.push('• התנגשות מגנטים 🧲: ' + fmtList(desc) + '.');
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
        const winGain = typeof calc.rpsWinGain === 'number' ? calc.rpsWinGain
          : Math.ceil((losers.reduce(function (s, r) { return s + Math.max(0, r.workingScore !== undefined ? r.workingScore : r.oldScore); }, 0) / losers.length) * rules.rpsScoreMultiplier);
        const loseAmt = typeof calc.rpsLoseAmt === 'number' ? calc.rpsLoseAmt
          : Math.ceil((winners.reduce(function (s, r) { return s + Math.max(0, r.workingScore !== undefined ? r.workingScore : r.oldScore); }, 0) / winners.length) * rules.rpsScoreMultiplier);
        out.push('• קרב אבן-נייר-מספריים (חצי מממוצע הצד השני): ' + fmtList(winners.map(function (r) { return r.name + ' ' + EMOJI_MAP[r.emoji].unicode; })) + ' (+' + fmtNum(winGain) + ') ניצחו את ' + fmtList(losers.map(function (r) { return r.name + ' ' + EMOJI_MAP[r.emoji].unicode; })) + ' (' + fmtNum(loseAmt) + '-).');
      }
    } else if (rpsSymbols.length === 3) {
      out.push('• משולש אבן-נייר-מספריים: ' + fmtList(rpsActive.map(function (r) { return r.name + ' ' + EMOJI_MAP[r.emoji].unicode; })) + ' הפסידו ' + fmtNum(rules.rpsTrianglePenalty) + '- כל אחד.');
    }

    // 4b. Deposits, Birthday Bonus & Trophies
    if (Array.isArray(calc.depositEvents) && calc.depositEvents.length > 0) {
      calc.depositEvents.forEach(function (ev) {
        if (ev.type === 'mature') {
          out.push('• פירעון פיקדון 💸: ' + ev.playerName + ' קיבל +' + fmtNum(ev.payout) + ' מהבנק (הפקיד ' + fmtNum(ev.amount) + ' ל-' + ev.term + ' סבבים).');
        } else if (ev.type === 'bankrupt') {
          out.push('• פשיטת רגל בבנק 💸: ' + ev.playerName + ' לא קיבל החזר על הפיקדון (' + fmtNum(ev.payout) + ' נדרש) — הכסף נשאר בבנק.');
        } else if (ev.type === 'forfeit') {
          out.push('• הפסד פיקדון (נעדר) 💸: ' + ev.playerName + ' הפסיד פיקדון של ' + fmtNum(ev.amount) + ' לבנק.');
        } else if (ev.type === 'place') {
          out.push('• הפקדה חדשה 💸: ' + ev.playerName + ' הפקיד ' + fmtNum(ev.amount) + ' ל-' + ev.term + ' סבבים (החזר צפוי ' + fmtNum(ev.payout) + ').');
        }
      });
    }
    if (Array.isArray(calc.birthdayEvents) && calc.birthdayEvents.length > 0) {
      calc.birthdayEvents.forEach(function (ev) {
        out.push('• מזל טוב 🥳: ' + ev.playerName + ' סיים ב-' + fmtNum(ev.triggerScore) + ' וקיבל +' + fmtNum(ev.amount) + ' מהבנק' + (ev.capped ? ' (הוגבל לקופה)' : '') + '.');
      });
    }
    if (Array.isArray(calc.trophyEvents) && calc.trophyEvents.length > 0) {
      calc.trophyEvents.forEach(function (ev) {
        out.push('• גביע אוטומטי 🏆: ' + ev.playerName + ' קנה ' + (ev.bought > 1 ? (ev.bought + ' גביעים ') : 'גביע ') + 'ב-' + fmtNum(ev.spent) + ' (סה"כ ' + ev.newTrophies + ', הבא ב-' + fmtNum(ev.nextCost) + ').');
      });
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
      if (calc.depositPayoutTotal > 0) parts.push('-' + fmtNum(calc.depositPayoutTotal) + ' פירעון פיקדונות');
      if (calc.roundBankAdded > 0) parts.push('+' + fmtNum(calc.roundBankAdded) + ' קנסות/הפקדות (חלוקות ' + rules.divisionBankSharePct + '%)');
      if (calc.prizeBankPaid > 0) parts.push('-' + fmtNum(calc.prizeBankPaid) + ' זכייה בממוצע');
      if (calc.impPotTaken > 0) parts.push('-' + fmtNum(calc.impPotTaken) + ' אימפוסטר');
      if (calc.birthdayBankPaid > 0) parts.push('-' + fmtNum(calc.birthdayBankPaid) + ' מתנות יומולדת');
      out.push('• תנועת קופה 🏦: ' + parts.join(' ') + ' = ' + fmtNum(calc.prizeBankAfter) + '.');
    }

    // 7. Complete per-player point-by-point audit (explains every single point gained, lost, capped, blocked, or NOT awarded)
    if (records.length > 0) {
      out.push('');
      out.push('פירוט חשבון מלא לכל שחקן (למה כל נקודה התקבלה/ירדה/לא התקבלה) 📋:');
      const closestIds = new Set();
      if (active.length > 0) {
        const minD = Math.min.apply(null, active.map(function (x) { return typeof x.dist === 'number' ? x.dist : Math.abs(x.number - calc.A); }));
        active.forEach(function (x) {
          const d = typeof x.dist === 'number' ? x.dist : Math.abs(x.number - calc.A);
          if (d === minD) closestIds.add(x.id);
        });
      }
      const impTieNameSet = new Set(Array.isArray(calc.impTieNames) ? calc.impTieNames : []);
      const snitchHitsBySnitcher = {};
      const snitchMissBySnitcher = {};
      const snitchHitsByTarget = {};
      if (Array.isArray(calc.snitchEvents)) {
        calc.snitchEvents.forEach(function (ev) {
          if (ev.hit) {
            if (!snitchHitsBySnitcher[ev.snitcherId]) snitchHitsBySnitcher[ev.snitcherId] = [];
            snitchHitsBySnitcher[ev.snitcherId].push(ev);
            if (!snitchHitsByTarget[ev.targetId]) snitchHitsByTarget[ev.targetId] = [];
            snitchHitsByTarget[ev.targetId].push(ev);
          } else {
            if (!snitchMissBySnitcher[ev.snitcherId]) snitchMissBySnitcher[ev.snitcherId] = [];
            snitchMissBySnitcher[ev.snitcherId].push(ev);
          }
        });
      }

      records.forEach(function (r) {
        const dStr = r.delta > 0 ? ('+' + fmtNum(r.delta)) : fmtNum(r.delta);
        const headerTag = r.absent ? ' [נעדר]' : (r.isImp ? ' [אימפוסטר 🗡️]' : '');
        out.push('*' + r.name + '*' + headerTag + ' (' + fmtNum(r.oldScore) + ' → ' + fmtNum(r.newScore) + ', ' + dStr + '):');

        if (r.absent) {
          const absPen = typeof r.absentPenaltyApplied === 'number' ? r.absentPenaltyApplied : Scorer.computeAbsentPenalty(r.oldScore, rules);
          const rawPctLoss = r.oldScore > 0 ? (r.oldScore - Math.ceil(r.oldScore * (1 - rules.absentPenaltyPct / 100))) : 0;
          let reason = rules.absentPenaltyPct + '% מ-' + fmtNum(r.oldScore) + ' = ' + fmtNum(rawPctLoss);
          if (rawPctLoss < rules.absentPenaltyMin) reason += ' < מינימום ' + fmtNum(rules.absentPenaltyMin) + ' ← קנס ' + fmtNum(absPen) + '-';
          else if (rawPctLoss > rules.absentPenaltyMax) reason += ' > מקסימום ' + fmtNum(rules.absentPenaltyMax) + ' ← קנס ' + fmtNum(absPen) + '-';
          else reason += ' (עיגול למעלה של הניקוד שנותר) ← קנס ' + fmtNum(absPen) + '-';
          out.push('  • קנס היעדרות: ' + reason + (r.newScore === 0 && !rules.allowNegativeScores && r.oldScore < absPen ? ' (נעצר ברצפת 0, לקופה נכנסו ' + fmtNum(r.bankContrib) + ')' : '') + '.');
          if (r.depositForfeited) {
            out.push('  • הפסד פיקדון: הפיקדון הפעיל (' + fmtNum(r.depositForfeited.amount) + ', החזר צפוי ' + fmtNum(r.depositForfeited.payout) + ') בוטל ונשאר בבנק עקב היעדרות.');
          }
          if (r.newScore > 0 && r.newScore % 1000 === 0 && rules.enableBirthdayBonus) {
            out.push('  • ללא מתנת יומולדת 000: שחקן נעדר אינו זכאי למענק.');
          }
          return;
        }

        const steps = [];

        // A. Pre-round Deposit maturation / bankruptcy / new deposit / bribe / snitch fee
        if (r.depositMaturedPaid > 0) {
          steps.push('פירעון פיקדון לפני החישובים: +' + fmtNum(r.depositMaturedPaid) + ' (יתרה ' + fmtNum(r.oldScore + r.depositMaturedPaid) + ')');
        } else if (r.depositBankrupted) {
          steps.push('פירעון פיקדון בוטל (0+): פשיטת רגל בבנק (נדרש ' + fmtNum(calc.depositTotalOwed) + ', היה בקופה ' + fmtNum(calc.prizeBankBefore) + ')');
        }
        if (r.depositPlaced > 0) {
          steps.push('הפקדה חדשה מראש: ' + fmtNum(r.depositPlaced) + '- ל-' + r.depositTerm + ' סבבים (החזר צפוי ' + fmtNum(r.nextDeposit ? r.nextDeposit.payout : 0) + ', מוגן מחלוקות)');
        } else if (r.nextDeposit) {
          steps.push('פיקדון קיים פעיל: ' + fmtNum(r.nextDeposit.amount) + ' → ' + fmtNum(r.nextDeposit.payout) + ' (נותרו ' + r.nextDeposit.roundsRemaining + ' סבבים)');
        }
        if (r.bribePaid > 0) {
          steps.push('שוחד מראש לקופה: ' + fmtNum(r.bribePaid) + '- (מגן עד ' + fmtNum(r.bribeShieldTotal || 0) + ')');
        }
        if (r.snitchFeePaid > 0) {
          steps.push('עמלת הלשנה לקופה: ' + fmtNum(r.snitchFeePaid) + '-');
        }

        // B. If Impostor, explain pre-reset + reset base + Imp payout separately
        if (r.isImp) {
          if (Array.isArray(r.preResetNotes) && r.preResetNotes.length > 0) {
            steps.push('חישוב טרום-איפוס (' + r.preResetNotes.join(', ') + ') ← בוטל ואופס כי נבחר לאימפוסטר (השפעותיו על אחרים ועל הקופה נשמרות)');
          } else {
            steps.push('נבחר לאימפוסטר ← התאפס לפני תגמול אימפוסטר');
          }
          const postDepBase = r.oldScore + (r.depositMaturedPaid || 0) - (r.depositPlaced || 0);
          const nonRefBribe = (isBribe && sr.bribe.nonRefundableForImp) ? (r.bribePaid || 0) : 0;
          const resetBase = postDepBase - nonRefBribe - (r.snitchFeePaid || 0);
          if (r.depositPlaced > 0 || nonRefBribe > 0 || r.snitchFeePaid > 0) {
            steps.push('בסיס איפוס: ' + fmtNum(resetBase) + ' (הפקדות/שוחד/עמלת הלשנה ששולמו מראש אינם מוחזרים באיפוס)');
          }
          if (isHunters && calc.impCaught) {
            steps.push('נתפס ע"י הציידים: קנס כלא ' + fmtNum(sr.hunters.impFine) + '- לקופה' + (sr.hunters.jailCancelsImpPayout ? ' + ביטול תגמול פסיבי' : (' + תגמול פסיבי +' + fmtNum(r.bonuses || 0))));
          } else if (isExtreme) {
            steps.push('בונוס אקסטרים לאימפוסטר: +' + fmtNum(r.bonuses || 0));
          } else {
            const actualPay = r.bonuses || 0;
            const rawPay = typeof calc.impPassiveRaw === 'number' ? calc.impPassiveRaw : actualPay;
            let payDesc = 'תגמול פסיבי לאימפוסטר: +' + fmtNum(actualPay);
            if (actualPay < rawPay) payDesc += ' (הממוצע היה ' + fmtNum(rawPay) + ' אך הוגבל למה שנשאר בקופה)';
            else if (calc.impPotTaken > 0) payDesc += ' (נגנב מהקופה)';
            steps.push(payDesc);
          }
        } else {
          // Non-Impostor full point-by-point audit
          // 1. Remainder
          if (r.remainder === calc.rem) {
            steps.push('שארית (' + calc.rem + '): ניחש נכון ← +' + fmtNum(Math.ceil(calc.S * effRemMult)));
          } else {
            steps.push('שארית: לא קיבל (ניחש ' + r.remainder + ', בפועל ' + calc.rem + ')');
          }

          // 2. Average & Imp Ties
          const isClosest = closestIds.has(r.id);
          const gotImpTie = impTieNameSet.has(r.name) && !(isExtreme && sr.extreme.cancelImpTiePenalty);
          if (isExtreme) {
            if (isClosest) steps.push('אקסטרים (הכי קרוב לממוצע ' + calc.A + '): ' + fmtNum(sr.extreme.closestPenalty) + '-');
            else steps.push('אקסטרים: לא הכי קרוב לממוצע (מרחק ' + r.dist + ') ← ללא קנס ממוצע');
          } else if (r.doubleTieCapped) {
            steps.push('תיקו ממוצע + תיקו אימפוסטר: קנס מאוחד ' + fmtNum(rules.doubleTiePenaltyCap) + '- בלבד (תקרת התנגשות כפולה במקום ' + fmtNum(rules.avgTiePenalty + rules.impTiePenalty) + '-)');
          } else {
            if (isClosest && closestIds.size === 1) {
              steps.push('הכי קרוב לממוצע (' + calc.A + ', מרחק ' + r.dist + '): +' + fmtNum(Math.ceil(calc.A * effAvgMult)));
            } else if (isClosest && closestIds.size >= 2) {
              steps.push('תיקו על הכי קרוב לממוצע (מרחק ' + r.dist + '): ' + fmtNum(rules.avgTiePenalty) + '- (אין בונוס ממוצע)');
            }
            if (gotImpTie) {
              steps.push('תיקו על הכי רחוק מהממוצע: ' + fmtNum(rules.impTiePenalty) + '-');
            }
          }

          // 3. Imp Proximity
          if (impRec && effProxRange > 0 && !(isExtreme && sr.extreme.cancelImpProx)) {
            const diff = Math.abs(impRec.number - r.number);
            if (diff <= effProxRange) {
              steps.push('קרבת אימפוסטר (הפרש ' + diff + ' ≤ ±' + effProxRange + ' מ-' + impRec.number + '): ' + fmtNum(rules.impProximityPenalty) + '-');
            }
          }

          // 4. Emoji
          const em = EMOJI_MAP[r.emoji];
          if (isHunters && hunterNameSet.has(r.name)) {
            steps.push('ציידים (' + em.unicode + ' כמו האימפוסטר): +' + fmtNum(sr.hunters.reward) + ' (ניצל מההתנגשות)');
          } else if (em.group === 'bank') {
            if ((bankGroups[r.emoji] || []).length === 1) {
              if (magnetActive.length === 1) {
                steps.push('בנק יחיד ' + em.unicode + ': +' + fmtNum(Math.max(0, rules.bankSoloBonus - actualSteal)) + ' (' + fmtNum(rules.bankSoloBonus) + ' פחות ' + fmtNum(actualSteal) + ' שנגנבו ע"י המגנט)');
              } else {
                steps.push('בנק יחיד ' + em.unicode + ': +' + fmtNum(rules.bankSoloBonus));
              }
            } else if (r.halved) {
              steps.push('התנגשות ' + em.unicode + ': חלוקה ב-2 מ-' + fmtNum(r.afterPen !== undefined ? r.afterPen : r.workingScore) + ' ← ' + fmtNum(r.postPenaltyScore) + ' (הפסד ' + fmtNum(r.divisionLoss || 0) + '-, מתוכו ' + rules.divisionBankSharePct + '% = ' + fmtNum(r.divisionBankGain || 0) + ' לבנק)');
            } else {
              steps.push('התנגשות ' + em.unicode + ': ניצל בזכות השוחד הגבוה ביותר (ללא חלוקה וללא בונוס +' + fmtNum(rules.bankSoloBonus) + ')');
            }
          } else if (em.group === 'rps') {
            if (rpsSymbols.length === 3) {
              steps.push('משולש אבן-שוק (' + em.unicode + '): ' + fmtNum(rules.rpsTrianglePenalty) + '-');
            } else if (rpsSymbols.length === 1) {
              steps.push('אבן-שוק סמל יחיד (' + em.unicode + '): +' + fmtNum(rules.rpsSoloBonus));
            } else if (rpsSymbols.length === 2) {
              if (r.rpsLoss > 0) steps.push('הפסד אבן-שוק (' + em.unicode + '): ' + fmtNum(r.rpsLoss) + '- (חצי מממוצע המנצחים, לא נכנס לקופה)');
              else steps.push('ניצחון אבן-שוק (' + em.unicode + '): +' + fmtNum(calc.rpsWinGain || 0) + ' (חצי מממוצע המפסידים)');
            }
          } else if (em.group === 'magnet') {
            if (magnetActive.length >= 2) {
              if (r.magnetCollisionType === 'div') {
                steps.push('התנגשות מגנטים 🧲: חלוקה ב-' + rules.magnetCollisionDivisor + ' מ-' + fmtNum(r.afterPen !== undefined ? r.afterPen : r.workingScore) + ' = הפסד ' + fmtNum(r.divisionLoss || 0) + '- (> ' + fmtNum(rules.magnetCollisionPenalty) + ' ← חלה חלוקה, ' + rules.divisionBankSharePct + '% = ' + fmtNum(r.divisionBankGain || 0) + ' לבנק)');
              } else if (r.magnetCollisionType === 'flat') {
                steps.push('התנגשות מגנטים 🧲: חלוקה ב-' + rules.magnetCollisionDivisor + ' הייתה פחות מ-' + fmtNum(rules.magnetCollisionPenalty) + ' ← חל קנס קבוע ' + fmtNum(rules.magnetCollisionPenalty) + '- (100% לבנק)');
              } else {
                steps.push('התנגשות מגנטים 🧲: ניצל בזכות השוחד הגבוה ביותר');
              }
            } else if (bankSolo.length > 0) {
              steps.push('מגנט יחיד 🧲: גנב ' + fmtNum(actualSteal) + ' × ' + bankSolo.length + ' = +' + fmtNum(actualSteal * bankSolo.length));
            } else {
              steps.push('מגנט פספס 🧲: אין שחקני בנק יחידים ← ' + fmtNum(rules.magnetMissPenalty) + '-');
            }
          }

          // 5. Snitch
          if (snitchHitsBySnitcher[r.id]) {
            snitchHitsBySnitcher[r.id].forEach(function (ev) {
              steps.push('הלשנה מוצלחת על ' + ev.targetName + ': +' + fmtNum(ev.amount) + (ev.amount < rules.snitchStealAmount ? ' (הוגבל ליתרת הקורבן)' : ''));
            });
          }
          if (snitchMissBySnitcher[r.id]) {
            snitchMissBySnitcher[r.id].forEach(function (ev) {
              steps.push('הלשנה שגויה על ' + ev.targetName + ': +0');
            });
          }
          if (snitchHitsByTarget[r.id]) {
            steps.push('הולשן ע"י ' + fmtList(snitchHitsByTarget[r.id].map(function (ev) { return ev.snitcherName; })) + ': ' + fmtNum(r.snitchLoss || 0) + '-');
          }

          // 6. Bribe shield & 0-floor
          if (r.bribeBlocked > 0) {
            steps.push('מגן שוחד חסם ' + fmtNum(r.bribeBlocked) + '- מהקנסות/הפסדים');
          }
          if (r.floorSaved > 0) {
            steps.push('רצפת 0: נעצר ב-0 (נחסכו ' + fmtNum(r.floorSaved) + ' נקודות מתחת לאפס)');
          }

          // 7. Prize Bank Payout (Exact / Near / Blocked)
          if (r.bankBonus > 0) {
            steps.push('זכייה מהקופה (' + (r.dist === 0 ? 'בול 100%' : ('קרוב ' + rules.nearAvgPotPercent + '%')) + '): +' + fmtNum(r.bankBonus));
          } else if (rules.enablePrizeBank && !isExtreme) {
            if (rules.noBankPayoutOnSinglePlayer && active.length === 1 && r.dist === 0) {
              steps.push('ללא זכייה מהקופה: בסבב של שחקן יחיד אין זכיות מהקופה');
            } else if (r.dist === 0 && calc.prizeBankPaid === 0) {
              steps.push('בול בממוצע אך הקופה הייתה 0 (+0)');
            } else if (effNearRange > 0 && r.dist > 0 && r.dist <= effNearRange && calc.bankPayoutType === 'exact') {
              steps.push('קרוב לממוצע אך מישהו פגע בול (הקופה הלכה לבול)');
            } else if (effNearRange > 0 && r.dist > 0 && r.dist <= effNearRange && calc.prizeBankPaid === 0) {
              steps.push('קרוב לממוצע אך הקופה הייתה 0 (+0)');
            }
          }
        }

        // C. Birthday Bonus (or why blocked) & Auto-Trophy
        if (r.birthdayBonus > 0) {
          steps.push('מזל טוב 🥳 (סיים ב-' + fmtNum(r.birthdayTriggerScore) + ', ללא פיקדון פעיל): +' + fmtNum(r.birthdayBonus) + ' מהבנק');
        } else if (r.birthdayTriggerScore !== null && r.birthdayBonus === 0) {
          steps.push('מזל טוב 🥳 (סיים ב-' + fmtNum(r.birthdayTriggerScore) + '): +0 כי הקופה הייתה ריקה');
        } else if (r.birthdayBlockedByDeposit) {
          steps.push('ללא מתנת יומולדת 000: קיים פיקדון פעיל בבנק (תנאי המענק הוא היעדר פיקדון)');
        }

        if (r.trophiesBought > 0) {
          steps.push('קניית גביע אוטומטית 🏆: ' + fmtNum(r.trophiesSpent) + '- עבור ' + (r.trophiesBought > 1 ? (r.trophiesBought + ' גביעים') : 'גביע') + ' (סה"כ ' + r.newTrophies + ')');
        }

        steps.forEach(function (st) {
          out.push('  • ' + st + '.');
        });
      });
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
        const nearLabel = rules.nearAvgPotPercent === 25 ? 'רבע מהקופה' : (rules.nearAvgPotPercent + '% מהקופה');
        lines.push('קרוב לממוצע! ' + fmtList(calc.bankPayoutWinners) + ' לקח ' + nearLabel + ' (+' + calc.prizeBankPaid + resetSuffix + ')! 🏦');
      }
    }
    if (Array.isArray(calc.doubleTieCappedNames) && calc.doubleTieCappedNames.length > 0) {
      lines.push('⚖️ תקרת התנגשות כפולה: ' + fmtList(calc.doubleTieCappedNames) + ' שילמו מקסימום ' + fmtNum(rules.doubleTiePenaltyCap) + '- סה"כ.');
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

    // Deposits, Birthday & Trophies Summary
    if (Array.isArray(calc.depositEvents) && calc.depositEvents.length > 0) {
      lines.push('');
      lines.push('- השקעות ופיקדונות 💸:');
      if (calc.depositBankruptcy) {
        const bNames = calc.depositEvents.filter(function (ev) { return ev.type === 'bankrupt'; }).map(function (ev) { return ev.playerName; });
        lines.push('💥 פשיטת רגל בבנק! לא היה מספיק בקופה (נדרש ' + fmtNum(calc.depositTotalOwed) + ', קיים ' + fmtNum(calc.prizeBankBefore) + ') — ' + fmtList(bNames) + ' לא קיבלו כלום והכסף נשאר בבנק!');
      }
      calc.depositEvents.forEach(function (ev) {
        if (ev.type === 'mature') {
          lines.push('• ' + ev.playerName + ' קיבל החזר פיקדון של +' + fmtNum(ev.payout) + ' מהבנק!');
        } else if (ev.type === 'place') {
          lines.push('• ' + ev.playerName + ' הפקיד ' + fmtNum(ev.amount) + ' ל-' + ev.term + ' סבבים (החזר צפוי: ' + fmtNum(ev.payout) + ').');
        }
      });
    }

    if (Array.isArray(calc.birthdayEvents) && calc.birthdayEvents.length > 0) {
      lines.push('');
      calc.birthdayEvents.forEach(function (ev) {
        if (ev.amount > 0) {
          lines.push('🥳 מזל טוב! ' + ev.playerName + ' הגיע ל-' + fmtNum(ev.triggerScore) + ' וקיבל +' + fmtNum(ev.amount) + ' מהבנק!');
        } else {
          lines.push('🥳 מזל טוב ל' + ev.playerName + ' (' + fmtNum(ev.triggerScore) + '), אך הקופה ריקה!');
        }
      });
    }

    if (Array.isArray(calc.trophyEvents) && calc.trophyEvents.length > 0) {
      lines.push('');
      calc.trophyEvents.forEach(function (ev) {
        lines.push('🏆 ' + ev.playerName + ' הגיע ליעד וקנה אוטומטית ' + (ev.bought > 1 ? (ev.bought + ' גביעים') : 'גביע') + ' ב-' + fmtNum(ev.spent) + '! (סה"כ ' + ev.newTrophies + ' 🏆)');
      });
    }

    lines.push('');

    // Absent players
    lines.push('נעדרים 🪦:');
    if (absent.length === 0) {
      lines.push('אין!');
    } else {
      lines.push(absent.map(function (r) {
        const pen = typeof r.absentPenaltyApplied === 'number' ? r.absentPenaltyApplied : Scorer.computeAbsentPenalty(r.oldScore, rules);
        const forf = r.depositForfeited ? ' + הפסד פיקדון' : '';
        return r.name + ' (' + fmtNum(pen) + '-' + forf + ')';
      }).join(', '));
    }

    // Optional updated standings
    if (state.settings.waIncludeScores) {
      lines.push('');
      lines.push('*ניקוד מעודכן 🏆:*');
      const sorted = records.slice().sort(function (a, b) {
        const td = (b.newTrophies || 0) - (a.newTrophies || 0);
        return td !== 0 ? td : (b.newScore - a.newScore);
      });
      sorted.forEach(function (r) {
        const dStr = r.delta > 0 ? '+' + r.delta : String(r.delta);
        const tStr = (r.newTrophies || 0) > 0 ? (' [🏆×' + r.newTrophies + ']') : '';
        lines.push('• ' + r.name + tStr + ': *' + r.newScore + '* (' + dStr + ')');
      });
    }

    // Optional detailed special interactions & numbers breakdown (at very end, collapsed behind 4000 Zero-Width Spaces)
    if (state.settings.waIncludeInteractions) {
      const detailLines = buildSpecialInteractionsLines(state, calc);
      if (detailLines.length > 0) {
        lines.push('');
        lines.push('\u200B'.repeat(4000) + detailLines[0]);
        for (let i = 1; i < detailLines.length; i++) {
          lines.push(detailLines[i]);
        }
      }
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
