(function (global) {
  'use strict';
  const Scorer = global.Scorer;

  Scorer.calculateRound = function (state, formInputs) {
    const ctx = Scorer.getEffectiveRoundContext(state);
    const rules = ctx.rules;
    const sr = ctx.sr;
    const eff = ctx.eff;
    const allowNeg = rules.allowNegativeScores;
    const EMOJI_MAP = Scorer.EMOJI_MAP;

    const entries = state.players.map(function (p) {
      const inp = formInputs[p.id] || {
        absent: false, number: '', remainder: null, emoji: null,
        bribe: '', snitchTarget: '', snitchEmoji: '',
        depositAmount: '', depositTerm: ''
      };
      const bribeRaw = (inp.bribe === undefined || inp.bribe === null) ? '' : String(inp.bribe).trim();
      const bribeVal = (!ctx.isBribe || inp.absent || bribeRaw === '') ? 0 : Number(bribeRaw);

      const depAmtRaw = (inp.depositAmount === undefined || inp.depositAmount === null) ? '' : String(inp.depositAmount).trim();
      const depTermRaw = (inp.depositTerm === undefined || inp.depositTerm === null) ? '' : String(inp.depositTerm).trim();
      const depAmtVal = (!rules.enableDeposits || inp.absent || depAmtRaw === '') ? 0 : Number(depAmtRaw);
      const depTermVal = (!rules.enableDeposits || inp.absent || depTermRaw === '') ? 0 : Number(depTermRaw);

      return {
        id: p.id,
        name: p.name,
        oldScore: p.score,
        oldTrophies: p.trophies || 0,
        oldDeposit: p.deposit ? { ...p.deposit } : null,
        isImp: false,
        absent: Boolean(inp.absent),
        numberRaw: inp.number,
        number: inp.absent ? null : Number(inp.number),
        remainder: inp.absent ? null : inp.remainder,
        emoji: inp.absent ? null : inp.emoji,
        bribeRaw: bribeRaw,
        bribe: bribeVal,
        snitchTarget: (!ctx.snitchActive || inp.absent) ? '' : (inp.snitchTarget || ''),
        snitchEmoji: (!ctx.snitchActive || inp.absent) ? '' : (inp.snitchEmoji || ''),
        depositAmountRaw: depAmtRaw,
        depositTermRaw: depTermRaw,
        depositAmount: depAmtVal,
        depositTerm: depTermVal,
        dist: null
      };
    });

    // 0. PRE-ROUND DEPOSIT RESOLUTION (FORFEITURES ON ABSENCE + MATURING PAYOUTS / BANKRUPTCY)
    const prizeBankBefore = state.prizeBank;
    let depositPayoutTotal = 0;
    let depositBankruptcy = false;
    let depositTotalOwed = 0;
    const depositEvents = [];
    const maturingEntries = [];

    entries.forEach(function (e) {
      e.preRoundScore = e.oldScore;
      e.depositMaturedPaid = 0;
      e.depositBankrupted = false;
      e.depositForfeited = null;
      e.depositPlaced = 0;
      e.nextDeposit = null;

      if (!e.oldDeposit) return;

      if (e.absent) {
        // Absent player forfeits active deposit to Bank (principal already in Bank)
        e.depositForfeited = { ...e.oldDeposit };
        e.nextDeposit = null;
        depositEvents.push({
          type: 'forfeit',
          playerId: e.id,
          playerName: e.name,
          amount: e.oldDeposit.amount,
          payout: e.oldDeposit.payout
        });
      } else if (e.oldDeposit.roundsRemaining <= 0) {
        // Matures at start of this round before calculations
        maturingEntries.push(e);
        depositTotalOwed += e.oldDeposit.payout;
      } else {
        // Active deposit progresses by 1 round
        e.nextDeposit = {
          ...e.oldDeposit,
          roundsRemaining: e.oldDeposit.roundsRemaining - 1
        };
      }
    });

    let bankAfterMaturity = prizeBankBefore;
    if (maturingEntries.length > 0) {
      if (!rules.enablePrizeBank || prizeBankBefore >= depositTotalOwed) {
        depositPayoutTotal = rules.enablePrizeBank ? depositTotalOwed : 0;
        bankAfterMaturity = rules.enablePrizeBank ? (prizeBankBefore - depositTotalOwed) : prizeBankBefore;
        maturingEntries.forEach(function (e) {
          e.depositMaturedPaid = e.oldDeposit.payout;
          e.preRoundScore = e.oldScore + e.depositMaturedPaid;
          e.nextDeposit = null;
          depositEvents.push({
            type: 'mature',
            playerId: e.id,
            playerName: e.name,
            amount: e.oldDeposit.amount,
            payout: e.oldDeposit.payout,
            term: e.oldDeposit.term
          });
        });
      } else {
        // Bank cannot cover all maturing deposits -> bankruptcy: nobody gets anything, money stays in Bank
        depositBankruptcy = true;
        depositPayoutTotal = 0;
        bankAfterMaturity = prizeBankBefore;
        maturingEntries.forEach(function (e) {
          e.depositMaturedPaid = 0;
          e.depositBankrupted = true;
          e.nextDeposit = null;
          depositEvents.push({
            type: 'bankrupt',
            playerId: e.id,
            playerName: e.name,
            amount: e.oldDeposit.amount,
            payout: e.oldDeposit.payout,
            term: e.oldDeposit.term
          });
        });
      }
    }

    // 1. VALIDATION
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (e.absent) continue;

      if (e.numberRaw === '' || e.numberRaw === null || !Number.isInteger(e.number) || e.number < 0 || e.number > eff.maxNumber) {
        return { error: e.name + ': Enter an integer between 0 and ' + eff.maxNumber + ' (or mark Absent).' };
      }
      if (!Number.isInteger(e.remainder) || e.remainder < 0 || e.remainder >= eff.remainderDivisor) {
        return { error: e.name + ': Select a Remainder Guess (0 to ' + (eff.remainderDivisor - 1) + ').' };
      }
      if (!e.emoji || !EMOJI_MAP[e.emoji]) {
        return { error: e.name + ': Select an Emoji.' };
      }

      if (rules.enableDeposits) {
        const hasDepAmt = e.depositAmountRaw !== '';
        const hasDepTerm = e.depositTermRaw !== '';
        if (hasDepAmt !== hasDepTerm) {
          return { error: e.name + ': Enter both a Deposit amount and term (3 or 5 rounds), or leave both blank.' };
        }
        if (hasDepAmt && hasDepTerm) {
          if (e.nextDeposit) {
            return { error: e.name + ': Already has an active deposit in the Bank (max 1 active deposit).' };
          }
          if (!Number.isInteger(e.depositAmount) || e.depositAmount < 1) {
            return { error: e.name + ': Deposit amount must be a whole number >= 1.' };
          }
          if (e.depositTerm !== 3 && e.depositTerm !== 5) {
            return { error: e.name + ': Deposit term must be 3 or 5 rounds.' };
          }
          const maxDep = Scorer.getMaxDeposit(e.preRoundScore, rules);
          if (e.depositAmount > maxDep) {
            return {
              error: e.name + ': Deposit (' + e.depositAmount + ') exceeds max allowed (' + maxDep +
                ' — up to ' + rules.depositMaxPercent + '% of ' + e.preRoundScore + ', max ' + rules.depositMaxAmount + ').'
            };
          }
        }
      }

      const afterDepScore = e.preRoundScore - (rules.enableDeposits && e.depositAmountRaw !== '' ? e.depositAmount : 0);
      if (ctx.isBribe) {
        if (!Number.isInteger(e.bribe) || e.bribe < 0) {
          return { error: e.name + ': Bribe must be a whole number >= 0 (or leave blank).' };
        }
        if (!allowNeg && e.bribe > afterDepScore) {
          return { error: e.name + ': Bribe (' + e.bribe + ') cannot exceed available score (' + afterDepScore + ').' };
        }
      }

      if (ctx.snitchActive) {
        const hasTarget = Boolean(e.snitchTarget);
        const hasEmoji = Boolean(e.snitchEmoji);
        if (hasTarget !== hasEmoji) {
          return { error: e.name + ': Select both a Snitch target and emoji (or leave both blank).' };
        }
        if (hasTarget) {
          if (e.snitchTarget === e.id) {
            return { error: e.name + ': Cannot snitch on yourself.' };
          }
          if (!EMOJI_MAP[e.snitchEmoji]) {
            return { error: e.name + ': Invalid Snitch emoji.' };
          }
        }
      }
    }

    // 2. UPFRONT DEDUCTIONS (NEW DEPOSIT + BRIBE + SNITCH FEE PAID TO POT BEFORE ROUND MATH)
    entries.forEach(function (e) {
      e.bribePaid = 0;
      e.bribeShieldTotal = 0;
      e.snitchFeePaid = 0;
      e.workingScore = e.preRoundScore;

      if (e.absent) return;

      if (rules.enableDeposits && e.depositAmountRaw !== '' && e.depositAmount > 0 && (e.depositTerm === 3 || e.depositTerm === 5)) {
        e.depositPlaced = e.depositAmount;
        e.workingScore = e.workingScore - e.depositPlaced;
        const mult = e.depositTerm === 5 ? rules.depositMult5 : rules.depositMult3;
        const payout = Math.ceil(e.depositPlaced * mult);
        e.nextDeposit = {
          amount: e.depositPlaced,
          term: e.depositTerm,
          roundsRemaining: e.depositTerm - 1,
          multiplier: mult,
          payout: payout,
          createdRound: state.roundNumber
        };
        depositEvents.push({
          type: 'place',
          playerId: e.id,
          playerName: e.name,
          amount: e.depositPlaced,
          payout: payout,
          term: e.depositTerm,
          multiplier: mult
        });
      }

      if (ctx.isBribe && e.bribe > 0) {
        e.bribePaid = e.bribe;
        e.workingScore = e.workingScore - e.bribePaid;
        e.bribeShieldTotal = Math.ceil(e.bribePaid * sr.bribe.shieldMultiplier);
      }

      if (ctx.snitchActive && e.snitchTarget && e.snitchEmoji) {
        const fee = rules.snitchFee;
        e.snitchFeePaid = allowNeg ? fee : Math.min(Math.max(0, e.workingScore), fee);
        e.workingScore = e.workingScore - e.snitchFeePaid;
      }
    });

    const active = entries.filter(function (e) { return !e.absent; });
    const N = active.length;
    const S = active.reduce(function (acc, e) { return acc + e.number; }, 0);
    const rem = N > 0 ? (S % eff.remainderDivisor) : 0;
    const A = N > 0 ? Math.ceil(S / N) : 0;

    let minDist = Infinity;
    active.forEach(function (e) {
      e.dist = Math.abs(e.number - A);
      if (e.dist < minDist) minDist = e.dist;
    });

    // 3. RETROACTIVE IMPOSTOR (NO IMP IF N <= 1 WHEN ENABLED)
    let impEntry = null;
    const impTieIds = new Set();
    const impTieNames = [];
    const allowImp = N > 0 && !(rules.noImpOnSinglePlayer && N <= 1);

    if (allowImp) {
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

    // 4. HUNTERS DETECTION
    const hunterIds = new Set();
    if (ctx.isHunters && impEntry) {
      const impEmoji = impEntry.emoji;
      const impGroup = EMOJI_MAP[impEmoji].group;
      const canTrigger = impGroup === 'bank' || impGroup === 'magnet' || (impGroup === 'rps' && sr.hunters.includeRpsSameEmoji);
      if (canTrigger) {
        active.forEach(function (e) {
          if (!e.isImp && e.emoji === impEmoji) {
            hunterIds.add(e.id);
          }
        });
      }
    }
    const impCaught = hunterIds.size > 0;
    const hunterNames = active.filter(function (e) { return hunterIds.has(e.id); }).map(function (e) { return e.name; });

    // 5. EMOJI GROUPS & BRIBE COLLISION IMMUNITY
    const bankGroups = {};
    const bankCounts = {};
    active.forEach(function (e) {
      if (EMOJI_MAP[e.emoji].group === 'bank') {
        bankCounts[e.emoji] = (bankCounts[e.emoji] || 0) + 1;
        if (!bankGroups[e.emoji]) bankGroups[e.emoji] = [];
        bankGroups[e.emoji].push(e);
      }
    });

    const magnetActive = active.filter(function (e) { return EMOJI_MAP[e.emoji].group === 'magnet'; });
    const magnetCount = magnetActive.length;
    const soloMagnet = (magnetCount === 1) ? magnetActive[0] : null;
    const bankSoloWinners = active.filter(function (e) {
      return EMOJI_MAP[e.emoji].group === 'bank' && bankCounts[e.emoji] === 1;
    });
    const magnetStealTriggered = Boolean(soloMagnet && bankSoloWinners.length > 0);
    const actualSteal = Math.min(rules.magnetStealAmount, rules.bankSoloBonus);

    const bribeBankImmunityIds = new Set();
    const bribeMagnetImmunityIds = new Set();
    const bribeCollisionEvents = [];

    if (ctx.isBribe) {
      Object.keys(bankGroups).forEach(function (emojiId) {
        const grp = bankGroups[emojiId];
        if (grp.length < 2) return;
        const maxBribe = Math.max.apply(null, grp.map(function (x) { return x.bribePaid; }));
        const topPlayers = grp.filter(function (x) { return x.bribePaid === maxBribe; });
        if (topPlayers.length === 1) {
          bribeBankImmunityIds.add(topPlayers[0].id);
          bribeCollisionEvents.push({
            emoji: emojiId,
            winner: topPlayers[0].name,
            winnerBribe: maxBribe,
            losers: grp.filter(function (x) { return x.id !== topPlayers[0].id; }).map(function (x) { return x.name; })
          });
        }
      });

      if (magnetCount >= 2) {
        const maxBribe = Math.max.apply(null, magnetActive.map(function (x) { return x.bribePaid; }));
        const topPlayers = magnetActive.filter(function (x) { return x.bribePaid === maxBribe; });
        if (topPlayers.length === 1) {
          bribeMagnetImmunityIds.add(topPlayers[0].id);
          bribeCollisionEvents.push({
            emoji: 'magnet',
            winner: topPlayers[0].name,
            winnerBribe: maxBribe,
            losers: magnetActive.filter(function (x) { return x.id !== topPlayers[0].id; }).map(function (x) { return x.name; })
          });
        }
      }
    }

    // RPS analysis (uses workingScore after upfront deposit/bribe/snitch fee; half of average of opposing side)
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
    const totalWinnersPre = rpsWinners.reduce(function (sum, e) { return sum + Math.max(0, e.workingScore); }, 0);
    const totalLosersPre = rpsLosers.reduce(function (sum, e) { return sum + Math.max(0, e.workingScore); }, 0);
    const avgWinnersPre = rpsWinners.length > 0 ? (totalWinnersPre / rpsWinners.length) : 0;
    const avgLosersPre = rpsLosers.length > 0 ? (totalLosersPre / rpsLosers.length) : 0;
    const rpsWinGain = rpsLosers.length > 0 ? Math.ceil(avgLosersPre * rules.rpsScoreMultiplier) : 0;
    const rpsLoseAmt = rpsWinners.length > 0 ? Math.ceil(avgWinnersPre * rules.rpsScoreMultiplier) : 0;

    // 6. SNITCHING RESOLUTION
    const snitchGainById = {};
    const snitchLossById = {};
    const snitchEvents = [];

    if (ctx.snitchActive) {
      const hitsByTarget = {};
      active.forEach(function (e) {
        if (!e.snitchTarget || !e.snitchEmoji) return;
        const target = entries.find(function (x) { return x.id === e.snitchTarget; });
        const targetName = target ? target.name : e.snitchTarget;
        const isHit = Boolean(target && !target.absent && target.emoji === e.snitchEmoji);

        if (isHit) {
          if (!hitsByTarget[target.id]) hitsByTarget[target.id] = { target: target, snitchers: [] };
          hitsByTarget[target.id].snitchers.push(e);
        } else {
          snitchEvents.push({
            snitcherId: e.id,
            snitcherName: e.name,
            targetId: e.snitchTarget,
            targetName: targetName,
            emoji: e.snitchEmoji,
            hit: false,
            amount: 0,
            fee: e.snitchFeePaid
          });
        }
      });

      Object.keys(hitsByTarget).forEach(function (tid) {
        const grp = hitsByTarget[tid];
        const target = grp.target;
        const snitchers = grp.snitchers;
        let perSnitcher = rules.snitchStealAmount;
        let totalLoss = perSnitcher * snitchers.length;

        if (rules.snitchCapToBalance && !allowNeg) {
          const avail = Math.max(0, target.workingScore);
          if (avail < totalLoss) {
            perSnitcher = Math.floor(avail / snitchers.length);
            totalLoss = perSnitcher * snitchers.length;
          }
        }

        snitchLossById[target.id] = (snitchLossById[target.id] || 0) + totalLoss;
        snitchers.forEach(function (s) {
          snitchGainById[s.id] = (snitchGainById[s.id] || 0) + perSnitcher;
          snitchEvents.push({
            snitcherId: s.id,
            snitcherName: s.name,
            targetId: target.id,
            targetName: target.name,
            emoji: s.snitchEmoji,
            hit: true,
            amount: perSnitcher,
            fee: s.snitchFeePaid
          });
        });
      });
    }

    // 7. PASS 1: PER-PLAYER BONUSES, PENALTIES, BRIBE SHIELD & DIVISIONS
    const doubleTieCappedNames = [];

    const records = entries.map(function (e) {
      const notes = [];

      if (e.absent) {
        const absentPen = Scorer.computeAbsentPenalty(e.oldScore, rules);
        const rawPost = e.oldScore - absentPen;
        const postPenaltyScore = allowNeg ? rawPost : Math.max(0, rawPost);
        const bankContrib = Math.max(0, e.oldScore - postPenaltyScore);
        notes.push('Absent (-' + absentPen + ')');
        if (e.depositForfeited) {
          notes.push('Forfeited Deposit (' + e.depositForfeited.amount + ') to Bank');
        }
        return {
          ...e,
          absentPenaltyApplied: absentPen,
          bonuses: 0,
          bankBonus: 0,
          bankPenalties: absentPen,
          directLoss: 0,
          rpsLoss: 0,
          snitchLoss: 0,
          penalties: absentPen,
          bribeBlocked: 0,
          halved: false,
          magnetCollisionType: null,
          divisionLoss: 0,
          doubleTieCapped: false,
          postPenaltyScore: postPenaltyScore,
          bankContrib: bankContrib,
          birthdayBonus: 0,
          birthdayTriggerScore: null,
          trophiesBought: 0,
          trophiesSpent: 0,
          newTrophies: e.oldTrophies,
          newScore: postPenaltyScore,
          delta: postPenaltyScore - e.oldScore,
          notes: notes
        };
      }

      if (e.depositMaturedPaid > 0) {
        notes.push('Deposit Matured +' + e.depositMaturedPaid);
      } else if (e.depositBankrupted) {
        notes.push('Deposit Bankrupted (0 paid)');
      }
      if (e.depositPlaced > 0) {
        notes.push('Deposit -' + e.depositPlaced + ' (' + e.depositTerm + 'r → ' + e.nextDeposit.payout + ')');
      }
      if (e.bribePaid > 0) {
        notes.push('Bribe -' + e.bribePaid + ' (shield ' + e.bribeShieldTotal + ')');
      }
      if (e.snitchFeePaid > 0) {
        notes.push('Snitch Fee -' + e.snitchFeePaid);
      }

      let bonuses = 0;
      let shieldableBankPenalties = 0;
      let unshieldableBankPenalties = 0;
      let rpsLoss = 0;
      let snitchLoss = snitchLossById[e.id] || 0;
      let halved = false;
      let magnetCollided = false;
      let doubleTieCapped = false;

      // 1. Remainder (+S * remainderMultiplier)
      if (e.remainder === rem) {
        const remGain = Math.ceil(S * eff.remainderMultiplier);
        bonuses += remGain;
        notes.push('Rem +' + remGain);
      }

      // 2 & 3. Average & Imp Tie Penalties (with Double-Tie Cap!)
      let gotAvgTie = false;
      if (ctx.isExtreme) {
        if (closestActive.some(function (x) { return x.id === e.id; })) {
          shieldableBankPenalties += sr.extreme.closestPenalty;
          notes.push('Extreme Closest -' + sr.extreme.closestPenalty);
        }
      } else {
        if (closestActive.length === 1 && closestActive[0].id === e.id) {
          const avgGain = Math.ceil(A * eff.avgBonusMultiplier);
          bonuses += avgGain;
          notes.push('Avg +' + avgGain + (eff.avgBonusMultiplier !== 1 ? ' (' + eff.avgBonusMultiplier + '×A)' : ''));
        } else if (closestActive.length >= 2 && closestActive.some(function (x) { return x.id === e.id; })) {
          gotAvgTie = true;
        }
      }

      const gotImpTie = impTieIds.has(e.id) && !(ctx.isExtreme && sr.extreme.cancelImpTiePenalty);

      if (gotAvgTie && gotImpTie) {
        const rawCombined = rules.avgTiePenalty + rules.impTiePenalty;
        const capped = Math.min(rawCombined, rules.doubleTiePenaltyCap);
        shieldableBankPenalties += capped;
        doubleTieCapped = capped < rawCombined;
        if (doubleTieCapped) doubleTieCappedNames.push(e.name);
        notes.push('Avg+Imp Tie -' + capped + (doubleTieCapped ? ' (capped)' : ''));
      } else if (gotAvgTie) {
        shieldableBankPenalties += rules.avgTiePenalty;
        notes.push('Avg Tie -' + rules.avgTiePenalty);
      } else if (gotImpTie) {
        shieldableBankPenalties += rules.impTiePenalty;
        notes.push('Imp Tie -' + rules.impTiePenalty);
      }

      // 4. Imp Proximity Penalty
      if (
        impEntry && !e.isImp && eff.impProximityRange > 0 &&
        Math.abs(impEntry.number - e.number) <= eff.impProximityRange &&
        !(ctx.isExtreme && sr.extreme.cancelImpProx)
      ) {
        shieldableBankPenalties += rules.impProximityPenalty;
        notes.push('Imp Prox -' + rules.impProximityPenalty);
      }

      // 5. Emoji Scoring
      const em = EMOJI_MAP[e.emoji];
      if (ctx.isHunters && hunterIds.has(e.id)) {
        bonuses += sr.hunters.reward;
        notes.push('Hunter Catch +' + sr.hunters.reward);
      } else if (em.group === 'bank') {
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
          if (ctx.isBribe && bribeBankImmunityIds.has(e.id)) {
            notes.push('Bribe Won ' + em.label + ' Collision (Safe)');
          } else {
            halved = true;
            notes.push(em.label + ' Collision (÷2' + (ctx.isBribe && e.bribePaid > 0 ? ', Bribe bypassed' : '') + ')');
          }
        }
      } else if (em.group === 'rps') {
        if (rpsSymbols.length === 3) {
          shieldableBankPenalties += rules.rpsTrianglePenalty;
          notes.push('RPS Triangle -' + rules.rpsTrianglePenalty);
        } else if (rpsSymbols.length === 1) {
          bonuses += rules.rpsSoloBonus;
          notes.push('RPS Solo/Tie +' + rules.rpsSoloBonus);
        } else if (rpsSymbols.length === 2) {
          if (e.emoji === rpsWinningSymbol) {
            bonuses += rpsWinGain;
            notes.push('RPS Win +' + rpsWinGain);
          } else {
            rpsLoss += rpsLoseAmt;
            notes.push('RPS Loss -' + rpsLoseAmt);
          }
        }
      } else if (em.group === 'magnet') {
        if (magnetCount >= 2) {
          if (ctx.isBribe && bribeMagnetImmunityIds.has(e.id)) {
            notes.push('Bribe Won Magnet Collision (Safe)');
          } else {
            magnetCollided = true;
          }
        } else if (bankSoloWinners.length > 0) {
          const stolen = actualSteal * bankSoloWinners.length;
          bonuses += stolen;
          notes.push('Magnet Steal +' + stolen);
        } else {
          shieldableBankPenalties += rules.magnetMissPenalty;
          notes.push('Magnet Miss -' + rules.magnetMissPenalty);
        }
      }

      // 6. Snitch bonuses & losses
      if (snitchGainById[e.id] > 0) {
        bonuses += snitchGainById[e.id];
        notes.push('Snitch +' + snitchGainById[e.id]);
      }
      if (snitchLoss > 0) {
        notes.push('Snitched -' + snitchLoss);
      }

      // 7. Apply Bribe Shield (shieldableBankPenalties first, then directLoss; never blocks emoji collisions)
      let directLoss = rpsLoss + snitchLoss;
      let bribeBlocked = 0;

      if (ctx.isBribe && e.bribeShieldTotal > 0) {
        const shieldBank = Math.min(e.bribeShieldTotal, shieldableBankPenalties);
        shieldableBankPenalties -= shieldBank;
        const remShield = e.bribeShieldTotal - shieldBank;
        const shieldDirect = Math.min(remShield, directLoss);
        directLoss -= shieldDirect;
        bribeBlocked = shieldBank + shieldDirect;
        if (bribeBlocked > 0) {
          notes.push('Bribe Shield blocked ' + bribeBlocked);
        }
      }

      // 8. Apply Regular Penalties & Divisions (with Bank 50% share on division losses)
      const effBankPenalties = shieldableBankPenalties + unshieldableBankPenalties;
      const totalPenalties = effBankPenalties + directLoss;
      const rawAfterPen = e.workingScore - totalPenalties;
      const afterPen = allowNeg ? rawAfterPen : Math.max(0, rawAfterPen);
      const floorSaved = (!allowNeg && rawAfterPen < 0) ? Math.abs(rawAfterPen) : 0;
      const regActualLost = Math.max(0, e.workingScore - afterPen);
      const regBankLoss = Math.max(0, regActualLost - directLoss);

      let postPenaltyScore = afterPen;
      let roundBankLoss = regBankLoss;
      let divisionLoss = 0;
      let divisionBankGain = 0;
      let magnetCollisionType = null;

      if (halved) {
        postPenaltyScore = afterPen > 0 ? Math.ceil(afterPen / 2) : afterPen;
        divisionLoss = Math.max(0, afterPen - postPenaltyScore);
        divisionBankGain = Math.ceil(divisionLoss * (rules.divisionBankSharePct / 100));
        roundBankLoss = regBankLoss + divisionBankGain;
      } else if (magnetCollided) {
        const divPost = afterPen > 0 ? Math.ceil(afterPen / rules.magnetCollisionDivisor) : afterPen;
        const divLoss = Math.max(0, afterPen - divPost);
        const flatPen = rules.magnetCollisionPenalty;
        if (divLoss > flatPen) {
          magnetCollisionType = 'div';
          postPenaltyScore = divPost;
          divisionLoss = divLoss;
          divisionBankGain = Math.ceil(divLoss * (rules.divisionBankSharePct / 100));
          roundBankLoss = regBankLoss + divisionBankGain;
          notes.push('Magnet Collision (÷' + rules.magnetCollisionDivisor + ' → -' + divLoss + (ctx.isBribe && e.bribePaid > 0 ? ', Bribe bypassed' : '') + ')');
        } else {
          magnetCollisionType = 'flat';
          postPenaltyScore = allowNeg ? (afterPen - flatPen) : Math.max(0, afterPen - flatPen);
          const flatActualLost = Math.max(0, afterPen - postPenaltyScore);
          roundBankLoss = regBankLoss + flatActualLost;
          notes.push('Magnet Collision -' + flatPen + (ctx.isBribe && e.bribePaid > 0 ? ' (Bribe bypassed)' : ''));
        }
      }

      let bankContrib = e.depositPlaced + e.bribePaid + e.snitchFeePaid + roundBankLoss;
      if (ctx.isHunters && impCaught && e.isImp) {
        const postDepBase = e.oldScore + e.depositMaturedPaid - e.depositPlaced;
        const resetBaseForFine = postDepBase - e.snitchFeePaid;
        const jailPost = allowNeg ? (resetBaseForFine - sr.hunters.impFine) : Math.max(0, resetBaseForFine - sr.hunters.impFine);
        const actualFine = Math.max(0, resetBaseForFine - jailPost);
        bankContrib = e.depositPlaced + e.bribePaid + e.snitchFeePaid + actualFine;
      }

      return {
        ...e,
        absentPenaltyApplied: 0,
        bonuses: bonuses,
        bankBonus: 0,
        bankPenalties: effBankPenalties,
        directLoss: directLoss,
        rpsLoss: rpsLoss,
        snitchLoss: snitchLoss,
        penalties: totalPenalties,
        bribeBlocked: bribeBlocked,
        halved: halved,
        magnetCollisionType: magnetCollisionType,
        afterPen: afterPen,
        floorSaved: floorSaved,
        divisionLoss: divisionLoss,
        divisionBankGain: divisionBankGain,
        doubleTieCapped: doubleTieCapped,
        postPenaltyScore: postPenaltyScore,
        bankContrib: bankContrib,
        birthdayBonus: 0,
        birthdayTriggerScore: null,
        birthdayBlockedByDeposit: false,
        trophiesBought: 0,
        trophiesSpent: 0,
        newTrophies: e.oldTrophies,
        newScore: postPenaltyScore + bonuses,
        delta: (postPenaltyScore + bonuses) - e.oldScore,
        notes: notes
      };
    });

    // 8. PASS 2: PRIZE BANK ACCUMULATION & EXACT / NEAR AVG PAYOUTS
    const roundBankAdded = rules.enablePrizeBank
      ? records.reduce(function (sum, r) { return sum + (r.bankContrib || 0); }, 0)
      : 0;
    const timing = state.settings.prizeBankTiming;
    const availablePot = timing === 'beforeLosses' ? bankAfterMaturity : (bankAfterMaturity + roundBankAdded);

    const activeRecords = records.filter(function (r) { return !r.absent; });
    const activeNonImpRecords = activeRecords.filter(function (r) { return !r.isImp; });
    const exactHitters = activeRecords.filter(function (r) { return r.dist === 0; });
    const nearHitters = eff.nearAvgRange > 0
      ? activeRecords.filter(function (r) { return r.dist > 0 && r.dist <= eff.nearAvgRange; })
      : [];

    let prizeBankPaid = 0;
    let bankPayoutType = null;
    let bankPayoutWinners = [];
    let bankPayoutIncludesImp = false;

    const singlePlayerBlockedPot = rules.noBankPayoutOnSinglePlayer && N <= 1;

    if (rules.enablePrizeBank && !ctx.isExtreme && !singlePlayerBlockedPot) {
      if (exactHitters.length > 0) {
        bankPayoutType = 'exact';
        bankPayoutWinners = exactHitters.map(function (r) { return r.name; });
        bankPayoutIncludesImp = exactHitters.some(function (r) { return r.isImp; });
        if (availablePot > 0) {
          const share = Math.ceil(availablePot / exactHitters.length);
          prizeBankPaid = availablePot;
          exactHitters.forEach(function (r) {
            r.bonuses += share;
            r.bankBonus = (r.bankBonus || 0) + share;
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
          const nearPot = Math.ceil(availablePot * (rules.nearAvgPotPercent / 100));
          const share = Math.ceil(nearPot / nearHitters.length);
          prizeBankPaid = nearPot;
          nearHitters.forEach(function (r) {
            r.bonuses += share;
            r.bankBonus = (r.bankBonus || 0) + share;
            r.notes.push(nearHitters.length > 1 ? 'Near Avg Bank +' + share + ' (split)' : 'Near Avg Bank +' + share);
          });
        } else {
          nearHitters.forEach(function (r) { r.notes.push('Near Avg (Bank 0)'); });
        }
      }
    } else if (rules.enablePrizeBank && !ctx.isExtreme && singlePlayerBlockedPot && exactHitters.length > 0) {
      exactHitters.forEach(function (r) { r.notes.push('Single player (no Bank payout)'); });
    }

    const potAfterAvgPayout = rules.enablePrizeBank
      ? (timing === 'beforeLosses' ? (availablePot - prizeBankPaid) + roundBankAdded : (availablePot - prizeBankPaid))
      : prizeBankBefore;

    activeNonImpRecords.forEach(function (r) {
      r.newScore = r.postPenaltyScore + r.bonuses;
      r.delta = r.newScore - r.oldScore;
      if (r.notes.length === 0) r.notes.push('No change');
    });

    // 9. PASS 3: IMPOSTOR RESET, HUNTERS JAIL / EXTREME BONUS / POT PAYOUT
    const K = activeNonImpRecords.length;
    const impRec = records.find(function (r) { return r.isImp; });
    let impPotTaken = 0;
    let impPassiveVals = null;
    let impPassiveRaw = null;
    let impMathText = '';

    if (N === 0) {
      impMathText = 'No active players — no Imp.';
    } else if (rules.noImpOnSinglePlayer && N === 1) {
      impMathText = 'Only 1 active player — no Impostor & no Pot payouts this round.';
    } else if (!impRec) {
      impMathText = 'No Imp this round (all active players tied in distance from A).';
    } else {
      const preResetNotes = impRec.notes.slice();
      impRec.preResetNotes = preResetNotes;
      impRec.notes = [];
      if (preResetNotes.length > 0) {
        impRec.notes.push('Pre-reset: ' + preResetNotes.join(', ') + ' → reset');
      }

      const postDepositBase = impRec.oldScore + impRec.depositMaturedPaid - impRec.depositPlaced;
      const nonRefBribe = (ctx.isBribe && sr.bribe.nonRefundableForImp) ? impRec.bribePaid : 0;
      const resetBase = postDepositBase - nonRefBribe - impRec.snitchFeePaid;
      if (impRec.depositMaturedPaid > 0) impRec.notes.push('Deposit Matured +' + impRec.depositMaturedPaid);
      if (impRec.depositBankrupted) impRec.notes.push('Deposit Bankrupted (0 paid)');
      if (impRec.depositPlaced > 0) impRec.notes.push('Deposit -' + impRec.depositPlaced + ' (locked in Bank)');
      if (nonRefBribe > 0) impRec.notes.push('Upfront Bribe -' + nonRefBribe + ' (non-refundable)');
      if (impRec.snitchFeePaid > 0) impRec.notes.push('Snitch Fee -' + impRec.snitchFeePaid);

      const computePassive = function (availPot) {
        if (K === 0) return { raw: 0, actual: 0, taken: 0, vals: [], sumVals: 0 };
        const mode = state.settings.impPayoutMode;
        const excludeBank = rules.impExcludeBankFromAvg;
        const vals = activeNonImpRecords.map(function (r) {
          const bankAmt = excludeBank ? (r.bankBonus || 0) : 0;
          if (mode === 'net') return Math.max(0, (r.newScore - bankAmt) - r.oldScore);
          return Math.max(0, r.bonuses - bankAmt);
        });
        const sumVals = vals.reduce(function (a, b) { return a + b; }, 0);
        const raw = Math.ceil(sumVals / K);
        if (rules.impPayoutFromPot && rules.enablePrizeBank) {
          if (rules.impPayoutPotCapMode === 'cap') {
            const actual = Math.min(raw, Math.max(0, availPot));
            return { raw: raw, actual: actual, taken: actual, vals: vals, sumVals: sumVals };
          } else {
            const taken = Math.min(raw, Math.max(0, availPot));
            return { raw: raw, actual: raw, taken: taken, vals: vals, sumVals: sumVals };
          }
        }
        return { raw: raw, actual: raw, taken: 0, vals: vals, sumVals: sumVals };
      };

      if (ctx.isHunters && impCaught) {
        const jailPost = allowNeg ? (resetBase - sr.hunters.impFine) : Math.max(0, resetBase - sr.hunters.impFine);
        impRec.notes.push('Caught by Hunters! Jail Fine -' + sr.hunters.impFine + ' to Bank');
        let extraPayout = 0;
        if (!sr.hunters.jailCancelsImpPayout) {
          const p = computePassive(potAfterAvgPayout);
          impPassiveVals = p.vals;
          impPassiveRaw = p.raw;
          extraPayout = p.actual;
          impPotTaken = p.taken;
          impRec.notes.push('Imp Payout +' + p.actual + (p.taken > 0 ? ' (from pot)' : ''));
        }
        impRec.bonuses = extraPayout;
        impRec.newScore = jailPost + extraPayout;
        impRec.delta = impRec.newScore - impRec.oldScore;
        impMathText = 'Imp: ' + impRec.name + ' CAUGHT by ' + hunterNames.join(', ') + '! Fined -' + sr.hunters.impFine + ' to Bank' +
          (sr.hunters.jailCancelsImpPayout ? ' (passive payout canceled in jail).' : ' (+' + extraPayout + ' passive).');
      } else if (ctx.isExtreme) {
        let extBonus = sr.extreme.impBonus;
        let extPotTaken = 0;
        if (sr.extreme.impBonusFromPot && rules.enablePrizeBank) {
          if (rules.impPayoutPotCapMode === 'cap') {
            extBonus = Math.min(extBonus, Math.max(0, potAfterAvgPayout));
            extPotTaken = extBonus;
          } else {
            extPotTaken = Math.min(extBonus, Math.max(0, potAfterAvgPayout));
          }
        }
        impRec.notes.push('Extreme Imp Bonus +' + extBonus + (extPotTaken > 0 ? ' (from pot)' : ''));

        let passiveActual = 0;
        if (!sr.extreme.replacesImpPassive) {
          const p = computePassive(potAfterAvgPayout - extPotTaken);
          impPassiveVals = p.vals;
          impPassiveRaw = p.raw;
          passiveActual = p.actual;
          impPotTaken = extPotTaken + p.taken;
          impRec.notes.push('Imp Payout +' + p.actual + (p.taken > 0 ? ' (from pot)' : ''));
        } else {
          impPotTaken = extPotTaken;
        }

        impRec.bonuses = extBonus + passiveActual;
        impRec.newScore = resetBase + impRec.bonuses;
        impRec.delta = impRec.newScore - impRec.oldScore;
        impMathText = 'Imp: ' + impRec.name + ' (Extreme) earns +' + extBonus +
          (passiveActual > 0 ? ' + ' + passiveActual + ' passive' : '') +
          (impPotTaken > 0 ? ' (' + impPotTaken + ' from pot)' : '') + '.';
      } else {
        const p = computePassive(potAfterAvgPayout);
        impPassiveVals = p.vals;
        impPassiveRaw = p.raw;
        impPotTaken = p.taken;
        impRec.bonuses = p.actual;
        impRec.newScore = resetBase + p.actual;
        impRec.delta = impRec.newScore - impRec.oldScore;

        if (K === 0) {
          impRec.notes.push('Imp Payout +0 (no active non-Imp)');
          impMathText = 'Imp: ' + impRec.name + ' (num ' + impRec.number + ', dist ' + impRec.dist + ') | K = 0 -> +0.';
        } else {
          const cappedNote = (rules.impPayoutFromPot && rules.enablePrizeBank && p.actual < p.raw)
            ? ' (capped by pot from ' + p.raw + ')'
            : (p.taken > 0 ? ' (stolen from pot)' : '');
          impRec.notes.push('Imp Payout +' + p.actual + cappedNote);
          const modeLabel = (state.settings.impPayoutMode === 'net' ? 'net gains' : 'positive bonuses') +
            (rules.impExcludeBankFromAvg ? ', excl. Prize Bank' : '');
          impMathText = 'Imp: ' + impRec.name + ' (num ' + impRec.number + ', dist ' + impRec.dist + ') = ceil((' +
            p.vals.join(' + ') + ') / ' + K + ') = ' + p.raw +
            (p.actual < p.raw ? ' → capped to ' + p.actual + ' by pot' : (p.taken > 0 ? ' (stolen from pot)' : '')) +
            ' (' + modeLabel + ')';
        }
      }
    }

    const potAfterImp = rules.enablePrizeBank
      ? Math.max(0, potAfterAvgPayout - impPotTaken)
      : prizeBankBefore;

    // 10. PASS 4: BIRTHDAY BONUS ("000" -> +1,001 FROM BANK AT END OF CALCULATIONS, ONLY IF NO ACTIVE DEPOSIT)
    let birthdayBankPaid = 0;
    const birthdayEvents = [];
    if (rules.enableBirthdayBonus && rules.birthdayBonusAmount > 0) {
      activeRecords.forEach(function (r) {
        if (r.newScore > 0 && (r.newScore % 1000 === 0) && r.nextDeposit) {
          r.birthdayBlockedByDeposit = true;
          r.notes.push('Birthday 000 skipped (active deposit)');
        }
      });
      const birthdayEligible = activeRecords.filter(function (r) {
        return r.newScore > 0 && (r.newScore % 1000 === 0) && !r.nextDeposit;
      });
      if (birthdayEligible.length > 0) {
        const wanted = rules.birthdayBonusAmount;
        let perPlayer = wanted;
        if (rules.enablePrizeBank) {
          const totalWanted = wanted * birthdayEligible.length;
          if (potAfterImp >= totalWanted) {
            perPlayer = wanted;
            birthdayBankPaid = totalWanted;
          } else if (potAfterImp > 0) {
            perPlayer = Math.floor(potAfterImp / birthdayEligible.length);
            birthdayBankPaid = perPlayer * birthdayEligible.length;
          } else {
            perPlayer = 0;
            birthdayBankPaid = 0;
          }
        }
        birthdayEligible.forEach(function (r) {
          const triggerScore = r.newScore;
          r.birthdayTriggerScore = triggerScore;
          r.birthdayBonus = perPlayer;
          r.newScore += perPlayer;
          r.delta = r.newScore - r.oldScore;
          if (perPlayer > 0) {
            r.notes.push('Birthday 000! +' + perPlayer + (perPlayer < wanted ? ' (capped by Bank)' : ''));
          } else {
            r.notes.push('Birthday 000! (Bank empty)');
          }
          birthdayEvents.push({
            playerId: r.id,
            playerName: r.name,
            triggerScore: triggerScore,
            amount: perPlayer,
            capped: perPlayer < wanted
          });
        });
      }
    }

    const prizeBankAfter = rules.enablePrizeBank
      ? Math.max(0, potAfterImp - birthdayBankPaid)
      : prizeBankBefore;

    // 11. PASS 5: AUTOMATIC TROPHY PURCHASE (20,000+, +5,000 EACH ADDITIONAL TROPHY)
    const trophyEvents = [];
    records.forEach(function (r) {
      let tCount = r.oldTrophies || 0;
      let bought = 0;
      let spent = 0;
      while (r.newScore >= rules.trophyBaseCost + tCount * rules.trophyCostIncrement) {
        const cost = rules.trophyBaseCost + tCount * rules.trophyCostIncrement;
        r.newScore -= cost;
        spent += cost;
        tCount += 1;
        bought += 1;
      }
      r.trophiesBought = bought;
      r.trophiesSpent = spent;
      r.newTrophies = tCount;
      if (bought > 0) {
        r.delta = r.newScore - r.oldScore;
        r.notes.push('Auto Trophy 🏆 ×' + bought + ' (-' + spent + ')');
        trophyEvents.push({
          playerId: r.id,
          playerName: r.name,
          bought: bought,
          spent: spent,
          newTrophies: tCount,
          nextCost: rules.trophyBaseCost + tCount * rules.trophyCostIncrement
        });
      }
    });

    return {
      error: null,
      day: state.day,
      weekday: ctx.weekday,
      slot: ctx.slot,
      roundNumber: state.roundNumber,
      specialId: ctx.specialId,
      specialLabel: ctx.specialMeta.icon + ' ' + ctx.specialMeta.en,
      snitchActive: ctx.snitchActive,
      remDivisor: eff.remainderDivisor,
      N: N,
      S: S,
      rem: rem,
      A: A,
      K: K,
      impName: impRec ? impRec.name : null,
      impTieNames: impTieNames,
      doubleTieCappedNames: doubleTieCappedNames,
      impCaught: impCaught,
      hunterNames: hunterNames,
      impPotTaken: impPotTaken,
      impExcludeBankFromAvg: rules.impExcludeBankFromAvg,
      impPassiveVals: impPassiveVals,
      impPassiveRaw: impPassiveRaw,
      impMathText: impMathText,
      rpsWinGain: rpsWinGain,
      rpsLoseAmt: rpsLoseAmt,
      prizeBankBefore: prizeBankBefore,
      depositPayoutTotal: depositPayoutTotal,
      depositBankruptcy: depositBankruptcy,
      depositTotalOwed: depositTotalOwed,
      depositEvents: depositEvents,
      roundBankAdded: roundBankAdded,
      prizeBankPaid: prizeBankPaid,
      birthdayBankPaid: birthdayBankPaid,
      birthdayEvents: birthdayEvents,
      trophyEvents: trophyEvents,
      prizeBankAfter: prizeBankAfter,
      bankPayoutType: bankPayoutType,
      bankPayoutWinners: bankPayoutWinners,
      bankPayoutIncludesImp: bankPayoutIncludesImp,
      bribeCollisionEvents: bribeCollisionEvents,
      snitchEvents: snitchEvents,
      records: records
    };
  };
})(window);
