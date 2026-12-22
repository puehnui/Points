(function (global) {
  'use strict';
  const Scorer = global.Scorer;

  /**
   * Pure round calculation engine.
   * Uses all active custom rules from state.settings.rules while staying
   * 100% identical to the original ruleset under default settings.
   */
  Scorer.calculateRound = function (state, formInputs) {
    const rules = Scorer.getActiveRules(state);
    const maxNum = rules.maxNumber;
    const remDiv = rules.remainderDivisor;
    const allowNeg = rules.allowNegativeScores;
    const EMOJI_MAP = Scorer.EMOJI_MAP;

    const entries = state.players.map(function (p) {
      const inp = formInputs[p.id] || { absent: false, number: '', remainder: null, emoji: null };
      return {
        id: p.id,
        name: p.name,
        oldScore: p.score,
        isImp: false,
        absent: Boolean(inp.absent),
        numberRaw: inp.number,
        number: inp.absent ? null : Number(inp.number),
        remainder: inp.absent ? null : inp.remainder,
        emoji: inp.absent ? null : inp.emoji,
        dist: null
      };
    });

    // Validate active players
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (e.absent) continue;
      if (e.numberRaw === '' || e.numberRaw === null || !Number.isInteger(e.number) || e.number < 0 || e.number > maxNum) {
        return { error: e.name + ': Enter an integer between 0 and ' + maxNum + ' (or mark Absent).' };
      }
      if (!Number.isInteger(e.remainder) || e.remainder < 0 || e.remainder >= remDiv) {
        return { error: e.name + ': Select a Remainder Guess (0 to ' + (remDiv - 1) + ').' };
      }
      if (!e.emoji || !EMOJI_MAP[e.emoji]) {
        return { error: e.name + ': Select an Emoji.' };
      }
    }

    const active = entries.filter(function (e) { return !e.absent; });
    const N = active.length;
    const S = active.reduce(function (acc, e) { return acc + e.number; }, 0);
    const rem = N > 0 ? (S % remDiv) : 0;
    const A = N > 0 ? Math.ceil(S / N) : 0;

    // Distances to Average A
    let minDist = Infinity;
    active.forEach(function (e) {
      e.dist = Math.abs(e.number - A);
      if (e.dist < minDist) minDist = e.dist;
    });

    // Retroactive Imp selection: largest unique distance from A.
    // Ties at farthest distance lose -impTiePenalty and Imp passes down.
    let impEntry = null;
    const impTieIds = new Set();
    const impTieNames = [];
    if (N > 0) {
      const distBuckets = new Map();
      active.forEach(function (e) {
        if (!distBuckets.has(e.dist)) distBuckets.set(e.dist, []);
        distBuckets.get(e.dist).push(e);
      });
      const sortedDists = Array.from(distBuckets.keys()).sort(function (a, b) { return b - a; });
      for (let i = 0; i < sortedDists.length; i++) {
        const bucket = distBuckets.get(sortedDists[i]);
        if (bucket.length === 1) {
          impEntry = bucket[0];
          impEntry.isImp = true;
          break;
        } else {
          bucket.forEach(function (e) {
            impTieIds.add(e.id);
            impTieNames.push(e.name);
          });
        }
      }
    }

    const closestActive = active.filter(function (e) { return e.dist === minDist; });

    // Bank of 4 emoji counts across ALL active players (including Imp)
    const bankCounts = {};
    active.forEach(function (e) {
      if (EMOJI_MAP[e.emoji].group === 'bank') {
        bankCounts[e.emoji] = (bankCounts[e.emoji] || 0) + 1;
      }
    });

    // Magnet analysis
    const magnetActive = active.filter(function (e) { return EMOJI_MAP[e.emoji].group === 'magnet'; });
    const magnetCount = magnetActive.length;
    const soloMagnet = (magnetCount === 1) ? magnetActive[0] : null;
    const bankSoloWinners = active.filter(function (e) {
      return EMOJI_MAP[e.emoji].group === 'bank' && bankCounts[e.emoji] === 1;
    });
    const magnetStealTriggered = Boolean(soloMagnet && bankSoloWinners.length > 0);
    const actualSteal = Math.min(rules.magnetStealAmount, rules.bankSoloBonus);

    // RPS analysis
    const rpsActive = active.filter(function (e) { return EMOJI_MAP[e.emoji].group === 'rps'; });
    const rpsSymbols = Array.from(new Set(rpsActive.map(function (e) { return e.emoji; })));
    let rpsWinningSymbol = null;
    if (rpsSymbols.length === 2) {
      const hasRock = rpsSymbols.includes('rock');
      const hasPaper = rpsSymbols.includes('paper');
      const hasScissors = rpsSymbols.includes('scissors');
      if (hasRock && hasScissors) rpsWinningSymbol = 'rock';
      else if (hasScissors && hasPaper) rpsWinningSymbol = 'scissors';
      else if (hasPaper && hasRock) rpsWinningSymbol = 'paper';
    }

    const rpsWinners = rpsWinningSymbol ? rpsActive.filter(function (e) { return e.emoji === rpsWinningSymbol; }) : [];
    const rpsLosers = rpsWinningSymbol ? rpsActive.filter(function (e) { return e.emoji !== rpsWinningSymbol; }) : [];
    const totalWinnersPre = rpsWinners.reduce(function (sum, e) { return sum + Math.max(0, e.oldScore); }, 0);
    const totalLosersPre = rpsLosers.reduce(function (sum, e) { return sum + Math.max(0, e.oldScore); }, 0);

    // Pass 1: ALL active players (including Imp) compute penalties, halving, bank contrib & bonuses
    const records = entries.map(function (e) {
      const notes = [];
      if (e.absent) {
        const rawPost = e.oldScore - rules.absentPenalty;
        const postPenaltyScore = allowNeg ? rawPost : Math.max(0, rawPost);
        const bankContrib = Math.max(0, e.oldScore - postPenaltyScore);
        notes.push('Absent (-' + rules.absentPenalty + ')');
        return {
          ...e,
          bonuses: 0,
          bankPenalties: rules.absentPenalty,
          rpsLoss: 0,
          penalties: rules.absentPenalty,
          halved: false,
          postPenaltyScore: postPenaltyScore,
          bankContrib: bankContrib,
          newScore: postPenaltyScore,
          delta: postPenaltyScore - e.oldScore,
          notes: notes
        };
      }

      let bonuses = 0;
      let bankPenalties = 0;
      let rpsLoss = 0;
      let halved = false;

      // 1. Remainder (+S)
      if (e.remainder === rem) {
        bonuses += S;
        notes.push('Rem +' + S);
      }

      // 2. Average (+avgBonusMultiplier*A or -avgTiePenalty)
      if (closestActive.length === 1 && closestActive[0].id === e.id) {
        const avgGain = A * rules.avgBonusMultiplier;
        bonuses += avgGain;
        notes.push('Avg +' + avgGain + (rules.avgBonusMultiplier !== 1 ? ' (' + rules.avgBonusMultiplier + '×A)' : ''));
      } else if (closestActive.length >= 2 && closestActive.some(function (x) { return x.id === e.id; })) {
        bankPenalties += rules.avgTiePenalty;
        notes.push('Avg Tie -' + rules.avgTiePenalty);
      }

      // 3. Imp Tie Penalty
      if (impTieIds.has(e.id)) {
        bankPenalties += rules.impTiePenalty;
        notes.push('Imp Tie -' + rules.impTiePenalty);
      }

      // 4. Imp Proximity Penalty
      if (impEntry && !e.isImp && rules.impProximityRange > 0 && Math.abs(impEntry.number - e.number) <= rules.impProximityRange) {
        bankPenalties += rules.impProximityPenalty;
        notes.push('Imp Prox -' + rules.impProximityPenalty);
      }

      // 5. Emoji scoring
      const em = EMOJI_MAP[e.emoji];
      if (em.group === 'bank') {
        if (bankCounts[e.emoji] === 1) {
          if (magnetStealTriggered) {
            const kept = Math.max(0, rules.bankSoloBonus - actualSteal);
            bonuses += kept;
            notes.push('Solo ' + em.label + ' +' + kept + ' (Magnet -' + actualSteal + ')');
          } else {
            bonuses += rules.bankSoloBonus;
            notes.push('Solo ' + em.label + ' +' + rules.bankSoloBonus);
          }
        } else {
          halved = true;
          notes.push(em.label + ' Collision (/2)');
        }
      } else if (em.group === 'rps') {
        if (rpsSymbols.length === 3) {
          bankPenalties += rules.rpsTrianglePenalty;
          notes.push('RPS Triangle -' + rules.rpsTrianglePenalty);
        } else if (rpsSymbols.length === 1) {
          bonuses += rules.rpsSoloBonus;
          notes.push('RPS Solo/Tie +' + rules.rpsSoloBonus);
        } else if (rpsSymbols.length === 2) {
          if (e.emoji === rpsWinningSymbol) {
            bonuses += totalLosersPre;
            notes.push('RPS Win +' + totalLosersPre);
          } else {
            rpsLoss += totalWinnersPre;
            notes.push('RPS Loss -' + totalWinnersPre);
          }
        }
      } else if (em.group === 'magnet') {
        if (magnetCount >= 2) {
          bankPenalties += rules.magnetCollisionPenalty;
          notes.push('Magnet Collision -' + rules.magnetCollisionPenalty);
        } else if (bankSoloWinners.length > 0) {
          const stolen = actualSteal * bankSoloWinners.length;
          bonuses += stolen;
          notes.push('Magnet Steal +' + stolen);
        } else {
          bankPenalties += rules.magnetMissPenalty;
          notes.push('Magnet Miss -' + rules.magnetMissPenalty);
        }
      }

      // 6. Apply penalties & halving (most favorable order: penalties -> floor -> /2 -> bonuses)
      const totalPenalties = bankPenalties + rpsLoss;
      let postPenaltyScore;
      let bankContrib;

      if (!halved) {
        postPenaltyScore = allowNeg ? (e.oldScore - totalPenalties) : Math.max(0, e.oldScore - totalPenalties);
        const totalActualLost = Math.max(0, e.oldScore - postPenaltyScore);
        bankContrib = Math.max(0, totalActualLost - rpsLoss);
      } else {
        const afterBankPen = allowNeg ? (e.oldScore - bankPenalties) : Math.max(0, e.oldScore - bankPenalties);
        postPenaltyScore = afterBankPen >= 0 ? Math.ceil(afterBankPen / 2) : afterBankPen;
        bankContrib = Math.max(0, e.oldScore - postPenaltyScore);
      }

      return {
        ...e,
        bonuses: bonuses,
        bankPenalties: bankPenalties,
        rpsLoss: rpsLoss,
        penalties: totalPenalties,
        halved: halved,
        postPenaltyScore: postPenaltyScore,
        bankContrib: bankContrib,
        newScore: postPenaltyScore + bonuses,
        delta: (postPenaltyScore + bonuses) - e.oldScore,
        notes: notes
      };
    });

    // Pass 2: Prize Bank Accumulation & Exact / Near Average Payouts
    const prizeBankBefore = state.prizeBank;
    const roundBankAdded = rules.enablePrizeBank
      ? records.reduce(function (sum, r) { return sum + (r.bankContrib || 0); }, 0)
      : 0;
    const timing = state.settings.prizeBankTiming;
    const availablePot = timing === 'beforeLosses' ? prizeBankBefore : (prizeBankBefore + roundBankAdded);

    const activeRecords = records.filter(function (r) { return !r.absent; });
    const activeNonImpRecords = activeRecords.filter(function (r) { return !r.isImp; });
    const exactHitters = activeRecords.filter(function (r) { return r.dist === 0; });
    const nearHitters = rules.nearAvgRange > 0
      ? activeRecords.filter(function (r) { return r.dist > 0 && r.dist <= rules.nearAvgRange; })
      : [];

    let prizeBankPaid = 0;
    let bankPayoutType = null;
    let bankPayoutWinners = [];
    let bankPayoutIncludesImp = false;

    if (rules.enablePrizeBank) {
      if (exactHitters.length > 0) {
        bankPayoutType = 'exact';
        bankPayoutWinners = exactHitters.map(function (r) { return r.name; });
        bankPayoutIncludesImp = exactHitters.some(function (r) { return r.isImp; });
        if (availablePot > 0) {
          const share = Math.ceil(availablePot / exactHitters.length);
          prizeBankPaid = availablePot;
          exactHitters.forEach(function (r) {
            r.bonuses += share;
            r.notes.push(exactHitters.length > 1 ? 'Exact Avg Bank +' + share + ' (split)' : 'Exact Avg Bank +' + share);
          });
        } else {
          exactHitters.forEach(function (r) { r.notes.push('Exact Avg (Bank 0)'); });
        }
      } else if (nearHitters.length > 0) {
        bankPayoutType = 'near';
        bankPayoutWinners = nearHitters.map(function (r) { return r.name; });
        bankPayoutIncludesImp = nearHitters.some(function (r) { return r.isImp; });
        if (availablePot > 0) {
          const halfPot = Math.ceil(availablePot / 2);
          const share = Math.ceil(halfPot / nearHitters.length);
          prizeBankPaid = halfPot;
          nearHitters.forEach(function (r) {
            r.bonuses += share;
            r.notes.push(nearHitters.length > 1 ? 'Near Avg Bank +' + share + ' (split)' : 'Near Avg Bank +' + share);
          });
        } else {
          nearHitters.forEach(function (r) { r.notes.push('Near Avg (Bank 0)'); });
        }
      }
    }

    const prizeBankAfter = rules.enablePrizeBank
      ? (timing === 'beforeLosses' ? (availablePot - prizeBankPaid) + roundBankAdded : (availablePot - prizeBankPaid))
      : prizeBankBefore;

    // Finalize non-Imp scores
    activeNonImpRecords.forEach(function (r) {
      r.newScore = r.postPenaltyScore + r.bonuses;
      r.delta = r.newScore - r.oldScore;
      if (r.notes.length === 0) r.notes.push('No change');
    });

    // Pass 3: Imp Reset & Passive Payout
    const K = activeNonImpRecords.length;
    const impRec = records.find(function (r) { return r.isImp; });
    let impMathText = N === 0
      ? 'No active players — no Imp.'
      : 'No Imp this round (all active players tied in distance from A).';

    if (impRec) {
      const preResetNotes = impRec.notes.slice();
      impRec.preResetNotes = preResetNotes;
      impRec.notes = [];
      if (preResetNotes.length > 0) {
        impRec.notes.push('Pre-reset: ' + preResetNotes.join(', ') + ' → reset');
      }

      if (K === 0) {
        impRec.bonuses = 0;
        impRec.newScore = impRec.oldScore;
        impRec.delta = 0;
        impRec.notes.push('Imp Payout +0 (no active non-Imp)');
        impMathText = 'Imp: ' + impRec.name + ' (num ' + impRec.number + ', dist ' + impRec.dist + ') | K = 0 active non-Imp -> +0.';
      } else {
        const mode = state.settings.impPayoutMode;
        const vals = activeNonImpRecords.map(function (r) {
          if (mode === 'net') return Math.max(0, r.newScore - r.oldScore);
          return Math.max(0, r.bonuses);
        });
        const sumVals = vals.reduce(function (a, b) { return a + b; }, 0);
        const payout = Math.ceil(sumVals / K);
        impRec.bonuses = payout;
        impRec.newScore = impRec.oldScore + payout;
        impRec.delta = payout;
        impRec.notes.push('Imp Payout +' + payout);
        const modeLabel = mode === 'net' ? 'net positive gains' : 'positive bonuses';
        impMathText = 'Imp: ' + impRec.name + ' (num ' + impRec.number + ', dist ' + impRec.dist + ') = ceil((' + vals.join(' + ') + ') / ' + K + ') = ceil(' + sumVals + ' / ' + K + ') = +' + payout + ' (' + modeLabel + ')';
      }
    }

    return {
      error: null,
      day: state.day,
      slot: state.slot,
      roundNumber: state.roundNumber,
      remDivisor: remDiv,
      N: N,
      S: S,
      rem: rem,
      A: A,
      K: K,
      impName: impRec ? impRec.name : null,
      impTieNames: impTieNames,
      impMathText: impMathText,
      prizeBankBefore: prizeBankBefore,
      roundBankAdded: roundBankAdded,
      prizeBankPaid: prizeBankPaid,
      prizeBankAfter: prizeBankAfter,
      bankPayoutType: bankPayoutType,
      bankPayoutWinners: bankPayoutWinners,
      bankPayoutIncludesImp: bankPayoutIncludesImp,
      records: records
    };
  };
})(window);
