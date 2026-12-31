(function (global) {
  'use strict';
  const Scorer = global.Scorer;

  function renderScoreChart(state) {
    const container = document.getElementById('scoreChartContainer');
    if (!container) return;

    const history = state.history || [];
    if (history.length === 0) {
      container.innerHTML = '<div class="muted">Save at least 1 round to see the score progression chart.</div>';
      return;
    }

    // Chronological order (oldest -> newest)
    const chrono = history.slice().reverse();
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

    const W = 680, H = 230, padL = 52, padR = 16, padT = 16, padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const xOf = function (i) {
      return numSteps <= 1 ? padL : padL + (i / (numSteps - 1)) * plotW;
    };
    const yOf = function (v) {
      return padT + plotH - ((v - minY) / (maxY - minY)) * plotH;
    };

    let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block;" role="img" aria-label="Score Progression Chart">';

    // Horizontal grid lines (4 intervals)
    for (let g = 0; g <= 4; g++) {
      const val = Math.round(minY + (g / 4) * (maxY - minY));
      const y = yOf(val);
      svg += '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="var(--border-light)" stroke-width="1"/>';
      svg += '<text x="' + (padL - 6) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" font-size="11" fill="var(--text-subtle)">' + val + '</text>';
    }

    // X-axis start & end labels
    svg += '<text x="' + padL + '" y="' + (H - 6) + '" font-size="11" fill="var(--text-subtle)">Start</text>';
    svg += '<text x="' + (W - padR) + '" y="' + (H - 6) + '" text-anchor="end" font-size="11" fill="var(--text-subtle)">R' + chrono[chrono.length - 1].roundNumber + '</text>';

    // Player lines
    state.players.forEach(function (p, idx) {
      const color = p.color || Scorer.PLAYER_COLORS[idx % Scorer.PLAYER_COLORS.length];
      const arr = pointsByPlayer[p.id];
      const pts = arr.map(function (v, i) { return xOf(i).toFixed(1) + ',' + yOf(v).toFixed(1); }).join(' ');
      svg += '<polyline fill="none" stroke="' + color + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="' + pts + '"/>';
      // End dot
      const lastX = xOf(arr.length - 1).toFixed(1);
      const lastY = yOf(arr[arr.length - 1]).toFixed(1);
      svg += '<circle cx="' + lastX + '" cy="' + lastY + '" r="4" fill="' + color + '"/>';
    });

    svg += '</svg>';

    // Legend
    let legend = '<div class="chart-legend">';
    state.players.forEach(function (p, idx) {
      const color = p.color || Scorer.PLAYER_COLORS[idx % Scorer.PLAYER_COLORS.length];
      legend += '<span><span class="player-dot" style="background:' + color + ';"></span>' + Scorer.esc(p.name) + ' (' + p.score + ')</span>';
    });
    legend += '</div>';

    container.innerHTML = svg + legend;
  }

  Scorer.renderStats = function (state) {
    const countEl = document.getElementById('statsRoundsCount');
    const hlGrid = document.getElementById('statsHighlightsGrid');
    const tbody = document.getElementById('statsPlayerBody');
    if (!hlGrid || !tbody) return;

    const history = state.history || [];
    if (countEl) countEl.textContent = history.length + (history.length === 1 ? ' round' : ' rounds');

    renderScoreChart(state);

    const perPlayer = {};
    state.players.forEach(function (p) {
      perPlayer[p.id] = {
        player: p,
        rounds: 0,
        activeRounds: 0,
        totalDelta: 0,
        bestDelta: null,
        worstDelta: null,
        impCount: 0,
        remHits: 0,
        avgWins: 0,
        emojiCounts: {}
      };
    });

    let biggestGain = null;
    let biggestDrop = null;
    let totalBankPaid = 0;

    history.forEach(function (h) {
      if (typeof h.prizeBankPaid === 'number') totalBankPaid += h.prizeBankPaid;
      (h.records || []).forEach(function (r) {
        const st = perPlayer[r.id];
        if (!st) return;
        st.rounds++;
        st.totalDelta += r.delta;
        if (st.bestDelta === null || r.delta > st.bestDelta) st.bestDelta = r.delta;
        if (st.worstDelta === null || r.delta < st.worstDelta) st.worstDelta = r.delta;

        if (!biggestGain || r.delta > biggestGain.delta) biggestGain = { name: r.name, delta: r.delta, round: h.roundNumber };
        if (!biggestDrop || r.delta < biggestDrop.delta) biggestDrop = { name: r.name, delta: r.delta, round: h.roundNumber };

        if (!r.absent) {
          st.activeRounds++;
          if (r.isImp) st.impCount++;
          if (r.remainder === h.rem) st.remHits++;
          if (Array.isArray(r.notes) && r.notes.some(function (n) { return n.startsWith('Avg +'); })) st.avgWins++;
          if (r.emoji) st.emojiCounts[r.emoji] = (st.emojiCounts[r.emoji] || 0) + 1;
        }
      });
    });

    const sortedPlayers = state.players.slice().sort(function (a, b) {
      const td = (b.trophies || 0) - (a.trophies || 0);
      return td !== 0 ? td : (b.score - a.score);
    });
    const leader = sortedPlayers[0];
    const mostImp = Object.values(perPlayer).sort(function (a, b) { return b.impCount - a.impCount; })[0];

    const tiles = [
      {
        label: 'Current Leader',
        value: leader ? leader.name : '—',
        sub: leader ? (((leader.trophies || 0) > 0 ? ('🏆×' + leader.trophies + ' · ') : '') + leader.score + ' pts') : ''
      },
      {
        label: 'Biggest Gain',
        value: biggestGain ? ('+' + Math.max(0, biggestGain.delta)) : '—',
        sub: biggestGain ? (biggestGain.name + ' (R' + biggestGain.round + ')') : 'No rounds'
      },
      {
        label: 'Biggest Drop',
        value: biggestDrop ? String(biggestDrop.delta) : '—',
        sub: biggestDrop ? (biggestDrop.name + ' (R' + biggestDrop.round + ')') : 'No rounds'
      },
      {
        label: 'Most Times Imp',
        value: (mostImp && mostImp.impCount > 0) ? mostImp.player.name : '—',
        sub: (mostImp && mostImp.impCount > 0) ? (mostImp.impCount + '× Imp') : 'None yet'
      },
      {
        label: 'Total Bank Paid',
        value: totalBankPaid + ' pts',
        sub: 'Current pot: ' + state.prizeBank + ' pts'
      }
    ];

    hlGrid.innerHTML = tiles.map(function (t) {
      return '<div class="stat-tile">' +
        '<div class="stat-label">' + Scorer.esc(t.label) + '</div>' +
        '<div class="stat-value">' + Scorer.esc(t.value) + '</div>' +
        '<div class="stat-sub">' + Scorer.esc(t.sub) + '</div>' +
      '</div>';
    }).join('');

    tbody.innerHTML = sortedPlayers.map(function (p) {
      const st = perPlayer[p.id];
      const avgDelta = st.rounds > 0 ? Math.round(st.totalDelta / st.rounds) : 0;
      let topEmoji = '—';
      let topCnt = 0;
      Object.keys(st.emojiCounts).forEach(function (eid) {
        if (st.emojiCounts[eid] > topCnt) {
          topCnt = st.emojiCounts[eid];
          topEmoji = Scorer.EMOJI_MAP[eid] ? (Scorer.EMOJI_MAP[eid].unicode + ' (' + topCnt + ')') : eid;
        }
      });

      return '<tr>' +
        '<td><span class="player-dot" style="background:' + Scorer.esc(p.color) + ';"></span><strong>' + Scorer.esc(p.name) + '</strong></td>' +
        '<td class="num">' + (st.rounds > 0 ? Scorer.fmtDelta(avgDelta) : '—') + '</td>' +
        '<td class="num">' + (st.bestDelta !== null ? Scorer.fmtDelta(st.bestDelta) : '—') + '</td>' +
        '<td class="num">' + (st.worstDelta !== null ? Scorer.fmtDelta(st.worstDelta) : '—') + '</td>' +
        '<td class="num">' + st.impCount + '</td>' +
        '<td class="num">' + st.remHits + '</td>' +
        '<td class="num">' + st.avgWins + '</td>' +
        '<td class="num">' + Scorer.esc(topEmoji) + '</td>' +
      '</tr>';
    }).join('');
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
