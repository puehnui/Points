(function (global) {
  'use strict';
  const Scorer = global.Scorer;
  const Sync = Scorer.Sync;
  const esc = Scorer.esc;
  const fmtDelta = Scorer.fmtDelta;

  const App = {
    state: Scorer.createDefaultState(),
    prefs: Scorer.loadPrefs(),
    formInputs: {},
    currentActor: 'Player 1',
    lastPreviewCalc: null,
    activeTab: 'play',
    quickEditDraft: null
  };

  function resolveTheme(prefTheme) {
    if (prefTheme === 'dark' || prefTheme === 'light') return prefTheme;
    return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  }

  function applyPrefs() {
    const resolved = resolveTheme(App.prefs.theme);
    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.setAttribute('data-accent', App.prefs.accent || 'slate');
    document.body.classList.toggle('compact', Boolean(App.prefs.compact));

    const themeBtn = document.getElementById('btnQuickTheme');
    if (themeBtn) themeBtn.textContent = resolved === 'dark' ? '☀️' : '🌙';

    const selTheme = document.getElementById('selectTheme');
    const selAccent = document.getElementById('selectAccent');
    const selPoll = document.getElementById('selectAutoPoll');
    const chkCompact = document.getElementById('chkCompactMode');
    if (selTheme) selTheme.value = App.prefs.theme;
    if (selAccent) selAccent.value = App.prefs.accent;
    if (selPoll) selPoll.value = String(App.prefs.autoPollSec);
    if (chkCompact) chkCompact.checked = Boolean(App.prefs.compact);

    Sync.setupAutoPoll(App, App.prefs.autoPollSec);
  }

  App.addAudit = function (action, details) {
    App.state.auditLog.unshift({
      ts: new Date().toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
      actor: App.currentActor || 'Spectator / Admin',
      action: action,
      details: details
    });
  };

  App.updatePayloadSizeIndicator = function () {
    const pill = document.getElementById('payloadSizePill');
    if (!pill) return;
    const kb = (Scorer.getStateByteSize(App.state) / 1024).toFixed(1);
    pill.textContent = kb + ' KB';
  };

  App.showGlobalError = function (msg) {
    const box = document.getElementById('globalErrorBox');
    if (!box) return;
    box.textContent = msg || '';
    box.classList.toggle('hidden', !msg);
  };

  App.showRoundError = function (msg) {
    const box = document.getElementById('roundErrorBox');
    if (!box) return;
    box.textContent = msg || '';
    box.classList.toggle('hidden', !msg);
  };

  App.showSyncNotice = function (msg) {
    const box = document.getElementById('syncNoticeBox');
    if (!box) return;
    box.textContent = msg || '';
    box.classList.toggle('hidden', !msg);
  };

  App.updateSyncStatus = function (pillText, detailText, mode) {
    const pill = document.getElementById('syncStatusPill');
    const lastEl = document.getElementById('syncLastTime');
    const copyBtn = document.getElementById('btnCopySyncLink');
    if (pill) {
      pill.textContent = pillText;
      pill.className = 'pill' + (mode ? ' ' + mode : '');
    }
    if (lastEl && detailText !== undefined) lastEl.textContent = detailText;
    if (copyBtn) copyBtn.disabled = !Sync.isReady();
  };

  App.saveState = function (skipCloudPush) {
    App.state.rev = (App.state.rev || 0) + 1;
    App.state.updatedAt = Date.now();
    Scorer.safeSetStorage(Scorer.STORAGE_KEY, JSON.stringify(App.state));
    App.updatePayloadSizeIndicator();
    if (Sync.isReady() && !skipCloudPush) {
      Sync.push(App, false);
    }
  };

  App.ensureFormInputs = function () {
    App.state.players.forEach(function (p) {
      if (!App.formInputs[p.id]) {
        App.formInputs[p.id] = {
          absent: false, number: '', remainder: null, emoji: null,
          bribe: '', snitchTarget: '', snitchEmoji: '',
          depositAmount: '', depositTerm: ''
        };
      }
    });
  };

  App.resetFormInputs = function () {
    App.formInputs = {};
    App.ensureFormInputs();
  };

  function switchTab(tabName) {
    App.activeTab = tabName;
    document.querySelectorAll('.tab-btn').forEach(function (btn) {
      const isAct = btn.getAttribute('data-tab') === tabName;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-panel').forEach(function (panel) {
      panel.classList.toggle('hidden', panel.id !== 'tab-' + tabName);
    });

    if (tabName === 'shop') renderShop();
    if (tabName === 'rules') renderRulesTab();
    if (tabName === 'stats') Scorer.renderStats(App.state);
    if (tabName === 'history') { renderHistory(); renderAuditLog(); }
    if (tabName === 'settings') renderSettings();
  }

  function renderActorSelect() {
    const sel = document.getElementById('selectActor');
    const options = App.state.players.map(function (p) { return p.name; }).concat(['Spectator / Admin']);
    if (!options.includes(App.currentActor)) {
      App.currentActor = options[0];
      Scorer.safeSetStorage(Scorer.ACTOR_KEY, App.currentActor);
    }
    sel.innerHTML = options.map(function (name) {
      return '<option value="' + esc(name) + '"' + (name === App.currentActor ? ' selected' : '') + '>' + esc(name) + '</option>';
    }).join('');
  }

  function renderStandings() {
    const ctx = Scorer.getEffectiveRoundContext(App.state);
    const rules = ctx.rules;

    const bankPill = document.getElementById('prizeBankPill');
    bankPill.textContent = 'Prize Bank: ' + App.state.prizeBank + ' pts';
    bankPill.classList.toggle('hidden', !rules.enablePrizeBank);

    const spPill = document.getElementById('activeSpecialPill');
    if (spPill) {
      if (ctx.specialId !== 'none') {
        spPill.textContent = ctx.specialMeta.icon + ' ' + ctx.specialMeta.en;
        spPill.classList.remove('hidden');
      } else {
        spPill.classList.add('hidden');
      }
    }

    const customBadge = document.getElementById('customRulesBadge');
    if (customBadge) customBadge.classList.toggle('hidden', !Scorer.hasCustomRules(App.state));

    document.getElementById('roundBanner').textContent =
      'Day ' + App.state.day + ' (' + ctx.weekdayMeta.en + ') — ' + App.state.slot +
      ' (Round ' + App.state.roundNumber + ')' +
      (ctx.snitchActive ? ' | 🕵️ Snitching ON' : '');

    const lastResult = App.state.history.length > 0 ? App.state.history[0] : null;
    const sorted = App.state.players.slice().sort(function (a, b) {
      const td = (b.trophies || 0) - (a.trophies || 0);
      return td !== 0 ? td : (b.score - a.score);
    });
    const tbody = document.getElementById('standingsBody');

    tbody.innerHTML = sorted.map(function (p, rank) {
      let lastCell = '<span class="delta-zero">—</span>';
      let lastImpTag = '';
      if (lastResult && Array.isArray(lastResult.records)) {
        const rec = lastResult.records.find(function (r) { return r.id === p.id; });
        if (rec) {
          lastCell = fmtDelta(rec.delta);
          if (rec.isImp) lastImpTag = '<span class="imp-badge">LAST IMP</span>';
        }
      }
      const trophyTag = (p.trophies || 0) > 0 ? ('<span class="trophy-badge">🏆×' + p.trophies + '</span>') : '';
      const ttTag = p.timeTurn ? '<span class="item-badge" title="Holds Time Turn (משחזר)">⏱️</span>' : '';
      let depTag = '';
      if (p.deposit) {
        depTag = p.deposit.roundsRemaining <= 0
          ? '<span class="deposit-badge">💸 Matures (+' + p.deposit.payout + ')</span>'
          : '<span class="deposit-badge">💸 ' + p.deposit.amount + '→' + p.deposit.payout + ' (' + p.deposit.roundsRemaining + 'r)</span>';
      }
      return '<tr>' +
        '<td class="muted" style="width:28px;">' + (rank + 1) + '</td>' +
        '<td><span class="player-dot" style="background:' + esc(p.color) + ';"></span><strong>' + esc(p.name) + '</strong>' + trophyTag + ttTag + depTag + lastImpTag + '</td>' +
        '<td class="num">' + lastCell + '</td>' +
        '<td class="num"><strong>' + p.score + '</strong></td>' +
      '</tr>';
    }).join('');

    renderTimeTurnBanner();
  }

  function renderTimeTurnBanner() {
    const banner = document.getElementById('timeTurnBanner');
    if (!banner) return;
    const lastResult = App.state.history.length > 0 ? App.state.history[0] : null;
    if (!lastResult || !Array.isArray(lastResult.records)) {
      banner.classList.add('hidden');
      banner.innerHTML = '';
      return;
    }
    const eligible = App.state.players.filter(function (p) {
      if (!p.timeTurn) return false;
      const rec = lastResult.records.find(function (r) { return r.id === p.id; });
      return Boolean(rec && !rec.timeTurnUsed && !(rec.trophiesBought > 0));
    });
    if (eligible.length === 0) {
      banner.classList.add('hidden');
      banner.innerHTML = '';
      return;
    }
    banner.innerHTML = '<div class="row-between">' +
      '<div><strong>⏱️ Time Turn Ready (Round ' + lastResult.roundNumber + '):</strong> Revert your own score to pre-round before saving the next round.</div>' +
      '<div class="row-inline">' +
        eligible.map(function (p) {
          const rec = lastResult.records.find(function (r) { return r.id === p.id; });
          return '<button type="button" class="small primary" data-activate-timeturn="' + esc(p.id) + '">⏱️ ' + esc(p.name) + ' (' + p.score + '→' + rec.oldScore + ')</button>';
        }).join('') +
      '</div>' +
    '</div>';
    banner.classList.remove('hidden');
  }

  function renderQuickEdit() {
    if (!App.quickEditDraft) {
      App.quickEditDraft = Scorer.clonePlayers(App.state.players);
    }
    const list = document.getElementById('quickEditList');
    const canRemove = App.quickEditDraft.length > 2;

    list.innerHTML = App.quickEditDraft.map(function (p, idx) {
      return '<div class="row-inline" style="gap: 6px;">' +
        '<input type="color" data-edit-color="' + idx + '" value="' + esc(p.color) + '" title="Player Color">' +
        '<input type="text" data-edit-name="' + idx + '" value="' + esc(p.name) + '" placeholder="Player name" style="flex: 2; min-width: 100px;">' +
        '<input type="number" inputmode="numeric" data-edit-score="' + idx + '" value="' + p.score + '" title="Score" style="flex: 1; min-width: 76px;">' +
        '<input type="number" inputmode="numeric" min="0" data-edit-trophies="' + idx + '" value="' + (p.trophies || 0) + '" title="Trophies (🏆)" style="width: 58px;">' +
        (canRemove ? '<button type="button" class="danger small" data-remove-player="' + idx + '" title="Remove player">✕</button>' : '') +
      '</div>';
    }).join('');

    document.getElementById('inputPrizeBankOverride').value = App.state.prizeBank;
  }

  function renderSpecialBanners(ctx) {
    const spBox = document.getElementById('specialRoundBanner');
    const snBox = document.getElementById('snitchActiveBanner');
    const sr = ctx.sr;
    const eff = ctx.eff;

    if (ctx.specialId === 'none') {
      spBox.classList.add('hidden');
      spBox.textContent = '';
    } else {
      let desc = '';
      if (ctx.isExtraLarge) {
        desc = '🫈 Extra-Large Active: Range 0–' + eff.maxNumber + ' | Avg Bonus ×' + eff.avgBonusMultiplier +
          ' | Imp Proximity ±' + eff.impProximityRange + ' | Near-Avg Dist ' + eff.nearAvgRange;
      } else if (ctx.isHunters) {
        desc = '🙃 Hunters Active: Colliding with Imp on emojis loses nothing & wins +' + sr.hunters.reward +
          '! Caught Imp goes to jail (-' + sr.hunters.impFine + ' to Bank).';
      } else if (ctx.isExtreme) {
        desc = '⛰️ Extreme Active: Closest to Average lose -' + sr.extreme.closestPenalty +
          ' | Imp earns +' + sr.extreme.impBonus + ' | Avg bonus & Avg Bank payouts canceled!';
      } else if (ctx.isBribe) {
        desc = '💰 Bribe Active: Upfront bribe deducted to pot before calculations. Protects up to ' +
          sr.bribe.shieldMultiplier + '× losses (emoji collisions: strictly higher bribe wins, others lose).';
      } else if (ctx.isExtraSmall) {
        desc = '👶 Extra-Small Active: Range 0–' + eff.maxNumber + ' | Avg Bonus ×' + eff.avgBonusMultiplier +
          ' | Imp Proximity ±' + eff.impProximityRange + ' | Near-Avg Dist ' + eff.nearAvgRange;
      }
      spBox.textContent = desc;
      spBox.classList.remove('hidden');
    }

    if (ctx.snitchActive) {
      snBox.textContent = '🕵️ Snitching Active: Optional 4th field — Fee ' + ctx.rules.snitchFee +
        ' to Pot → guess a player + emoji to steal ' + ctx.rules.snitchStealAmount + '!';
      snBox.classList.remove('hidden');
    } else {
      snBox.classList.add('hidden');
      snBox.textContent = '';
    }

    const friBox = document.getElementById('fridayPickerBanner');
    if (friBox) {
      if (ctx.weekday === 5 && ctx.slot === '20:00') {
        const info = Scorer.getTrophyLeaderInfo(App.state.players);
        if (info.leaders.length > 0) {
          const names = info.leaders.map(function (p) { return p.name; }).join(' & ');
          friBox.textContent = '🏆 Friday Night (Shabbat) Special Picker: ' + names +
            (info.hasTrophies ? (' (' + info.maxTrophies + ' 🏆' + (info.isTie ? ' — tied, decide together!' : '') + ')') : ' (leading on score)') +
            ' chooses tonight\'s Special Round above!';
          friBox.classList.remove('hidden');
        } else {
          friBox.classList.add('hidden');
        }
      } else {
        friBox.classList.add('hidden');
      }
    }
  }

  function renderPlayerInputs() {
    const ctx = Scorer.getEffectiveRoundContext(App.state);
    const rules = ctx.rules;
    const eff = ctx.eff;
    const maxNum = eff.maxNumber;
    const remDiv = eff.remainderDivisor;
    const actualSteal = Math.min(rules.magnetStealAmount, rules.bankSoloBonus);

    document.getElementById('inputDay').value = App.state.day;
    document.getElementById('selectWeekday').value = String(ctx.weekday);
    document.getElementById('selectSpecialOverride').value = App.state.specialOverride || 'auto';
    const snOvrSel = document.getElementById('selectSnitchOverride');
    if (snOvrSel) snOvrSel.value = App.state.snitchOverride || 'auto';
    const snAutoOpt = document.getElementById('optSnitchAuto');
    if (snAutoOpt) {
      const modeHint = rules.snitchMode === 'off'
        ? 'Disabled in Settings'
        : (ctx.snitchAutoActive ? 'Currently ON — ' + App.state.slot : 'Currently OFF — ' + App.state.slot);
      snAutoOpt.textContent = 'Auto (' + modeHint + ')';
    }

    const slotSel = document.getElementById('selectSlot');
    const slots = App.state.settings.timeSlots || Scorer.DEFAULT_TIME_SLOTS;
    slotSel.innerHTML = slots.map(function (s) {
      const disabledSat = (rules.skipSaturdayMorning && ctx.weekday === 6 && s === '10:00') ? ' (skipped)' : '';
      return '<option value="' + esc(s) + '"' + (s === App.state.slot ? ' selected' : '') + '>' + esc(s + disabledSat) + '</option>';
    }).join('');

    renderSpecialBanners(ctx);

    document.getElementById('roundRuleHint').textContent =
      'Imp: farthest unique dist from A' +
      (rules.noImpOnSinglePlayer ? ' (no Imp if N=1)' : '') +
      (rules.impPayoutFromPot ? ' · Imp payout stolen from Pot' : '') +
      (eff.impProximityRange > 0 && !(ctx.isExtreme && ctx.sr.extreme.cancelImpProx) ? ' · Within ±' + eff.impProximityRange + ' loses -' + rules.impProximityPenalty : '') + '.';

    const container = document.getElementById('playerInputsContainer');
    const bankEmojis = Scorer.EMOJIS.filter(function (e) { return e.group === 'bank'; });
    const rpsEmojis = Scorer.EMOJIS.filter(function (e) { return e.group === 'rps'; });
    const magnetEmoji = Scorer.EMOJI_MAP.magnet;

    const remValues = [];
    for (let v = 0; v < remDiv; v++) remValues.push(v);

    container.innerHTML = App.state.players.map(function (p) {
      const inp = App.formInputs[p.id];
      const dis = inp.absent ? 'disabled' : '';

      const remButtons = remValues.map(function (v) {
        return '<button type="button" class="choice-btn' + (inp.remainder === v ? ' selected' : '') + '" data-pid="' + p.id + '" data-rem="' + v + '" ' + dis + '>' + v + '</button>';
      }).join('');

      const bankButtons = bankEmojis.map(function (em) {
        return '<button type="button" class="choice-btn emoji-btn' + (inp.emoji === em.id ? ' selected' : '') + '" data-pid="' + p.id + '" data-emoji="' + em.id + '" ' + dis + '>' +
          em.svg + '<span>' + em.label + '</span></button>';
      }).join('');

      const rpsButtons = rpsEmojis.map(function (em) {
        return '<button type="button" class="choice-btn emoji-btn' + (inp.emoji === em.id ? ' selected' : '') + '" data-pid="' + p.id + '" data-emoji="' + em.id + '" ' + dis + '>' +
          em.svg + '<span>' + em.label + '</span></button>';
      }).join('');

      const magnetButton = '<button type="button" class="choice-btn emoji-btn wide' + (inp.emoji === magnetEmoji.id ? ' selected' : '') + '" data-pid="' + p.id + '" data-emoji="' + magnetEmoji.id + '" ' + dis + '>' +
        magnetEmoji.svg +
        '<span>' + magnetEmoji.label + ' (Steal ' + actualSteal + ' / Miss -' + rules.magnetMissPenalty + ' / Collision max(÷' + rules.magnetCollisionDivisor + ', -' + rules.magnetCollisionPenalty + '))</span>' +
      '</button>';

      let depositHtml = '';
      if (rules.enableDeposits) {
        if (p.deposit && p.deposit.roundsRemaining > 0) {
          depositHtml = '<div class="extra-field-box">' +
            '<div class="muted">💸 <strong>Active Bank Deposit:</strong> ' + p.deposit.amount + ' → ' + p.deposit.payout +
            ' (' + p.deposit.roundsRemaining + ' round' + (p.deposit.roundsRemaining === 1 ? '' : 's') + ' left · max 1 active; forfeited if absent)</div>' +
          '</div>';
        } else {
          const maturingNote = (p.deposit && p.deposit.roundsRemaining <= 0)
            ? '<div class="muted" style="color: var(--pos); font-weight: 600; margin-bottom: 4px;">💸 Deposit matures this round (+' + p.deposit.payout + ' before calculations if Bank has enough)!</div>'
            : '';
          const effectivePreScore = p.score + ((p.deposit && p.deposit.roundsRemaining <= 0 && (!rules.enablePrizeBank || App.state.prizeBank >= p.deposit.payout)) ? p.deposit.payout : 0);
          const maxDep = Scorer.getMaxDeposit(effectivePreScore, rules);
          depositHtml = '<div class="extra-field-box">' +
            maturingNote +
            '<label class="field-label">💸 Bank Deposit / פיקדון (Optional · max ' + maxDep + ' [up to ' + rules.depositMaxPercent + '%, cap ' + rules.depositMaxAmount + '])</label>' +
            '<div class="snitch-grid">' +
              '<input type="number" inputmode="numeric" min="1" max="' + maxDep + '" data-pid="' + p.id + '" data-dep-amt="1" value="' + esc(inp.depositAmount) + '" placeholder="Amount (0–' + maxDep + ')" ' + dis + '>' +
              '<select data-pid="' + p.id + '" data-dep-term="1" ' + dis + '>' +
                '<option value="">— No Deposit —</option>' +
                '<option value="3"' + (String(inp.depositTerm) === '3' ? ' selected' : '') + '>3 rounds (×' + rules.depositMult3 + ')</option>' +
                '<option value="5"' + (String(inp.depositTerm) === '5' ? ' selected' : '') + '>5 rounds (×' + rules.depositMult5 + ')</option>' +
              '</select>' +
            '</div>' +
          '</div>';
        }
      }

      let bribeHtml = '';
      if (ctx.isBribe) {
        const maxBribeHint = rules.allowNegativeScores ? '0+' : ('0–' + Math.max(0, p.score));
        bribeHtml = '<div class="extra-field-box">' +
          '<label class="field-label">💰 Bribe (Optional, ' + maxBribeHint + ' · protects ' + ctx.sr.bribe.shieldMultiplier + '× losses)</label>' +
          '<input type="number" inputmode="numeric" min="0"' + (rules.allowNegativeScores ? '' : ' max="' + Math.max(0, p.score) + '"') +
            ' data-pid="' + p.id + '" data-bribe="1" value="' + esc(inp.bribe) + '" placeholder="0 (leave blank for no bribe)" ' + dis + '>' +
        '</div>';
      }

      let snitchHtml = '';
      if (ctx.snitchActive) {
        const targetOpts = '<option value="">— No Snitch —</option>' +
          App.state.players.filter(function (other) { return other.id !== p.id; }).map(function (other) {
            return '<option value="' + esc(other.id) + '"' + (inp.snitchTarget === other.id ? ' selected' : '') + '>' + esc(other.name) + '</option>';
          }).join('');
        const emojiOpts = '<option value="">— Pick Emoji —</option>' +
          Scorer.EMOJIS.map(function (em) {
            return '<option value="' + em.id + '"' + (inp.snitchEmoji === em.id ? ' selected' : '') + '>' + em.unicode + ' ' + em.label + '</option>';
          }).join('');

        snitchHtml = '<div class="extra-field-box">' +
          '<label class="field-label">🕵️ Snitch (Optional · Fee ' + rules.snitchFee + ' → Steal ' + rules.snitchStealAmount + ')</label>' +
          '<div class="snitch-grid">' +
            '<select data-pid="' + p.id + '" data-snitch-target="1" ' + dis + '>' + targetOpts + '</select>' +
            '<select data-pid="' + p.id + '" data-snitch-emoji="1" ' + dis + '>' + emojiOpts + '</select>' +
          '</div>' +
        '</div>';
      }

      const absPenPreview = Scorer.computeAbsentPenalty(p.score, rules);
      const trophyPill = (p.trophies || 0) > 0 ? '<span class="trophy-badge">🏆×' + p.trophies + '</span>' : '';
      const ttPill = p.timeTurn ? '<span class="item-badge">⏱️</span>' : '';

      return '<div class="player-card' + (inp.absent ? ' absent-card' : '') + '">' +
        '<div class="row-between">' +
          '<div>' +
            '<span class="player-dot" style="background:' + esc(p.color) + ';"></span>' +
            '<strong>' + esc(p.name) + '</strong>' + trophyPill + ttPill +
            '<span class="muted" style="margin-left: 6px;">(' + p.score + ' pts)</span>' +
          '</div>' +
          '<label class="absent-toggle">' +
            '<input type="checkbox" data-pid="' + p.id + '" data-absent="1"' + (inp.absent ? ' checked' : '') + '>' +
            'Absent (-' + absPenPreview + (p.deposit ? ', loses deposit' : '') + ')' +
          '</label>' +
        '</div>' +
        '<div class="input-grid">' +
          '<div>' +
            '<label class="field-label">Number (0–' + maxNum + ')</label>' +
            '<input type="number" inputmode="numeric" min="0" max="' + maxNum + '" data-pid="' + p.id + '" data-num="1" value="' + esc(inp.number) + '" placeholder="0–' + maxNum + '" ' + dis + '>' +
          '</div>' +
          '<div>' +
            '<label class="field-label">Remainder Guess (S % ' + remDiv + ')</label>' +
            '<div class="rem-group">' + remButtons + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="emoji-section-label">Bank of 4 (Solo +' + rules.bankSoloBonus + ' / Collision ÷2)</div>' +
        '<div class="emoji-grid-4">' + bankButtons + '</div>' +
        '<div class="emoji-section-label">Rock · Paper · Scissors (Solo +' + rules.rpsSoloBonus + ' / Battle ½ Avg / Tri -' + rules.rpsTrianglePenalty + ')</div>' +
        '<div class="emoji-grid-3">' + rpsButtons + '</div>' +
        '<div class="emoji-section-label">Magnet</div>' +
        '<div class="emoji-grid-1">' + magnetButton + '</div>' +
        depositHtml +
        bribeHtml +
        snitchHtml +
      '</div>';
    }).join('');
  }

  function renderWaExportBox(calc) {
    const container = document.getElementById('waExportContainer');
    const textarea = document.getElementById('waExportTextarea');
    if (!calc) {
      container.classList.add('hidden');
      textarea.value = '';
      return;
    }
    textarea.value = Scorer.buildHebrewWhatsAppMessage(App.state, calc);
    container.classList.remove('hidden');
  }

  function renderPreview(calc) {
    const box = document.getElementById('previewContainer');
    if (!calc) {
      box.classList.add('hidden');
      box.innerHTML = '';
      renderWaExportBox(null);
      return;
    }

    const remDiv = calc.remDivisor || 3;
    const wd = (typeof calc.weekday === 'number' && Scorer.WEEKDAYS[calc.weekday]) ? Scorer.WEEKDAYS[calc.weekday].shortEn + ' ' : '';
    const sp = (calc.specialId && calc.specialId !== 'none') ? (' · ' + calc.specialLabel) : '';
    const impPotStr = calc.impPotTaken > 0 ? (', -' + calc.impPotTaken + ' imp') : '';
    const depOutStr = calc.depositPayoutTotal > 0 ? (', -' + calc.depositPayoutTotal + ' deposits') : '';
    const bdayOutStr = calc.birthdayBankPaid > 0 ? (', -' + calc.birthdayBankPaid + ' birthday') : '';

    const rows = calc.records.map(function (r) {
      const choiceStr = r.absent
        ? 'Absent'
        : (r.number + ' (d=' + r.dist + ') | r=' + r.remainder + ' | ' + Scorer.EMOJI_MAP[r.emoji].unicode +
            (r.depositPlaced > 0 ? ' | 💸' + r.depositPlaced + '(' + r.depositTerm + 'r)' : '') +
            (r.bribePaid > 0 ? ' | 💰' + r.bribePaid : ''));
      const trophyStr = (r.trophiesBought > 0) ? ('<span class="trophy-badge">+🏆×' + r.trophiesBought + '</span>') : '';
      return '<tr>' +
        '<td><strong>' + esc(r.name) + '</strong>' + (r.isImp ? '<span class="imp-badge">IMP</span>' : '') + trophyStr +
        '<div class="muted" style="font-size:12px;">' + esc(choiceStr) + '</div></td>' +
        '<td style="font-size:12px;">' + esc(r.notes.join(', ')) + '</td>' +
        '<td class="num">' + r.oldScore + ' → <strong>' + r.newScore + '</strong><div>' + fmtDelta(r.delta) + '</div></td>' +
      '</tr>';
    }).join('');

    const bankruptHtml = calc.depositBankruptcy
      ? '<div class="error-box" style="margin-bottom:8px;">💥 Bank Bankruptcy! Bank (' + calc.prizeBankBefore + ') could not cover maturing deposits (' + calc.depositTotalOwed + ') — nobody paid, money stays in Bank.</div>'
      : '';

    box.innerHTML =
      '<div style="font-weight: 700; margin-bottom: 6px;">Preview: Day ' + calc.day + ' (' + esc(wd + calc.slot) + ') — Round ' + calc.roundNumber + esc(sp) + '</div>' +
      bankruptHtml +
      '<div class="muted" style="margin-bottom: 4px;">Active N = <strong>' + calc.N + '</strong> | Sum S = <strong>' + calc.S + '</strong> | S % ' + remDiv + ' = <strong>' + calc.rem + '</strong> | Avg A = <strong>' + calc.A + '</strong></div>' +
      '<div class="muted" style="margin-bottom: 4px;">Prize Bank: <strong>' + calc.prizeBankBefore + '</strong> (+' + calc.roundBankAdded + ' added, -' + calc.prizeBankPaid + ' paid' + depOutStr + impPotStr + bdayOutStr + ') → <strong>' + calc.prizeBankAfter + '</strong></div>' +
      '<div class="muted" style="margin-bottom: 8px;">' + esc(calc.impMathText) + '</div>' +
      '<div class="table-wrap"><table><thead><tr><th>Player</th><th>Breakdown</th><th class="num">Score</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
    box.classList.remove('hidden');
    renderWaExportBox(calc);
  }

  function renderHistory() {
    document.getElementById('historyCount').textContent = App.state.history.length;
    const list = document.getElementById('historyList');
    const filterEl = document.getElementById('inputHistoryFilter');
    const q = filterEl ? filterEl.value.trim().toLowerCase() : '';

    if (App.state.history.length === 0) {
      list.innerHTML = '<div class="muted">No saved rounds yet.</div>';
      return;
    }

    const filtered = App.state.history.map(function (h, idx) { return { h: h, idx: idx }; }).filter(function (item) {
      if (!q) return true;
      const h = item.h;
      const wd = (typeof h.weekday === 'number' && Scorer.WEEKDAYS[h.weekday]) ? Scorer.WEEKDAYS[h.weekday].en : '';
      const hay = ('day ' + h.day + ' ' + wd + ' ' + h.slot + ' r' + h.roundNumber + ' ' + (h.specialLabel || '') + ' ' + (h.impName || '') + ' ' +
        (h.records || []).map(function (r) { return r.name + ' ' + r.emoji + ' ' + (r.notes || []).join(' '); }).join(' ')).toLowerCase();
      return hay.includes(q);
    });

    if (filtered.length === 0) {
      list.innerHTML = '<div class="muted">No matching rounds found.</div>';
      return;
    }

    list.innerHTML = filtered.map(function (item) {
      const h = item.h;
      const idx = item.idx;
      const remDiv = h.remDivisor || 3;
      const wd = (typeof h.weekday === 'number' && Scorer.WEEKDAYS[h.weekday]) ? Scorer.WEEKDAYS[h.weekday].shortEn + ' ' : '';
      const spBadge = (h.specialId && h.specialId !== 'none' && h.specialLabel)
        ? ' <span class="pill special">' + esc(h.specialLabel) + '</span>' : '';
      const bankInfo = typeof h.prizeBankAfter === 'number' ? ' | Bank: ' + h.prizeBankBefore + ' → ' + h.prizeBankAfter : '';
      const lines = (h.records || []).map(function (r) {
        const em = Scorer.EMOJI_MAP[r.emoji] ? Scorer.EMOJI_MAP[r.emoji].unicode : r.emoji;
        const ch = r.absent ? 'Absent' : (r.number + ', r=' + r.remainder + ', ' + em);
        return '<div style="font-size: 13px; margin-top: 3px;">' +
          '<strong>' + esc(r.name) + '</strong>' + (r.isImp ? ' [IMP]' : '') + ': ' + esc(ch) + ' — ' +
          r.oldScore + ' → <strong>' + r.newScore + '</strong> (' + fmtDelta(r.delta) + ') ' +
          '<span class="muted">[' + esc((r.notes || []).join(', ')) + ']</span>' +
        '</div>';
      }).join('');

      return '<div class="history-item">' +
        '<div class="row-between">' +
          '<div><strong>Day ' + h.day + ' (' + esc(wd + h.slot) + ') — Round ' + h.roundNumber + '</strong>' + spBadge + '</div>' +
          '<div class="row-inline">' +
            '<span class="muted">S=' + h.S + ', S%' + remDiv + '=' + h.rem + ', A=' + h.A + esc(bankInfo) + '</span>' +
            '<button type="button" class="small" data-copy-history-he="' + idx + '">Copy WA (עברית)</button>' +
            '<button type="button" class="small" data-copy-history-en="' + idx + '">Copy EN</button>' +
          '</div>' +
        '</div>' + lines +
      '</div>';
    }).join('');
  }

  function renderAuditLog() {
    document.getElementById('auditCount').textContent = App.state.auditLog.length + ' entries';
    const list = document.getElementById('auditLogList');
    if (App.state.auditLog.length === 0) {
      list.innerHTML = '<div class="muted">No actions logged yet.</div>';
      return;
    }
    list.innerHTML = App.state.auditLog.map(function (item) {
      return '<div class="audit-item">' +
        '<div class="audit-meta">' + esc(item.ts) + ' · <strong>' + esc(item.actor) + '</strong> · ' + esc(item.action) + '</div>' +
        '<div>' + esc(item.details) + '</div>' +
      '</div>';
    }).join('');
  }

  function renderShop() {
    const sel = document.getElementById('selectShopPlayer');
    const statusBox = document.getElementById('shopPlayerStatus');
    const leaderBox = document.getElementById('shopTrophyLeaderBox');
    const grid = document.getElementById('shopItemsGrid');
    const ttList = document.getElementById('shopTimeTurnList');
    if (!sel || !grid) return;

    const rules = Scorer.getActiveRules(App.state);
    const prevSelected = sel.value;
    const actorPlayer = App.state.players.find(function (p) { return p.name === App.currentActor; });
    const chosenId = App.state.players.some(function (p) { return p.id === prevSelected; })
      ? prevSelected
      : (actorPlayer ? actorPlayer.id : App.state.players[0].id);

    sel.innerHTML = App.state.players.map(function (p) {
      return '<option value="' + esc(p.id) + '"' + (p.id === chosenId ? ' selected' : '') + '>' +
        esc(p.name) + ' (' + p.score + ' pts' + ((p.trophies || 0) > 0 ? ', 🏆×' + p.trophies : '') + ')' +
      '</option>';
    }).join('');

    const player = App.state.players.find(function (p) { return p.id === chosenId; }) || App.state.players[0];
    const nextTrophyCost = Scorer.getNextTrophyCost(player, rules);
    const depText = player.deposit
      ? ('💸 Active Deposit: ' + player.deposit.amount + ' → ' + player.deposit.payout + ' (' + (player.deposit.roundsRemaining <= 0 ? 'matures next round' : (player.deposit.roundsRemaining + 'r left')) + ')')
      : 'No active deposit';
    statusBox.innerHTML =
      '<strong>' + esc(player.name) + '</strong> — Score: <strong>' + player.score.toLocaleString('en-US') + '</strong> | ' +
      'Trophies: <strong>🏆 ' + (player.trophies || 0) + '</strong> (next at ' + nextTrophyCost.toLocaleString('en-US') + ') | ' +
      'Time Turn: <strong>' + (player.timeTurn ? '⏱️ Held (1/1)' : 'None (0/1)') + '</strong><br>' +
      '<span class="muted">' + esc(depText) + '</span>';

    const tInfo = Scorer.getTrophyLeaderInfo(App.state.players);
    if (tInfo.hasTrophies) {
      const names = tInfo.leaders.map(function (p) { return p.name; }).join(' & ');
      leaderBox.textContent = '🏆 Trophy Leader (Friday 20:00 Special Picker): ' + names + ' with ' + tInfo.maxTrophies + ' Trophy' + (tInfo.maxTrophies === 1 ? '' : 's') +
        (tInfo.isTie ? ' (tied on score too — decide together!)' : '.');
      leaderBox.classList.remove('hidden');
    } else {
      leaderBox.classList.add('hidden');
    }

    const canBuyTT = !player.timeTurn && player.score >= rules.timeTurnCost;
    const ttReason = player.timeTurn
      ? 'Already holding max 1 Time Turn'
      : (player.score < rules.timeTurnCost ? ('Need ' + (rules.timeTurnCost - player.score).toLocaleString('en-US') + ' more pts') : '');

    grid.innerHTML =
      '<div class="shop-item-card">' +
        '<div>' +
          '<div class="shop-item-title">🏆 Trophy (גביע)</div>' +
          '<div class="shop-item-price">Next Price: ' + nextTrophyCost.toLocaleString('en-US') + ' pts (+' + rules.trophyCostIncrement.toLocaleString('en-US') + ' per trophy)</div>' +
          '<div class="muted" style="margin-top: 4px;">Automatically purchased the moment you reach ' + nextTrophyCost.toLocaleString('en-US') + '+ pts at the end of a round! The Trophy Leader picks the Friday night (Shabbat) Special Round.</div>' +
        '</div>' +
        '<button type="button" disabled class="small">Auto-Purchased at ' + nextTrophyCost.toLocaleString('en-US') + '+ pts</button>' +
      '</div>' +
      '<div class="shop-item-card">' +
        '<div>' +
          '<div class="shop-item-title">⏱️ Time Turn — משחזר</div>' +
          '<div class="shop-item-price">Price: ' + rules.timeTurnCost.toLocaleString('en-US') + ' pts · Max 1 held</div>' +
          '<div class="muted" style="margin-top: 4px;">Buy before a round. Activate after results are posted (before the next round) to revert ONLY your own score back to what it was before the round (cannot undo a Trophy).</div>' +
        '</div>' +
        '<button type="button" class="primary small" data-buy-timeturn="' + esc(player.id) + '"' + (canBuyTT ? '' : ' disabled') + '>' +
          (canBuyTT ? ('Buy Time Turn (-' + rules.timeTurnCost.toLocaleString('en-US') + ' pts)') : esc(ttReason)) +
        '</button>' +
      '</div>' +
      '<div class="shop-item-card" style="grid-column: 1 / -1; border-style: dashed;">' +
        '<div class="muted" style="text-align: center;">🏪 More shop items coming soon!</div>' +
      '</div>';

    // Post-round Time Turn activation list
    const lastResult = App.state.history.length > 0 ? App.state.history[0] : null;
    if (!lastResult || !Array.isArray(lastResult.records)) {
      ttList.innerHTML = '<div class="muted">No saved rounds yet. Time Turn can be activated right after a round is saved.</div>';
      return;
    }

    const holders = App.state.players.filter(function (p) { return p.timeTurn; });
    if (holders.length === 0) {
      ttList.innerHTML = '<div class="muted">No player currently holds a Time Turn (⏱️).</div>';
      return;
    }

    ttList.innerHTML = holders.map(function (p) {
      const rec = lastResult.records.find(function (r) { return r.id === p.id; });
      if (!rec) {
        return '<div class="muted">' + esc(p.name) + ' holds a Time Turn, but was not in Round ' + lastResult.roundNumber + '.</div>';
      }
      if (rec.trophiesBought > 0) {
        return '<div class="row-between"><span><strong>' + esc(p.name) + '</strong> — Cannot undo a Trophy bought in Round ' + lastResult.roundNumber + '.</span><button type="button" class="small" disabled>Blocked (Trophy)</button></div>';
      }
      if (rec.timeTurnUsed) {
        return '<div class="muted">' + esc(p.name) + ' already activated Time Turn for Round ' + lastResult.roundNumber + '.</div>';
      }
      return '<div class="row-between">' +
        '<span><strong>' + esc(p.name) + '</strong> (Round ' + lastResult.roundNumber + ': ' + rec.oldScore + ' → ' + p.score + ')</span>' +
        '<button type="button" class="primary small" data-activate-timeturn="' + esc(p.id) + '">Activate Time Turn (→ ' + rec.oldScore + ')</button>' +
      '</div>';
    }).join('');
  }

  function buyTimeTurn(playerId) {
    const rules = Scorer.getActiveRules(App.state);
    const player = App.state.players.find(function (p) { return p.id === playerId; });
    const fb = document.getElementById('shopFeedback');
    if (!player) return;
    if (player.timeTurn) {
      if (fb) fb.textContent = player.name + ' already holds a Time Turn (max 1).';
      return;
    }
    if (player.score < rules.timeTurnCost) {
      if (fb) fb.textContent = player.name + ' needs ' + rules.timeTurnCost + ' pts to buy Time Turn.';
      return;
    }
    const oldScore = player.score;
    player.score -= rules.timeTurnCost;
    player.timeTurn = true;
    App.addAudit('Shop', player.name + ' bought Time Turn (⏱️) for ' + rules.timeTurnCost + ' (' + oldScore + '→' + player.score + ')');
    App.saveState(false);
    App.renderAll();
    if (fb) fb.textContent = '⏱️ ' + player.name + ' bought Time Turn (-' + rules.timeTurnCost + ' pts)!';
  }

  function activateTimeTurn(playerId) {
    const player = App.state.players.find(function (p) { return p.id === playerId; });
    const lastResult = App.state.history.length > 0 ? App.state.history[0] : null;
    const fbShop = document.getElementById('shopFeedback');
    const fbPlay = document.getElementById('actionFeedback');
    if (!player || !player.timeTurn || !lastResult || !Array.isArray(lastResult.records)) return;
    const rec = lastResult.records.find(function (r) { return r.id === player.id; });
    if (!rec || rec.timeTurnUsed) return;
    if (rec.trophiesBought > 0) {
      const msg = 'Cannot use Time Turn: ' + player.name + ' bought a Trophy in Round ' + lastResult.roundNumber + '.';
      if (fbShop) fbShop.textContent = msg;
      if (fbPlay) fbPlay.textContent = msg;
      return;
    }

    const beforeRevert = player.score;
    player.score = rec.oldScore;
    player.timeTurn = false;
    rec.timeTurnUsed = true;
    App.addAudit('Time Turn', player.name + ' activated Time Turn on Round ' + lastResult.roundNumber + ' (' + beforeRevert + '→' + player.score + ')');
    App.saveState(false);
    App.renderAll();
    const okMsg = '⏱️ ' + player.name + ' activated Time Turn! Score reverted ' + beforeRevert + ' → ' + player.score + '.';
    if (fbShop) fbShop.textContent = okMsg;
    if (fbPlay) fbPlay.textContent = okMsg;
  }

  function renderRulesTab() {
    const lang = App.prefs.rulesLang || 'en';
    document.getElementById('btnRulesLangEn').classList.toggle('primary', lang === 'en');
    document.getElementById('btnRulesLangHe').classList.toggle('primary', lang === 'he');
    const search = document.getElementById('inputRulesSearch').value;
    Scorer.renderRules(App.state, lang, search);
  }

  function renderSettings() {
    const rules = Scorer.getActiveRules(App.state);
    const sr = Scorer.getSpecialSettings(App.state);

    Object.keys(Scorer.DEFAULT_RULES).forEach(function (k) {
      const el = document.querySelector('input[data-rule="' + k + '"]');
      if (el) el.value = rules[k];
    });

    document.querySelectorAll('input[data-sr]').forEach(function (el) {
      const parts = el.getAttribute('data-sr').split('.');
      if (sr[parts[0]] && sr[parts[0]][parts[1]] !== undefined) el.value = sr[parts[0]][parts[1]];
    });
    document.querySelectorAll('input[data-sr-bool]').forEach(function (el) {
      const parts = el.getAttribute('data-sr-bool').split('.');
      if (sr[parts[0]]) el.checked = Boolean(sr[parts[0]][parts[1]]);
    });

    document.getElementById('selectImpMode').value = App.state.settings.impPayoutMode;
    document.getElementById('selectImpPotCapMode').value = rules.impPayoutPotCapMode;
    document.getElementById('selectPrizeBankTiming').value = App.state.settings.prizeBankTiming;
    document.getElementById('inputTimeSlots').value = (App.state.settings.timeSlots || Scorer.DEFAULT_TIME_SLOTS).join(', ');
    document.getElementById('chkImpPayoutFromPot').checked = Boolean(rules.impPayoutFromPot);
    document.getElementById('chkImpExcludeBankFromAvg').checked = Boolean(rules.impExcludeBankFromAvg);
    document.getElementById('chkNoImpSingle').checked = Boolean(rules.noImpOnSinglePlayer);
    const chkNoBankSingle = document.getElementById('chkNoBankSingle');
    if (chkNoBankSingle) chkNoBankSingle.checked = Boolean(rules.noBankPayoutOnSinglePlayer);
    const chkEnableBirthday = document.getElementById('chkEnableBirthday');
    if (chkEnableBirthday) chkEnableBirthday.checked = Boolean(rules.enableBirthdayBonus);
    const chkEnableDeposits = document.getElementById('chkEnableDeposits');
    if (chkEnableDeposits) chkEnableDeposits.checked = Boolean(rules.enableDeposits);
    document.getElementById('chkAllowNegative').checked = Boolean(rules.allowNegativeScores);
    document.getElementById('chkEnablePrizeBank').checked = Boolean(rules.enablePrizeBank);
    document.getElementById('chkSkipSatMorning').checked = Boolean(rules.skipSaturdayMorning);
    document.getElementById('chkEnableSpecials').checked = Boolean(rules.enableSpecialRounds);
    document.getElementById('selectSnitchMode').value = rules.snitchMode;
    document.getElementById('chkSnitchCap').checked = Boolean(rules.snitchCapToBalance);

    document.getElementById('chkWaIncludeRoundHeader').checked = Boolean(App.state.settings.waIncludeRoundHeader);
    document.getElementById('chkWaIncludeBank').checked = Boolean(App.state.settings.waIncludeBank);
    document.getElementById('chkWaIncludeScores').checked = Boolean(App.state.settings.waIncludeScores);
    const chkWaInt = document.getElementById('chkWaIncludeInteractions');
    if (chkWaInt) chkWaInt.checked = Boolean(App.state.settings.waIncludeInteractions);

    const tpls = Scorer.normalizeTemplates(App.state.settings.templates);
    Object.keys(Scorer.DEFAULT_TEMPLATES).forEach(function (k) {
      const el = document.querySelector('input[data-tpl="' + k + '"]');
      if (el) el.value = tpls[k];
    });

    document.getElementById('inputRoomId').value = Sync.config.roomId;
    document.getElementById('inputSupabaseUrl').value = Sync.config.url;
    document.getElementById('inputSupabaseKey').value = Sync.config.key;
    document.getElementById('btnCopySyncLink').disabled = !Sync.isReady();
    document.getElementById('btnUndoRound').disabled = App.state.history.length === 0;
  }

  App.renderAll = function () {
    App.ensureFormInputs();
    App.updatePayloadSizeIndicator();
    renderActorSelect();
    renderStandings();
    renderPlayerInputs();
    renderHistory();
    renderAuditLog();
    renderSettings();
    if (App.activeTab === 'shop') renderShop();
    if (App.activeTab === 'rules') renderRulesTab();
    if (App.activeTab === 'stats') Scorer.renderStats(App.state);
  };

  function parseQuickPaste(text) {
    const ctx = Scorer.getEffectiveRoundContext(App.state);
    const lines = String(text || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    let matched = 0;

    lines.forEach(function (line) {
      const lower = line.toLowerCase();
      const sortedPlayers = App.state.players.slice().sort(function (a, b) { return b.name.length - a.name.length; });
      const player = sortedPlayers.find(function (p) { return lower.includes(p.name.toLowerCase()); });
      if (!player) return;

      const inp = App.formInputs[player.id];
      if (/absent|נעדר|נעדרה|🪦/.test(lower)) {
        inp.absent = true;
        matched++;
        return;
      }

      inp.absent = false;
      const rest = line.replace(new RegExp(player.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' ');
      const nums = rest.match(/\d+/g);
      if (nums && nums.length >= 1) {
        const n = parseInt(nums[0], 10);
        if (n >= 0 && n <= ctx.eff.maxNumber) inp.number = String(n);
      }
      if (nums && nums.length >= 2) {
        const rem = parseInt(nums[1], 10);
        if (rem >= 0 && rem < ctx.eff.remainderDivisor) inp.remainder = rem;
      }
      if (ctx.isBribe && nums && nums.length >= 3) {
        inp.bribe = String(parseInt(nums[2], 10));
      }

      const depMatch = rest.match(/(?:פיקדון|deposit)\s*:?\s*(\d+)\s*(?:ל-?|for\s+)?(3|5)/i);
      if (depMatch) {
        inp.depositAmount = depMatch[1];
        inp.depositTerm = depMatch[2];
      }

      const restLower = rest.toLowerCase();
      for (let i = 0; i < Scorer.EMOJIS.length; i++) {
        const em = Scorer.EMOJIS[i];
        if (em.aliases.some(function (a) { return restLower.includes(a); })) {
          inp.emoji = em.id;
          break;
        }
      }
      matched++;
    });

    return matched;
  }

  function getActiveCalcForExport() {
    const calc = Scorer.calculateRound(App.state, App.formInputs);
    if (!calc.error) return calc;
    if (App.lastPreviewCalc) return App.lastPreviewCalc;
    if (App.state.history.length > 0) return App.state.history[0];
    return null;
  }

  function bindEvents() {
    document.querySelectorAll('.tab-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchTab(this.getAttribute('data-tab'));
      });
    });

    document.getElementById('btnQuickTheme').addEventListener('click', function () {
      const currentResolved = resolveTheme(App.prefs.theme);
      App.prefs.theme = currentResolved === 'dark' ? 'light' : 'dark';
      Scorer.savePrefs(App.prefs);
      applyPrefs();
    });

    document.getElementById('selectTheme').addEventListener('change', function () {
      App.prefs.theme = this.value;
      Scorer.savePrefs(App.prefs);
      applyPrefs();
    });
    document.getElementById('selectAccent').addEventListener('change', function () {
      App.prefs.accent = this.value;
      Scorer.savePrefs(App.prefs);
      applyPrefs();
    });
    document.getElementById('selectAutoPoll').addEventListener('change', function () {
      App.prefs.autoPollSec = parseInt(this.value, 10) || 0;
      Scorer.savePrefs(App.prefs);
      applyPrefs();
    });
    document.getElementById('chkCompactMode').addEventListener('change', function () {
      App.prefs.compact = this.checked;
      Scorer.savePrefs(App.prefs);
      applyPrefs();
    });

    document.getElementById('selectActor').addEventListener('change', function () {
      App.currentActor = this.value;
      Scorer.safeSetStorage(Scorer.ACTOR_KEY, App.currentActor);
    });

    document.getElementById('inputDay').addEventListener('change', function () {
      const v = parseInt(this.value, 10);
      if (Number.isInteger(v) && v >= 1) {
        App.state.day = v;
        renderStandings();
        renderPlayerInputs();
      }
    });
    document.getElementById('selectWeekday').addEventListener('change', function () {
      App.state.weekday = parseInt(this.value, 10) || 0;
      const rules = Scorer.getActiveRules(App.state);
      const slots = App.state.settings.timeSlots || Scorer.DEFAULT_TIME_SLOTS;
      if (rules.skipSaturdayMorning && App.state.weekday === 6 && App.state.slot === '10:00' && slots.length > 1) {
        App.state.slot = slots[1];
      }
      renderStandings();
      renderPlayerInputs();
    });
    document.getElementById('selectSlot').addEventListener('change', function () {
      App.state.slot = this.value;
      renderStandings();
      renderPlayerInputs();
    });
    document.getElementById('selectSpecialOverride').addEventListener('change', function () {
      App.state.specialOverride = this.value;
      renderStandings();
      renderPlayerInputs();
    });
    const snOvrEl = document.getElementById('selectSnitchOverride');
    if (snOvrEl) {
      snOvrEl.addEventListener('change', function () {
        App.state.snitchOverride = this.value;
        renderStandings();
        renderPlayerInputs();
      });
    }

    document.getElementById('btnParseQuickPaste').addEventListener('click', function () {
      const text = document.getElementById('quickPasteArea').value;
      const count = parseQuickPaste(text);
      renderPlayerInputs();
      document.getElementById('quickFillFeedback').textContent = count > 0
        ? 'Parsed choices for ' + count + ' player(s).'
        : 'Could not match player names. Check spelling and try again.';
    });

    document.getElementById('btnRandomFill').addEventListener('click', function () {
      const ctx = Scorer.getEffectiveRoundContext(App.state);
      App.state.players.forEach(function (p) {
        App.formInputs[p.id] = {
          absent: false,
          number: String(Math.floor(Math.random() * (ctx.eff.maxNumber + 1))),
          remainder: Math.floor(Math.random() * ctx.eff.remainderDivisor),
          emoji: Scorer.EMOJIS[Math.floor(Math.random() * Scorer.EMOJIS.length)].id,
          bribe: ctx.isBribe && p.score > 0 ? String(Math.floor(Math.random() * Math.min(p.score, 500))) : '',
          snitchTarget: '',
          snitchEmoji: '',
          depositAmount: '',
          depositTerm: ''
        };
      });
      renderPlayerInputs();
      document.getElementById('quickFillFeedback').textContent = 'Filled random test values for all players.';
    });

    document.getElementById('btnClearForm').addEventListener('click', function () {
      App.resetFormInputs();
      renderPlayerInputs();
      renderPreview(null);
      App.showRoundError('');
      document.getElementById('quickFillFeedback').textContent = 'Cleared round inputs.';
    });

    const inputsContainer = document.getElementById('playerInputsContainer');
    inputsContainer.addEventListener('input', function (e) {
      const pid = e.target.getAttribute('data-pid');
      if (!pid || !App.formInputs[pid]) return;
      if (e.target.getAttribute('data-num')) App.formInputs[pid].number = e.target.value;
      if (e.target.getAttribute('data-bribe')) App.formInputs[pid].bribe = e.target.value;
      if (e.target.getAttribute('data-dep-amt')) App.formInputs[pid].depositAmount = e.target.value;
    });
    inputsContainer.addEventListener('change', function (e) {
      const pid = e.target.getAttribute('data-pid');
      if (!pid || !App.formInputs[pid]) return;
      if (e.target.getAttribute('data-absent')) {
        App.formInputs[pid].absent = e.target.checked;
        renderPlayerInputs();
      } else if (e.target.getAttribute('data-dep-term')) {
        App.formInputs[pid].depositTerm = e.target.value;
        if (!e.target.value) {
          App.formInputs[pid].depositAmount = '';
          renderPlayerInputs();
        }
      } else if (e.target.getAttribute('data-snitch-target')) {
        App.formInputs[pid].snitchTarget = e.target.value;
        if (!e.target.value) {
          App.formInputs[pid].snitchEmoji = '';
          renderPlayerInputs();
        }
      } else if (e.target.getAttribute('data-snitch-emoji')) {
        App.formInputs[pid].snitchEmoji = e.target.value;
      }
    });
    inputsContainer.addEventListener('click', function (e) {
      const btn = e.target.closest('button[data-pid]');
      if (!btn || btn.disabled) return;
      const pid = btn.getAttribute('data-pid');
      if (!App.formInputs[pid]) return;
      if (btn.hasAttribute('data-rem')) {
        App.formInputs[pid].remainder = parseInt(btn.getAttribute('data-rem'), 10);
        renderPlayerInputs();
      } else if (btn.hasAttribute('data-emoji')) {
        App.formInputs[pid].emoji = btn.getAttribute('data-emoji');
        renderPlayerInputs();
      }
    });

    document.getElementById('btnPreview').addEventListener('click', function () {
      App.showRoundError('');
      const calc = Scorer.calculateRound(App.state, App.formInputs);
      if (calc.error) {
        App.showRoundError(calc.error);
        renderPreview(null);
        return;
      }
      App.lastPreviewCalc = calc;
      renderPreview(calc);
      document.getElementById('actionFeedback').textContent = 'Preview & WhatsApp message updated.';
    });

    const btnTestRand = document.getElementById('btnTestRandomMessage');
    if (btnTestRand) {
      btnTestRand.addEventListener('click', function () {
        try {
          App.showRoundError('');
          const ctx = Scorer.getEffectiveRoundContext(App.state);
          const testInputs = {};
          App.state.players.forEach(function (p) {
            const cur = App.formInputs[p.id] || {
              absent: false, number: '', remainder: null, emoji: null,
              bribe: '', snitchTarget: '', snitchEmoji: '',
              depositAmount: '', depositTerm: ''
            };
            if (cur.absent) {
              testInputs[p.id] = { ...cur };
              return;
            }
            const hasNum = cur.number !== '' && cur.number !== null && cur.number !== undefined;
            const hasRem = cur.remainder !== null && cur.remainder !== undefined;
            const hasEmoji = Boolean(cur.emoji);
            testInputs[p.id] = {
              ...cur,
              absent: false,
              number: hasNum ? cur.number : String(Math.floor(Math.random() * (ctx.eff.maxNumber + 1))),
              remainder: hasRem ? cur.remainder : Math.floor(Math.random() * ctx.eff.remainderDivisor),
              emoji: hasEmoji ? cur.emoji : Scorer.EMOJIS[Math.floor(Math.random() * Scorer.EMOJIS.length)].id
            };
          });

          const calc = Scorer.calculateRound(App.state, testInputs);
          if (calc.error) {
            App.showRoundError(calc.error);
            return;
          }
          App.lastPreviewCalc = calc;
          renderWaExportBox(calc);
          const box = document.getElementById('waExportContainer');
          if (box && box.scrollIntoView) box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          document.getElementById('actionFeedback').textContent = 'Test WhatsApp message generated (scores unchanged; your entered choices were kept).';
        } catch (err) {
          App.showRoundError('Test Random Message error: ' + (err && err.message ? err.message : String(err)));
        }
      });
    }

    document.getElementById('btnSaveRound').addEventListener('click', function () {
      App.showRoundError('');
      const calc = Scorer.calculateRound(App.state, App.formInputs);
      if (calc.error) {
        App.showRoundError(calc.error);
        return;
      }

      const prevSnapshot = {
        players: Scorer.clonePlayers(App.state.players),
        prizeBank: App.state.prizeBank,
        day: App.state.day,
        weekday: App.state.weekday,
        slot: App.state.slot,
        specialOverride: App.state.specialOverride,
        snitchOverride: App.state.snitchOverride,
        roundNumber: App.state.roundNumber
      };

      calc.records.forEach(function (r) {
        const p = App.state.players.find(function (x) { return x.id === r.id; });
        if (p) {
          p.score = r.newScore;
          p.trophies = r.newTrophies || 0;
          p.deposit = r.nextDeposit ? { ...r.nextDeposit } : null;
        }
      });
      App.state.prizeBank = calc.prizeBankAfter;

      App.state.history.unshift({ ...calc, prevSnapshot: prevSnapshot });

      const nextPos = Scorer.getNextSchedulePosition(App.state);
      App.state.day = nextPos.day;
      App.state.weekday = nextPos.weekday;
      App.state.slot = nextPos.slot;
      App.state.specialOverride = 'auto';
      App.state.snitchOverride = 'auto';
      App.state.roundNumber += 1;

      const summaryBits = calc.records.map(function (r) { return r.name + ': ' + r.oldScore + '→' + r.newScore; }).join(', ');
      const impLabel = calc.impName ? 'Imp: ' + calc.impName : 'No Imp';
      const spBit = calc.specialId && calc.specialId !== 'none' ? (' | ' + calc.specialLabel) : '';
      App.addAudit(
        'Save Round',
        'Day ' + calc.day + ' (' + Scorer.WEEKDAYS[calc.weekday].shortEn + ' ' + calc.slot + ') R' + calc.roundNumber +
        spBit + ' | ' + impLabel + ' | Bank: ' + calc.prizeBankBefore + '→' + calc.prizeBankAfter + ' | ' + summaryBits
      );

      App.lastPreviewCalc = calc;
      App.resetFormInputs();
      App.saveState(false);
      App.renderAll();
      renderPreview(calc);
      document.getElementById('actionFeedback').textContent = 'Saved Day ' + calc.day + ' (' + Scorer.WEEKDAYS[calc.weekday].shortEn + ' ' + calc.slot + ')!';
    });

    document.getElementById('btnCopyHebrewSummary').addEventListener('click', function () {
      App.showRoundError('');
      const calc = getActiveCalcForExport();
      if (!calc) {
        App.showRoundError('Fill in a round or save a round first to export a WhatsApp message.');
        return;
      }
      renderWaExportBox(calc);
      const msg = document.getElementById('waExportTextarea').value;
      const ok = Scorer.copyText(msg);
      document.getElementById('actionFeedback').textContent = ok
        ? 'Hebrew WhatsApp message copied to clipboard!'
        : 'Message ready in the green box below — select and copy.';
    });

    document.getElementById('btnCopyFromBox').addEventListener('click', function () {
      const msg = document.getElementById('waExportTextarea').value;
      if (!msg) return;
      const ok = Scorer.copyText(msg);
      document.getElementById('actionFeedback').textContent = ok
        ? 'Copied WhatsApp message from preview box!'
        : 'Could not copy automatically — select text manually.';
    });

    document.getElementById('btnCopySummary').addEventListener('click', function () {
      App.showRoundError('');
      const calc = getActiveCalcForExport();
      if (!calc) {
        App.showRoundError('Fill in a round or save a round first to copy a summary.');
        return;
      }
      const ok = Scorer.copyText(Scorer.buildDetailedSummary(calc));
      document.getElementById('actionFeedback').textContent = ok
        ? 'Detailed breakdown copied to clipboard!'
        : 'Could not copy automatically.';
    });

    document.getElementById('inputHistoryFilter').addEventListener('input', renderHistory);
    document.getElementById('historyList').addEventListener('click', function (e) {
      const btnHe = e.target.closest('button[data-copy-history-he]');
      const btnEn = e.target.closest('button[data-copy-history-en]');
      if (btnHe) {
        const item = App.state.history[parseInt(btnHe.getAttribute('data-copy-history-he'), 10)];
        if (!item) return;
        Scorer.copyText(Scorer.buildHebrewWhatsAppMessage(App.state, item));
        btnHe.textContent = 'Copied!';
        setTimeout(function () { btnHe.textContent = 'Copy WA (עברית)'; }, 1200);
      } else if (btnEn) {
        const item = App.state.history[parseInt(btnEn.getAttribute('data-copy-history-en'), 10)];
        if (!item) return;
        Scorer.copyText(Scorer.buildDetailedSummary(item));
        btnEn.textContent = 'Copied!';
        setTimeout(function () { btnEn.textContent = 'Copy EN'; }, 1200);
      }
    });

    document.getElementById('btnExportCsv').addEventListener('click', function () {
      if (App.state.history.length === 0) return;
      const csv = Scorer.buildHistoryCsv(App.state);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'whatsapp-scorer-history.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    });

    document.getElementById('btnUndoRound').addEventListener('click', function () {
      if (App.state.history.length === 0) return;
      const last = App.state.history.shift();
      if (last && last.prevSnapshot) {
        App.state.players = Scorer.clonePlayers(last.prevSnapshot.players);
        if (typeof last.prevSnapshot.prizeBank === 'number') App.state.prizeBank = last.prevSnapshot.prizeBank;
        App.state.day = last.prevSnapshot.day;
        if (typeof last.prevSnapshot.weekday === 'number') App.state.weekday = last.prevSnapshot.weekday;
        App.state.slot = last.prevSnapshot.slot;
        App.state.specialOverride = last.prevSnapshot.specialOverride || 'auto';
        App.state.snitchOverride = last.prevSnapshot.snitchOverride || 'auto';
        App.state.roundNumber = last.prevSnapshot.roundNumber;
      }
      App.addAudit('Undo Round', 'Reverted Day ' + last.day + ' (' + last.slot + ') Round ' + last.roundNumber);
      App.lastPreviewCalc = null;
      renderPreview(null);
      App.saveState(false);
      App.renderAll();
      document.getElementById('actionFeedback').textContent = 'Last round undone.';
    });

    function syncQuickEditDraftFromDom() {
      if (!App.quickEditDraft) return;
      App.quickEditDraft.forEach(function (p, idx) {
        const n = document.querySelector('input[data-edit-name="' + idx + '"]');
        const s = document.querySelector('input[data-edit-score="' + idx + '"]');
        const c = document.querySelector('input[data-edit-color="' + idx + '"]');
        const t = document.querySelector('input[data-edit-trophies="' + idx + '"]');
        if (n) p.name = n.value;
        if (s) p.score = Math.round(Number(s.value) || 0);
        if (c) p.color = c.value;
        if (t) p.trophies = Math.max(0, Math.floor(Number(t.value) || 0));
      });
    }

    document.getElementById('btnToggleQuickEdit').addEventListener('click', function () {
      const panel = document.getElementById('quickEditPanel');
      panel.classList.toggle('hidden');
      if (!panel.classList.contains('hidden')) {
        App.quickEditDraft = Scorer.clonePlayers(App.state.players);
        renderQuickEdit();
      }
    });

    document.getElementById('btnAddPlayer').addEventListener('click', function () {
      syncQuickEditDraftFromDom();
      if (App.quickEditDraft.length >= 12) return;
      const nextNum = App.quickEditDraft.length + 1;
      App.quickEditDraft.push({
        id: 'p' + Date.now().toString(36) + nextNum,
        name: 'Player ' + nextNum,
        score: 0,
        color: Scorer.PLAYER_COLORS[(nextNum - 1) % Scorer.PLAYER_COLORS.length],
        trophies: 0,
        timeTurn: false,
        deposit: null
      });
      renderQuickEdit();
    });

    document.getElementById('quickEditList').addEventListener('click', function (e) {
      const btn = e.target.closest('button[data-remove-player]');
      if (!btn) return;
      syncQuickEditDraftFromDom();
      if (App.quickEditDraft.length <= 2) return;
      App.quickEditDraft.splice(parseInt(btn.getAttribute('data-remove-player'), 10), 1);
      renderQuickEdit();
    });

    document.getElementById('btnCancelQuickEdit').addEventListener('click', function () {
      App.quickEditDraft = null;
      document.getElementById('quickEditPanel').classList.add('hidden');
    });

    document.getElementById('btnSaveQuickEdit').addEventListener('click', function () {
      syncQuickEditDraftFromDom();
      const allowNeg = Scorer.getActiveRules(App.state).allowNegativeScores;
      const oldMap = {};
      App.state.players.forEach(function (p) { oldMap[p.id] = p; });
      const changes = [];

      const nextPlayers = App.quickEditDraft.map(function (d, idx) {
        const cleanName = (d.name || '').trim() || ('Player ' + (idx + 1));
        const cleanScore = allowNeg ? Math.round(Number(d.score) || 0) : Math.max(0, Math.round(Number(d.score) || 0));
        const old = oldMap[d.id];
        if (!old) {
          changes.push('Added "' + cleanName + '" (' + cleanScore + ')');
        } else {
          if (cleanName !== old.name) {
            changes.push('Renamed "' + old.name + '" → "' + cleanName + '"');
            if (App.currentActor === old.name) {
              App.currentActor = cleanName;
              Scorer.safeSetStorage(Scorer.ACTOR_KEY, App.currentActor);
            }
          }
          if (cleanScore !== old.score) changes.push(cleanName + ' score: ' + old.score + ' → ' + cleanScore);
          const cleanTrophies = Math.max(0, Math.floor(Number(d.trophies) || 0));
          if (cleanTrophies !== (old.trophies || 0)) changes.push(cleanName + ' trophies: ' + (old.trophies || 0) + ' → ' + cleanTrophies);
        }
        return {
          id: d.id,
          name: cleanName,
          score: cleanScore,
          color: d.color,
          trophies: Math.max(0, Math.floor(Number(d.trophies) || 0)),
          timeTurn: Boolean(old ? old.timeTurn : d.timeTurn),
          deposit: old && old.deposit ? { ...old.deposit } : null
        };
      });

      App.state.players.forEach(function (p) {
        if (!nextPlayers.some(function (x) { return x.id === p.id; })) {
          changes.push('Removed "' + p.name + '"');
        }
      });

      App.state.players = nextPlayers;
      const bankInput = document.getElementById('inputPrizeBankOverride');
      const newBank = bankInput ? Math.max(0, Math.round(Number(bankInput.value) || 0)) : App.state.prizeBank;
      if (newBank !== App.state.prizeBank) {
        changes.push('Prize Bank: ' + App.state.prizeBank + ' → ' + newBank);
        App.state.prizeBank = newBank;
      }

      App.quickEditDraft = null;
      if (changes.length > 0) App.addAudit('Manual Edit', changes.join('; '));
      App.saveState(false);
      App.renderAll();
      document.getElementById('quickEditPanel').classList.add('hidden');
    });

    const selShopPlayer = document.getElementById('selectShopPlayer');
    if (selShopPlayer) {
      selShopPlayer.addEventListener('change', renderShop);
    }
    const shopTab = document.getElementById('tab-shop');
    if (shopTab) {
      shopTab.addEventListener('click', function (e) {
        const buyBtn = e.target.closest('button[data-buy-timeturn]');
        const actBtn = e.target.closest('button[data-activate-timeturn]');
        if (buyBtn) buyTimeTurn(buyBtn.getAttribute('data-buy-timeturn'));
        if (actBtn) activateTimeTurn(actBtn.getAttribute('data-activate-timeturn'));
      });
    }
    const ttBanner = document.getElementById('timeTurnBanner');
    if (ttBanner) {
      ttBanner.addEventListener('click', function (e) {
        const actBtn = e.target.closest('button[data-activate-timeturn]');
        if (actBtn) activateTimeTurn(actBtn.getAttribute('data-activate-timeturn'));
      });
    }

    document.getElementById('btnRulesLangEn').addEventListener('click', function () {
      App.prefs.rulesLang = 'en';
      Scorer.savePrefs(App.prefs);
      renderRulesTab();
    });
    document.getElementById('btnRulesLangHe').addEventListener('click', function () {
      App.prefs.rulesLang = 'he';
      Scorer.savePrefs(App.prefs);
      renderRulesTab();
    });
    document.getElementById('inputRulesSearch').addEventListener('input', renderRulesTab);
    document.getElementById('btnCopyRulesWa').addEventListener('click', function () {
      const txt = Scorer.buildRulesWhatsAppText(App.state, App.prefs.rulesLang || 'en');
      const ok = Scorer.copyText(txt);
      document.getElementById('rulesFeedback').textContent = ok
        ? 'Full rules & edge cases copied for WhatsApp!'
        : 'Could not copy automatically.';
    });

    document.querySelectorAll('button[data-preset]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const preset = Scorer.RULE_PRESETS[this.getAttribute('data-preset')];
        if (!preset) return;
        Object.keys(preset).forEach(function (k) {
          const el = document.querySelector('input[data-rule="' + k + '"]');
          if (el) el.value = preset[k];
        });
        document.getElementById('selectSnitchMode').value = preset.snitchMode;
        document.getElementById('chkAllowNegative').checked = Boolean(preset.allowNegativeScores);
        document.getElementById('chkEnablePrizeBank').checked = Boolean(preset.enablePrizeBank);
        document.getElementById('chkImpPayoutFromPot').checked = Boolean(preset.impPayoutFromPot);
        document.getElementById('chkImpExcludeBankFromAvg').checked = Boolean(preset.impExcludeBankFromAvg);
        document.getElementById('rulesSettingsFeedback').textContent = 'Loaded preset — tap "Save All Custom Rules" to apply.';
      });
    });

    document.getElementById('btnResetRules').addEventListener('click', function () {
      App.state.settings.rules = { ...Scorer.DEFAULT_RULES };
      App.state.settings.specialSettings = Scorer.normalizeSpecialSettings(Scorer.DEFAULT_SPECIAL_SETTINGS);
      App.state.settings.maxNumber = Scorer.DEFAULT_RULES.maxNumber;
      App.state.settings.impPayoutMode = 'bonuses';
      App.state.settings.prizeBankTiming = 'afterLosses';
      App.state.settings.timeSlots = Scorer.DEFAULT_TIME_SLOTS.slice();
      App.addAudit('Setting', 'Reset all rules & special round settings to Standard defaults');
      App.saveState(false);
      App.renderAll();
      document.getElementById('rulesSettingsFeedback').textContent = 'All rules & special round settings reset to Standard defaults.';
    });

    document.getElementById('btnSaveRules').addEventListener('click', function () {
      const rawRules = {};
      Object.keys(Scorer.DEFAULT_RULES).forEach(function (k) {
        const el = document.querySelector('input[data-rule="' + k + '"]');
        if (el) rawRules[k] = Number(el.value);
      });
      rawRules.impPayoutFromPot = document.getElementById('chkImpPayoutFromPot').checked;
      rawRules.impExcludeBankFromAvg = document.getElementById('chkImpExcludeBankFromAvg').checked;
      rawRules.impPayoutPotCapMode = document.getElementById('selectImpPotCapMode').value;
      rawRules.noImpOnSinglePlayer = document.getElementById('chkNoImpSingle').checked;
      const chkNoBankSingle = document.getElementById('chkNoBankSingle');
      if (chkNoBankSingle) rawRules.noBankPayoutOnSinglePlayer = chkNoBankSingle.checked;
      const chkEnableBirthday = document.getElementById('chkEnableBirthday');
      if (chkEnableBirthday) rawRules.enableBirthdayBonus = chkEnableBirthday.checked;
      const chkEnableDeposits = document.getElementById('chkEnableDeposits');
      if (chkEnableDeposits) rawRules.enableDeposits = chkEnableDeposits.checked;
      rawRules.allowNegativeScores = document.getElementById('chkAllowNegative').checked;
      rawRules.enablePrizeBank = document.getElementById('chkEnablePrizeBank').checked;
      rawRules.skipSaturdayMorning = document.getElementById('chkSkipSatMorning').checked;
      rawRules.enableSpecialRounds = document.getElementById('chkEnableSpecials').checked;
      rawRules.snitchMode = document.getElementById('selectSnitchMode').value;
      rawRules.snitchCapToBalance = document.getElementById('chkSnitchCap').checked;

      const rawSr = { extraLarge: {}, hunters: {}, extreme: {}, bribe: {}, extraSmall: {} };
      document.querySelectorAll('input[data-sr]').forEach(function (el) {
        const parts = el.getAttribute('data-sr').split('.');
        if (rawSr[parts[0]]) rawSr[parts[0]][parts[1]] = Number(el.value);
      });
      document.querySelectorAll('input[data-sr-bool]').forEach(function (el) {
        const parts = el.getAttribute('data-sr-bool').split('.');
        if (rawSr[parts[0]]) rawSr[parts[0]][parts[1]] = el.checked;
      });

      const normRules = Scorer.normalizeRules(rawRules);
      const normSr = Scorer.normalizeSpecialSettings(rawSr);
      App.state.settings.rules = normRules;
      App.state.settings.specialSettings = normSr;
      App.state.settings.maxNumber = normRules.maxNumber;
      App.state.settings.impPayoutMode = document.getElementById('selectImpMode').value === 'net' ? 'net' : 'bonuses';
      App.state.settings.prizeBankTiming = document.getElementById('selectPrizeBankTiming').value === 'beforeLosses' ? 'beforeLosses' : 'afterLosses';

      const slotRaw = document.getElementById('inputTimeSlots').value;
      const parsedSlots = slotRaw.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
      if (parsedSlots.length > 0) {
        App.state.settings.timeSlots = parsedSlots;
        if (!parsedSlots.includes(App.state.slot)) App.state.slot = parsedSlots[0];
      }

      App.addAudit('Setting', 'Updated custom rules & special rounds (Avg ×' + normRules.avgBonusMultiplier + ', Snitch: ' + normRules.snitchMode + ')');
      App.saveState(false);
      App.renderAll();
      document.getElementById('rulesSettingsFeedback').textContent = 'All custom rules & special round settings saved & synced!';
    });

    document.getElementById('btnConnectCloud').addEventListener('click', function () {
      const urlVal = document.getElementById('inputSupabaseUrl').value.trim().replace(/\/+$/, '');
      const keyVal = document.getElementById('inputSupabaseKey').value.trim();
      const roomVal = document.getElementById('inputRoomId').value.trim() || Scorer.DEFAULT_ROOM_ID;
      if (!urlVal || !keyVal) {
        document.getElementById('syncFeedback').textContent = 'Enter both the Supabase Project URL and Publishable Key.';
        return;
      }
      Sync.config = { enabled: true, url: urlVal, key: keyVal, roomId: roomVal };
      Sync.saveConfig();
      Sync.lastSyncedRev = 0;
      App.showSyncNotice('');
      Sync.pull(App, false);
    });

    document.getElementById('btnSyncNow').addEventListener('click', function () {
      if (!Sync.isReady()) {
        document.getElementById('syncFeedback').textContent = 'Tap "Connect & Sync" first.';
        return;
      }
      App.showSyncNotice('');
      Sync.pull(App, false);
    });

    document.getElementById('btnForcePush').addEventListener('click', function () {
      if (!Sync.isReady()) {
        document.getElementById('syncFeedback').textContent = 'Connect to Supabase first.';
        return;
      }
      App.showSyncNotice('');
      App.state.rev = (App.state.rev || 0) + 1;
      App.state.updatedAt = Date.now();
      Scorer.safeSetStorage(Scorer.STORAGE_KEY, JSON.stringify(App.state));
      Sync.push(App, true);
    });

    document.getElementById('btnCopySyncLink').addEventListener('click', function () {
      if (!Sync.isReady()) return;
      const base = window.location.href.split('#')[0].split('?')[0];
      const link = base + '?room=' + encodeURIComponent(Sync.config.roomId);
      const ok = Scorer.copyText(link);
      document.getElementById('syncFeedback').textContent = ok
        ? 'Room link copied! Share it in WhatsApp (Room: ' + Sync.config.roomId + ').'
        : 'Could not copy automatically.';
    });

    document.getElementById('btnDisconnectCloud').addEventListener('click', function () {
      Sync.config.enabled = false;
      Sync.saveConfig();
      App.updateSyncStatus('Local Only', 'Cloud sync paused', '');
      App.showSyncNotice('');
      document.getElementById('syncFeedback').textContent = 'Switched to Local Only mode.';
    });

    ['chkWaIncludeRoundHeader', 'chkWaIncludeBank', 'chkWaIncludeScores', 'chkWaIncludeInteractions'].forEach(function (id) {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('change', function () {
        App.state.settings.waIncludeRoundHeader = document.getElementById('chkWaIncludeRoundHeader').checked;
        App.state.settings.waIncludeBank = document.getElementById('chkWaIncludeBank').checked;
        App.state.settings.waIncludeScores = document.getElementById('chkWaIncludeScores').checked;
        App.state.settings.waIncludeInteractions = document.getElementById('chkWaIncludeInteractions').checked;
        App.saveState(false);
        if (App.lastPreviewCalc) renderWaExportBox(App.lastPreviewCalc);
      });
    });

    document.getElementById('btnSaveTemplates').addEventListener('click', function () {
      const updated = { ...Scorer.DEFAULT_TEMPLATES };
      Object.keys(Scorer.DEFAULT_TEMPLATES).forEach(function (k) {
        const el = document.querySelector('input[data-tpl="' + k + '"]');
        if (el && el.value.trim()) updated[k] = el.value.trim();
      });
      App.state.settings.templates = updated;
      App.addAudit('Setting', 'Updated WhatsApp message templates');
      App.saveState(false);
      renderSettings();
      if (App.lastPreviewCalc) renderWaExportBox(App.lastPreviewCalc);
      document.getElementById('templatesFeedback').textContent = 'Templates saved!';
    });

    document.getElementById('btnResetTemplates').addEventListener('click', function () {
      App.state.settings.templates = { ...Scorer.DEFAULT_TEMPLATES };
      App.addAudit('Setting', 'Reset WhatsApp message templates to defaults');
      App.saveState(false);
      renderSettings();
      if (App.lastPreviewCalc) renderWaExportBox(App.lastPreviewCalc);
      document.getElementById('templatesFeedback').textContent = 'Templates reset to defaults.';
    });

    document.getElementById('btnCopyOfflineLink').addEventListener('click', function () {
      try {
        const base = window.location.href.split('#')[0].split('?')[0];
        const link = base + '#state=' + Scorer.encodeStateToHash(App.state);
        const ok = Scorer.copyText(link);
        document.getElementById('backupFeedback').textContent = ok
          ? 'Offline snapshot link copied!'
          : 'Could not copy automatically.';
      } catch (e) {
        document.getElementById('backupFeedback').textContent = 'Failed to create snapshot link.';
      }
    });

    document.getElementById('btnExportJson').addEventListener('click', function () {
      document.getElementById('jsonArea').value = JSON.stringify(App.state, null, 2);
      document.getElementById('backupFeedback').textContent = 'JSON exported to text box.';
    });

    document.getElementById('btnImportJson').addEventListener('click', function () {
      try {
        const raw = document.getElementById('jsonArea').value.trim();
        if (!raw) throw new Error('Paste JSON first.');
        App.state = Scorer.normalizeState(JSON.parse(raw));
        App.addAudit('Import', 'Imported state from JSON');
        App.resetFormInputs();
        App.saveState(false);
        App.renderAll();
        document.getElementById('backupFeedback').textContent = 'JSON imported successfully.';
      } catch (e) {
        document.getElementById('backupFeedback').textContent = 'Import failed: ' + e.message;
      }
    });

    document.getElementById('btnResetAll').addEventListener('click', function () {
      document.getElementById('resetConfirmRow').classList.remove('hidden');
    });
    document.getElementById('btnCancelReset').addEventListener('click', function () {
      document.getElementById('resetConfirmRow').classList.add('hidden');
    });
    document.getElementById('btnConfirmReset').addEventListener('click', function () {
      App.state = Scorer.createDefaultState();
      App.addAudit('Reset', 'All scores, Prize Bank, history, and settings reset to default');
      App.resetFormInputs();
      App.lastPreviewCalc = null;
      renderPreview(null);
      App.saveState(false);
      App.renderAll();
      document.getElementById('resetConfirmRow').classList.add('hidden');
      document.getElementById('backupFeedback').textContent = 'All data has been reset.';
    });

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && Sync.isReady()) {
        if (Date.now() - Sync.lastSyncTimestamp > 15000) {
          Sync.pull(App, true);
        }
      }
    });
  }

  function boot() {
    try {
      applyPrefs();
      App.currentActor = Scorer.safeGetStorage(Scorer.ACTOR_KEY) || 'Player 1';
      const fromParam = Sync.initConfig();
      App.state = Scorer.loadInitialState();
      Sync.lastSyncedRev = App.state.rev || 0;
      App.resetFormInputs();
      bindEvents();
      App.renderAll();

      if (Sync.isReady()) {
        App.updateSyncStatus('Syncing...', 'Connecting...', '');
        Sync.pull(App, !fromParam);
      } else {
        App.updateSyncStatus('Local Only', 'Not connected', '');
      }
    } catch (err) {
      App.showGlobalError('Startup error: ' + (err && err.message ? err.message : String(err)));
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
