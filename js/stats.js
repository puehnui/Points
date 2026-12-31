(function (global) {
  'use strict';
  const Scorer = global.Scorer;

  const StatsUI = {
    chartMode: 'scores', // 'scores' | 'bank' | 'swings'
    highlightPlayerId: null,
    sortKey: 'score',
    sortDir: 'desc',
    bound: false,
    lastState: null
  };

  function bindStatsEvents() {
    if (StatsUI.bound) return;
    StatsUI.bound = true;

    const modeChips = document.getElementById('chartModeChips');
    if (modeChips) {
      modeChips.addEventListener('click', function (e) {
        const btn = e.target.closest('button[data-chart-mode]');
        if (!btn) return;
        StatsUI.chartMode = btn.getAttribute('data-chart-mode');
        modeChips.querySelectorAll('button[data-chart-mode]').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
        if (StatsUI.lastState) renderChart(StatsUI.lastState);
      });
    }

    const chartBox = document.getElementById('scoreChartContainer');
    if (chartBox) {
      chartBox.addEventListener('click', function (e) {
        const pill = e.target.closest('[data-legend-pid]');
        if (!pill) return;
        const pid = pill.getAttribute('data-legend-pid');
        StatsUI.highlightPlayerId = (StatsUI.highlightPlayerId === pid) ? null : pid;
        if (StatsUI.lastState) renderChart(StatsUI.lastState);
      });
    }

    const table = document.getElementById('statsPlayerTable');
    if (table) {
      table.addEventListener('click', function (e) {
        const th = e.target.closest('th[data-sort]');
        if (!th) return;
        const key = th.getAttribute('data-sort');
        if (StatsUI.sortKey === key) {
          StatsUI.sortDir = StatsUI.sortDir === 'desc' ? 'asc' : 'desc';
        } else {
          StatsUI.sortKey = key;
          StatsUI.sortDir = (key === 'name' || key === 'avgDist') ? 'asc' : 'desc';
        }
        if (StatsUI.lastState) Scorer.renderStats(StatsUI.lastState);
      });
    }
  }

  function renderChart(state) {
    const container = document.getElementById('scoreChartContainer');
    if (!container) return;

    const history = state.history || [];
    if (history.length === 0) {
      container.innerHTML = '<div class="muted">Save at least 1 round to see interactive charts.</div>';
      return;
    }

    const chrono = history.slice().reverse();
    const W = 720, H = 240, padL = 56, padR = 18, padT = 18, padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    if (StatsUI.chartMode === 'bank') {
      const bankPts = [typeof chrono[0].prizeBankBefore === 'number' ? chrono[0].prizeBankBefore : 0];
      chrono.forEach(function (h) {
        bankPts.push(typeof h.prizeBankAfter === 'number' ? h.prizeBankAfter : bankPts[bankPts.length - 1]);
      });
      const maxY = Math.max(100, Math.max.apply(null, bankPts));
      const n = bankPts.length;
      const xOf = function (i) { return n <= 1 ? padL : padL + (i / (n - 1)) * plotW; };
      const yOf = function (v) { return padT + plotH - (v / maxY) * plotH; };

      let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block;" role="img" aria-label="Prize Bank History">';
      for (let g = 0; g <= 4; g++) {
        const val = Math.round((g / 4) * maxY);
        const y = yOf(val);
        svg += '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="var(--border-light)" stroke-width="1"/>';
        svg += '<text x="' + (padL - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" font-size="11" fill="var(--text-subtle)">' + val.toLocaleString('en-US') + '</text>';
      }
      const linePts = bankPts.map(function (v, i) { return xOf(i).toFixed(1) + ',' + yOf(v).toFixed(1); }).join(' ');
      const areaPts = padL + ',' + (padT + plotH) + ' ' + linePts + ' ' + xOf(n - 1).toFixed(1) + ',' + (padT + plotH);
      svg += '<polygon points="' + areaPts + '" fill="rgba(234, 179, 8, 0.18)"/>';
      svg += '<polyline fill="none" stroke="#eab308" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="' + linePts + '"/>';
      bankPts.forEach(function (v, i) {
        if (n <= 25 || i === n - 1 || i === 0) {
          svg += '<circle cx="' + xOf(i).toFixed(1) + '" cy="' + yOf(v).toFixed(1) + '" r="3.5" fill="#ca8a04"><title>' + (i === 0 ? 'Start' : 'R' + chrono[i - 1].roundNumber) + ': ' + v.toLocaleString('en-US') + ' pts</title></circle>';
        }
      });
      svg += '<text x="' + padL + '" y="' + (H - 6) + '" font-size="11" fill="var(--text-subtle)">Start</text>';
      svg += '<text x="' + (W - padR) + '" y="' + (H - 6) + '" text-anchor="end" font-size="11" fill="var(--text-subtle)">R' + chrono[chrono.length - 1].roundNumber + '</text>';
      svg += '</svg>';
      container.innerHTML = svg + '<div class="muted" style="margin-top:6px;font-size:12px;">Peak Prize Bank: <strong>' + Math.max.apply(null, bankPts).toLocaleString('en-US') + ' pts</strong> · Current: <strong>' + state.prizeBank.toLocaleString('en-US') + ' pts</strong></div>';
      return;
    }

    if (StatsUI.chartMode === 'swings') {
      const swings = chrono.map(function (h) {
        const totalAbs = (h.records || []).reduce(function (s, r) { return s + Math.abs(r.delta || 0); }, 0);
        return { round: h.roundNumber, val: totalAbs, special: h.specialLabel || '' };
      });
      const maxY = Math.max(100, Math.max.apply(null, swings.map(function (x) { return x.val; })));
      const barW = Math.max(4, Math.min(34, (plotW / Math.max(1, swings.length)) - 4));
      const step = plotW / Math.max(1, swings.length);

      let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block;" role="img" aria-label="Round Swings Chart">';
      for (let g = 0; g <= 4; g++) {
        const val = Math.round((g / 4) * maxY);
        const y = padT + plotH - (val / maxY) * plotH;
        svg += '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="var(--border-light)" stroke-width="1"/>';
        svg += '<text x="' + (padL - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" font-size="11" fill="var(--text-subtle)">' + val.toLocaleString('en-US') + '</text>';
      }
      swings.forEach(function (s, i) {
        const h = (s.val / maxY) * plotH;
        const x = padL + i * step + (step - barW) / 2;
        const y = padT + plotH - h;
        svg += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(2, h).toFixed(1) + '" rx="3" fill="var(--accent)"><title>R' + s.round + (s.special ? ' (' + s.special + ')' : '') + ': ' + s.val.toLocaleString('en-US') + ' total pts moved</title></rect>';
      });
      svg += '<text x="' + padL + '" y="' + (H - 6) + '" font-size="11" fill="var(--text-subtle)">R' + swings[0].round + '</text>';
      svg += '<text x="' + (W - padR) + '" y="' + (H - 6) + '" text-anchor="end" font-size="11" fill="var(--text-subtle)">R' + swings[swings.length - 1].round + '</text>';
      svg += '</svg>';
      const avgSwing = Math.round(swings.reduce(function (a, b) { return a + b.val; }, 0) / swings.length);
      const maxSwing = swings.slice().sort(function (a, b) { return b.val - a.val; })[0];
      container.innerHTML = svg + '<div class="muted" style="margin-top:6px;font-size:12px;">Total points moved per round (Σ|Δ|) · Avg: <strong>' + avgSwing.toLocaleString('en-US') + '</strong> · Wildest: <strong>R' + maxSwing.round + ' (' + maxSwing.val.toLocaleString('en-US') + ')</strong></div>';
      return;
    }

    // Default: Player Scores Multi-line Chart
    const pointsByPlayer = {};
    state.players.forEach(function (p) {
      const firstRec = chrono[0].records ? chrono[0].records.find(function (r) { return r.id === p.id; }) : null;
      const startScore = firstRec ? firstRec.oldScore : 0;
      pointsByPlayer[p.id] = [startScore];
    });

    chrono.forEach(function (round) {
      state.players.forEach(function (p) {
        const rec = round.records ? round.records.find(function (r) { return r.id === p.id; }) : null;
        const arr = pointsByPlayer[p.id];
        arr.push(rec ? rec.newScore : arr[arr.length - 1]);
      });
    });

    const numSteps = chrono.length + 1;
    let minY = 0, maxY = 100;
    Object.keys(pointsByPlayer).forEach(function (pid) {
      pointsByPlayer[pid].forEach(function (val) {
        if (val < minY) minY = val;
        if (val > maxY) maxY = val;
      });
    });
    if (maxY === minY) maxY = minY + 100;

    const xOf = function (i) {
      return numSteps <= 1 ? padL : padL + (i / (numSteps - 1)) * plotW;
    };
    const yOf = function (v) {
      return padT + plotH - ((v - minY) / (maxY - minY)) * plotH;
    };

    let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block;" role="img" aria-label="Score Progression Chart">';

    for (let g = 0; g <= 4; g++) {
      const val = Math.round(minY + (g / 4) * (maxY - minY));
      const y = yOf(val);
      svg += '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="var(--border-light)" stroke-width="1"/>';
      svg += '<text x="' + (padL - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" font-size="11" fill="var(--text-subtle)">' + val.toLocaleString('en-US') + '</text>';
    }

    svg += '<text x="' + padL + '" y="' + (H - 6) + '" font-size="11" fill="var(--text-subtle)">Start</text>';
    svg += '<text x="' + (W - padR) + '" y="' + (H - 6) + '" text-anchor="end" font-size="11" fill="var(--text-subtle)">R' + chrono[chrono.length - 1].roundNumber + '</text>';

    const hl = StatsUI.highlightPlayerId;
    state.players.forEach(function (p, idx) {
      const color = p.color || Scorer.PLAYER_COLORS[idx % Scorer.PLAYER_COLORS.length];
      const arr = pointsByPlayer[p.id];
      const isDim = hl && hl !== p.id;
      const strokeW = (hl && hl === p.id) ? '3.5' : '2.4';
      const opacity = isDim ? '0.18' : '1';
      const pts = arr.map(function (v, i) { return xOf(i).toFixed(1) + ',' + yOf(v).toFixed(1); }).join(' ');
      svg += '<polyline fill="none" stroke="' + color + '" stroke-width="' + strokeW + '" opacity="' + opacity + '" stroke-linejoin="round" stroke-linecap="round" points="' + pts + '"/>';
      const lastX = xOf(arr.length - 1).toFixed(1);
      const lastY = yOf(arr[arr.length - 1]).toFixed(1);
      svg += '<circle cx="' + lastX + '" cy="' + lastY + '" r="' + (isDim ? '3' : '4.5') + '" fill="' + color + '" opacity="' + opacity + '"><title>' + Scorer.esc(p.name) + ': ' + p.score.toLocaleString('en-US') + ' pts</title></circle>';
    });

    svg += '</svg>';

    let legend = '<div class="chart-legend">';
    state.players.forEach(function (p, idx) {
      const color = p.color || Scorer.PLAYER_COLORS[idx % Scorer.PLAYER_COLORS.length];
      const cls = 'legend-pill' + (hl ? (hl === p.id ? ' highlighted' : ' dimmed') : '');
      legend += '<button type="button" class="' + cls + '" data-legend-pid="' + Scorer.esc(p.id) + '">' +
        '<span class="player-dot" style="background:' + color + ';margin-right:2px;"></span>' +
        Scorer.esc(p.name) + ' (' + p.score.toLocaleString('en-US') + ')' +
      '</button>';
    });
    legend += '</div><div class="muted" style="font-size:11.5px;margin-top:4px;">Tip: Click any player pill to isolate their line.</div>';

    container.innerHTML = svg + legend;
  }

  Scorer.renderStats = function (state) {
    StatsUI.lastState = state;
    bindStatsEvents();

    const countEl = document.getElementById('statsRoundsCount');
    const hlGrid = document.getElementById('statsHighlightsGrid');
    const awardsGrid = document.getElementById('statsAwardsGrid');
    const tbody = document.getElementById('statsPlayerBody');
    const emojiGrid = document.getElementById('statsEmojiMetaGrid');
    const specialGrid = document.getElementById('statsSpecialBreakdown');
    if (!hlGrid || !tbody) return;

    const history = state.history || [];
    if (countEl) countEl.textContent = history.length + (history.length === 1 ? ' round recorded' : ' rounds recorded');

    renderChart(state);

    const perPlayer = {};
    state.players.forEach(function (p) {
      perPlayer[p.id] = {
        player: p,
        rounds: 0,
        activeRounds: 0,
        absentRounds: 0,
        totalDelta: 0,
        totalAbsDelta: 0,
        bestDelta: null,
        worstDelta: null,
        impCount: 0,
        remHits: 0,
        avgWins: 0,
        distSum: 0,
        distCount: 0,
        steals: 0,
        collisions: 0,
        curStreak: 0,
        bestPosStreak: 0,
        emojiCounts: {}
      };
    });

    const emojiStats = {};
    Scorer.EMOJIS.forEach(function (em) {
      emojiStats[em.id] = { em: em, picks: 0, deltaSum: 0, collisions: 0 };
    });

    const specialCounts = {};
    Object.keys(Scorer.SPECIAL_ROUNDS).forEach(function (sid) {
      specialCounts[sid] = { count: 0, swingSum: 0 };
    });

    let biggestGain = null;
    let biggestDrop = null;
    let totalBankPaid = 0;
    let peakBank = state.prizeBank || 0;
    let totalSnitchHits = 0;
    let totalSnitchAttempts = 0;

    // Traverse chronologically so streaks compute naturally
    const chrono = history.slice().reverse();
    chrono.forEach(function (h) {
      if (typeof h.prizeBankPaid === 'number') totalBankPaid += h.prizeBankPaid;
      if (typeof h.prizeBankAfter === 'number' && h.prizeBankAfter > peakBank) peakBank = h.prizeBankAfter;
      if (typeof h.prizeBankBefore === 'number' && h.prizeBankBefore > peakBank) peakBank = h.prizeBankBefore;

      const sid = (h.specialId && specialCounts[h.specialId]) ? h.specialId : 'none';
      const roundSwing = (h.records || []).reduce(function (s, r) { return s + Math.abs(r.delta || 0); }, 0);
      specialCounts[sid].count++;
      specialCounts[sid].swingSum += roundSwing;

      if (Array.isArray(h.snitchEvents)) {
        h.snitchEvents.forEach(function (ev) {
          totalSnitchAttempts++;
          if (ev.hit) {
            totalSnitchHits++;
            if (perPlayer[ev.snitcherId]) perPlayer[ev.snitcherId].steals++;
          }
        });
      }

      (h.records || []).forEach(function (r) {
        const st = perPlayer[r.id];
        if (!st) return;
        st.rounds++;
        st.totalDelta += r.delta;
        st.totalAbsDelta += Math.abs(r.delta);
        if (st.bestDelta === null || r.delta > st.bestDelta) st.bestDelta = r.delta;
        if (st.worstDelta === null || r.delta < st.worstDelta) st.worstDelta = r.delta;

        if (r.delta > 0) {
          st.curStreak = st.curStreak > 0 ? st.curStreak + 1 : 1;
          if (st.curStreak > st.bestPosStreak) st.bestPosStreak = st.curStreak;
        } else if (r.delta < 0) {
          st.curStreak = st.curStreak < 0 ? st.curStreak - 1 : -1;
        } else {
          st.curStreak = 0;
        }

        if (!biggestGain || r.delta > biggestGain.delta) biggestGain = { name: r.name, delta: r.delta, round: h.roundNumber };
        if (!biggestDrop || r.delta < biggestDrop.delta) biggestDrop = { name: r.name, delta: r.delta, round: h.roundNumber };

        if (r.absent) {
          st.absentRounds++;
          return;
        }

        st.activeRounds++;
        if (r.isImp) st.impCount++;
        if (r.remainder === h.rem) st.remHits++;
        if (typeof r.dist === 'number') {
          st.distSum += r.dist;
          st.distCount++;
        }
        const notes = Array.isArray(r.notes) ? r.notes : [];
        if (notes.some(function (n) { return n.startsWith('Avg +'); })) st.avgWins++;
        if (notes.some(function (n) { return n.startsWith('Magnet Steal'); })) st.steals++;
        const hadCollision = Boolean(r.halved || r.magnetCollisionType || notes.some(function (n) { return n.includes('Triangle'); }));
        if (hadCollision) st.collisions++;

        if (r.emoji) {
          st.emojiCounts[r.emoji] = (st.emojiCounts[r.emoji] || 0) + 1;
          if (emojiStats[r.emoji]) {
            emojiStats[r.emoji].picks++;
            emojiStats[r.emoji].deltaSum += r.delta;
            if (hadCollision) emojiStats[r.emoji].collisions++;
          }
        }
      });
    });

    const sortedByRank = state.players.slice().sort(function (a, b) {
      const td = (b.trophies || 0) - (a.trophies || 0);
      return td !== 0 ? td : (b.score - a.score);
    });
    const leader = sortedByRank[0];
    const allStats = Object.values(perPlayer);
    const mostImp = allStats.slice().sort(function (a, b) { return b.impCount - a.impCount; })[0];

    // Highlights
    const tiles = [
      {
        label: 'Current Leader',
        value: leader ? leader.name : '—',
        sub: leader ? (((leader.trophies || 0) > 0 ? ('🏆×' + leader.trophies + ' · ') : '') + leader.score.toLocaleString('en-US') + ' pts') : ''
      },
      {
        label: 'Biggest Gain',
        value: biggestGain ? ('+' + Math.max(0, biggestGain.delta).toLocaleString('en-US')) : '—',
        sub: biggestGain ? (biggestGain.name + ' (R' + biggestGain.round + ')') : 'No rounds'
      },
      {
        label: 'Biggest Drop',
        value: biggestDrop ? biggestDrop.delta.toLocaleString('en-US') : '—',
        sub: biggestDrop ? (biggestDrop.name + ' (R' + biggestDrop.round + ')') : 'No rounds'
      },
      {
        label: 'Total Bank Paid',
        value: totalBankPaid.toLocaleString('en-US') + ' pts',
        sub: 'Peak: ' + peakBank.toLocaleString('en-US') + ' · Now: ' + state.prizeBank.toLocaleString('en-US')
      },
      {
        label: 'Snitch Accuracy',
        value: totalSnitchAttempts > 0 ? Math.round((totalSnitchHits / totalSnitchAttempts) * 100) + '%' : '—',
        sub: totalSnitchAttempts > 0 ? (totalSnitchHits + ' / ' + totalSnitchAttempts + ' hits') : 'No snitches yet'
      }
    ];

    hlGrid.innerHTML = tiles.map(function (t) {
      return '<div class="stat-tile">' +
        '<div class="stat-label">' + Scorer.esc(t.label) + '</div>' +
        '<div class="stat-value">' + Scorer.esc(t.value) + '</div>' +
        '<div class="stat-sub">' + Scorer.esc(t.sub) + '</div>' +
      '</div>';
    }).join('');

    // Hall of Fame / Fun Awards
    if (awardsGrid) {
      if (history.length === 0) {
        awardsGrid.innerHTML = '<div class="muted">Play a few rounds to unlock Hall of Fame awards!</div>';
      } else {
        const activePlayers = allStats.filter(function (s) { return s.activeRounds > 0; });
        const sniper = activePlayers.filter(function (s) { return s.distCount > 0; })
          .sort(function (a, b) { return (a.distSum / a.distCount) - (b.distSum / b.distCount); })[0];
        const psychic = activePlayers.slice()
          .sort(function (a, b) { return (b.remHits / b.activeRounds) - (a.remHits / a.activeRounds); })[0];
        const hotHand = allStats.slice().sort(function (a, b) { return b.bestPosStreak - a.bestPosStreak; })[0];
        const pickpocket = allStats.slice().sort(function (a, b) { return b.steals - a.steals; })[0];
        const collisionKing = allStats.slice().sort(function (a, b) { return b.collisions - a.collisions; })[0];
        const rollercoaster = allStats.filter(function (s) { return s.rounds > 0; })
          .sort(function (a, b) { return (b.totalAbsDelta / b.rounds) - (a.totalAbsDelta / a.rounds); })[0];
        const ghost = allStats.slice().sort(function (a, b) { return b.absentRounds - a.absentRounds; })[0];

        const awards = [];
        if (sniper) {
          awards.push({ icon: '🎯', title: 'Sniper', winner: sniper.player.name, desc: 'Avg dist ' + (sniper.distSum / sniper.distCount).toFixed(1) + ' from A' });
        }
        if (psychic && psychic.remHits > 0) {
          awards.push({ icon: '🔮', title: 'Psychic', winner: psychic.player.name, desc: Math.round((psychic.remHits / psychic.activeRounds) * 100) + '% remainder hits (' + psychic.remHits + '/' + psychic.activeRounds + ')' });
        }
        if (mostImp && mostImp.impCount > 0) {
          awards.push({ icon: '🗡️', title: 'Master Impostor', winner: mostImp.player.name, desc: mostImp.impCount + '× Impostor' });
        }
        if (hotHand && hotHand.bestPosStreak >= 2) {
          awards.push({ icon: '🔥', title: 'Hot Streak', winner: hotHand.player.name, desc: hotHand.bestPosStreak + ' positive rounds in a row' });
        }
        if (pickpocket && pickpocket.steals > 0) {
          awards.push({ icon: '🧲', title: 'Pickpocket', winner: pickpocket.player.name, desc: pickpocket.steals + ' magnet/snitch steals' });
        }
        if (collisionKing && collisionKing.collisions > 0) {
          awards.push({ icon: '💥', title: 'Collision Magnet', winner: collisionKing.player.name, desc: collisionKing.collisions + ' emoji collisions' });
        }
        if (rollercoaster) {
          awards.push({ icon: '🎢', title: 'Rollercoaster', winner: rollercoaster.player.name, desc: '±' + Math.round(rollercoaster.totalAbsDelta / rollercoaster.rounds).toLocaleString('en-US') + ' avg swing/round' });
        }
        if (ghost && ghost.absentRounds > 0) {
          awards.push({ icon: '👻', title: 'Ghost', winner: ghost.player.name, desc: ghost.absentRounds + ' absent round' + (ghost.absentRounds === 1 ? '' : 's') });
        }

        awardsGrid.innerHTML = awards.length > 0 ? awards.map(function (a) {
          return '<div class="award-card">' +
            '<div class="award-icon">' + a.icon + '</div>' +
            '<div>' +
              '<div class="award-title">' + Scorer.esc(a.title) + '</div>' +
              '<div class="award-winner">' + Scorer.esc(a.winner) + '</div>' +
              '<div class="award-desc">' + Scorer.esc(a.desc) + '</div>' +
            '</div>' +
          '</div>';
        }).join('') : '<div class="muted">Play more rounds to unlock awards!</div>';
      }
    }

    // Sortable Player Breakdown
    const rows = state.players.map(function (p) {
      const st = perPlayer[p.id];
      const avgDelta = st.rounds > 0 ? Math.round(st.totalDelta / st.rounds) : 0;
      const remPct = st.activeRounds > 0 ? Math.round((st.remHits / st.activeRounds) * 100) : -1;
      const avgDist = st.distCount > 0 ? (st.distSum / st.distCount) : 9999;
      let topEmoji = '—';
      let topCnt = 0;
      Object.keys(st.emojiCounts).forEach(function (eid) {
        if (st.emojiCounts[eid] > topCnt) {
          topCnt = st.emojiCounts[eid];
          topEmoji = Scorer.EMOJI_MAP[eid] ? (Scorer.EMOJI_MAP[eid].unicode + ' (' + topCnt + ')') : eid;
        }
      });
      return {
        player: p,
        st: st,
        score: p.score,
        avgDelta: avgDelta,
        best: st.bestDelta !== null ? st.bestDelta : -999999,
        worst: st.worstDelta !== null ? st.worstDelta : 999999,
        imp: st.impCount,
        remPct: remPct,
        avgDist: avgDist,
        streak: st.curStreak,
        topEmoji: topEmoji
      };
    });

    const dir = StatsUI.sortDir === 'asc' ? 1 : -1;
    rows.sort(function (a, b) {
      if (StatsUI.sortKey === 'name') return a.player.name.localeCompare(b.player.name) * dir;
      return ((a[StatsUI.sortKey] || 0) - (b[StatsUI.sortKey] || 0)) * dir;
    });

    // Update header sort indicators
    document.querySelectorAll('#statsPlayerTable th[data-sort]').forEach(function (th) {
      const base = th.textContent.replace(/ [▲▼]$/, '');
      if (th.getAttribute('data-sort') === StatsUI.sortKey) {
        th.textContent = base + (StatsUI.sortDir === 'asc' ? ' ▲' : ' ▼');
      } else {
        th.textContent = base;
      }
    });

    tbody.innerHTML = rows.map(function (row) {
      const p = row.player;
      const st = row.st;
      let streakStr = '—';
      if (st.curStreak >= 2) streakStr = '<span class="delta-pos">🔥' + st.curStreak + '</span>';
      else if (st.curStreak === 1) streakStr = '<span class="delta-pos">+1</span>';
      else if (st.curStreak <= -2) streakStr = '<span class="delta-neg">❄️' + Math.abs(st.curStreak) + '</span>';
      else if (st.curStreak === -1) streakStr = '<span class="delta-neg">-1</span>';

      return '<tr>' +
        '<td><span class="player-dot" style="background:' + Scorer.esc(p.color) + ';"></span><strong>' + Scorer.esc(p.name) + '</strong>' + ((p.trophies || 0) > 0 ? '<span class="trophy-badge">🏆' + p.trophies + '</span>' : '') + '</td>' +
        '<td class="num"><strong>' + p.score.toLocaleString('en-US') + '</strong></td>' +
        '<td class="num">' + (st.rounds > 0 ? Scorer.fmtDelta(row.avgDelta) : '—') + '</td>' +
        '<td class="num">' + (st.bestDelta !== null ? Scorer.fmtDelta(st.bestDelta) : '—') + '</td>' +
        '<td class="num">' + (st.worstDelta !== null ? Scorer.fmtDelta(st.worstDelta) : '—') + '</td>' +
        '<td class="num">' + st.impCount + '</td>' +
        '<td class="num">' + (row.remPct >= 0 ? (row.remPct + '%') : '—') + '</td>' +
        '<td class="num">' + (st.distCount > 0 ? row.avgDist.toFixed(1) : '—') + '</td>' +
        '<td class="num">' + streakStr + '</td>' +
        '<td class="num">' + Scorer.esc(row.topEmoji) + '</td>' +
      '</tr>';
    }).join('');

    // Emoji Meta Grid
    if (emojiGrid) {
      const totalPicks = Object.values(emojiStats).reduce(function (s, x) { return s + x.picks; }, 0);
      if (totalPicks === 0) {
        emojiGrid.innerHTML = '<div class="muted">No emoji data yet.</div>';
      } else {
        const sortedEmojis = Object.values(emojiStats).sort(function (a, b) { return b.picks - a.picks; });
        emojiGrid.innerHTML = sortedEmojis.map(function (item) {
          const pct = Math.round((item.picks / totalPicks) * 100);
          const avgD = item.picks > 0 ? Math.round(item.deltaSum / item.picks) : 0;
          return '<div class="emoji-meta-card">' +
            '<div class="row-between">' +
              '<strong>' + item.em.unicode + ' ' + Scorer.esc(item.em.label) + '</strong>' +
              '<span class="muted">' + item.picks + '× (' + pct + '%)</span>' +
            '</div>' +
            '<div class="meta-bar-track"><div class="meta-bar-fill" style="width:' + pct + '%;"></div></div>' +
            '<div class="row-between" style="font-size:12px;">' +
              '<span class="muted">Avg Δ: ' + (item.picks > 0 ? Scorer.fmtDelta(avgD) : '—') + '</span>' +
              '<span class="muted">' + (item.collisions > 0 ? ('💥 ' + item.collisions) : '') + '</span>' +
            '</div>' +
          '</div>';
        }).join('');
      }
    }

    // Special Rounds Breakdown
    if (specialGrid) {
      if (history.length === 0) {
        specialGrid.innerHTML = '<div class="muted">No rounds played yet.</div>';
      } else {
        specialGrid.innerHTML = Object.keys(Scorer.SPECIAL_ROUNDS).map(function (sid) {
          const meta = Scorer.SPECIAL_ROUNDS[sid];
          const data = specialCounts[sid];
          const avgSw = data.count > 0 ? Math.round(data.swingSum / data.count) : 0;
          return '<div class="stat-tile">' +
            '<div class="stat-label">' + meta.icon + ' ' + Scorer.esc(meta.en) + '</div>' +
            '<div class="stat-value">' + data.count + '</div>' +
            '<div class="stat-sub">' + (data.count > 0 ? ('Avg swing: ' + avgSw.toLocaleString('en-US')) : 'Not played yet') + '</div>' +
          '</div>';
        }).join('');
      }
    }
  };

  Scorer.buildHistoryCsv = function (state) {
    const rows = [['Round', 'Day', 'Weekday', 'Slot', 'SpecialRound', 'Sum', 'Remainder', 'Average', 'PrizeBankAfter', 'Player', 'IsImp', 'Absent', 'Number', 'RemGuess', 'Emoji', 'Bribe', 'OldScore', 'NewScore', 'Delta', 'Notes']];
    const escCsv = function (v) {
      const s = String(v == null ? '' : v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    state.history.slice().reverse().forEach(function (h) {
      (h.records || []).forEach(function (r) {
        const wdName = (typeof h.weekday === 'number' && Scorer.WEEKDAYS[h.weekday]) ? Scorer.WEEKDAYS[h.weekday].shortEn : '';
        rows.push([
          h.roundNumber, h.day, wdName, h.slot, h.specialId || 'none', h.S, h.rem, h.A, h.prizeBankAfter,
          r.name, r.isImp ? 'YES' : 'NO', r.absent ? 'YES' : 'NO',
          r.absent ? '' : r.number, r.absent ? '' : r.remainder, r.absent ? '' : r.emoji,
          r.bribePaid || 0, r.oldScore, r.newScore, r.delta, (r.notes || []).join('; ')
        ]);
      });
    });
    return rows.map(function (row) { return row.map(escCsv).join(','); }).join('\n');
  };
})(window);
