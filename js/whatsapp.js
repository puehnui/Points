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
      calc.snitchEvents.forEach(function (ev) {
        const emU = EMOJI_MAP[ev.emoji] ? EMOJI_MAP[ev.emoji].unicode : ev.emoji;
        if (ev.hit) {
          lines.push(fill(t.snitchHit, {
            snitcher: ev.snitcherName,
            target: ev.targetName,
            emoji: emU,
            amount: fmtNum(ev.amount)
          }));
        } else {
          lines.push(fill(t.snitchMiss, {
            snitcher: ev.snitcherName,
            target: ev.targetName,
            emoji: emU,
            fee: fmtNum(ev.fee)
          }));
        }
      });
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
