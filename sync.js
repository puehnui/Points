(function (global) {
  'use strict';
  const Scorer = global.Scorer;

  const Sync = Scorer.Sync = {
    config: {
      enabled: true,
      url: Scorer.DEFAULT_SUPABASE_URL,
      key: Scorer.DEFAULT_SUPABASE_KEY,
      roomId: Scorer.DEFAULT_ROOM_ID
    },
    lastSyncedRev: 0,
    lastSyncTimestamp: 0,
    isSyncing: false,
    useBearerWithPublishable: false,
    pollTimer: null
  };

  Sync.saveConfig = function () {
    Scorer.safeSetStorage(Scorer.SUPABASE_CFG_KEY, JSON.stringify(Sync.config));
  };

  Sync.initConfig = function () {
    try {
      const raw = Scorer.safeGetStorage(Scorer.SUPABASE_CFG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          Sync.config.enabled = typeof parsed.enabled === 'boolean' ? parsed.enabled : true;
          Sync.config.url = (typeof parsed.url === 'string' && parsed.url.trim())
            ? parsed.url.trim().replace(/\/+$/, '') : Scorer.DEFAULT_SUPABASE_URL;
          Sync.config.key = (typeof parsed.key === 'string' && parsed.key.trim())
            ? parsed.key.trim() : Scorer.DEFAULT_SUPABASE_KEY;
          Sync.config.roomId = (typeof parsed.roomId === 'string' && parsed.roomId.trim())
            ? parsed.roomId.trim() : Scorer.DEFAULT_ROOM_ID;
        }
      }
    } catch (e) { /* use defaults */ }

    let fromParam = false;
    try {
      const params = new URLSearchParams(window.location.search);
      const roomParam = params.get('room');
      if (roomParam && roomParam.trim()) {
        Sync.config.roomId = roomParam.trim();
        Sync.config.enabled = true;
        Sync.saveConfig();
        fromParam = true;
      }
    } catch (e) { /* ignore */ }
    return fromParam;
  };

  Sync.isReady = function () {
    return Boolean(Sync.config.enabled && Sync.config.url && Sync.config.key && Sync.config.roomId);
  };

  function getHeaders(extraHeaders, forceBearer) {
    const headers = { 'apikey': Sync.config.key };
    if (Sync.config.key && (Sync.config.key.startsWith('eyJ') || forceBearer || Sync.useBearerWithPublishable)) {
      headers['Authorization'] = 'Bearer ' + Sync.config.key;
    }
    if (extraHeaders) Object.assign(headers, extraHeaders);
    return headers;
  }

  async function supabaseFetch(endpoint, method, extraHeaders, body) {
    const makeOpts = function (forceBearer) {
      const opts = {
        method: method,
        headers: getHeaders(extraHeaders, forceBearer),
        cache: 'no-store'
      };
      if (body !== undefined) opts.body = body;
      return opts;
    };

    let resp = await fetch(endpoint, makeOpts(false));
    if (resp.status === 401 && Sync.config.key && !Sync.config.key.startsWith('eyJ') && !Sync.useBearerWithPublishable) {
      const retry = await fetch(endpoint, makeOpts(true));
      if (retry.ok) {
        Sync.useBearerWithPublishable = true;
        return retry;
      }
      const retryText = await retry.clone().text().catch(function () { return ''; });
      if (retryText) return retry;
    }
    return resp;
  }

  function formatError(status, bodyText) {
    const raw = String(bodyText || '').trim();
    let detail = raw.slice(0, 220);
    try {
      const parsed = JSON.parse(raw);
      const parts = [parsed.code, parsed.message, parsed.hint].filter(Boolean);
      if (parts.length > 0) detail = parts.join(' — ');
    } catch (e) { /* keep raw */ }

    if (status === 404 || raw.includes('PGRST205') || raw.includes('does not exist')) {
      return 'Table "game_rooms" not found (HTTP ' + status + ': ' + (detail || 'not found') + ').';
    }
    if (status === 401) {
      return 'Authentication error (HTTP 401: ' + (detail || 'Unauthorized') + '). Check URL & Key.';
    }
    if (status === 403 || raw.includes('42501') || raw.includes('row-level security')) {
      return 'Permission denied (HTTP ' + status + ': ' + (detail || 'Forbidden') + '). Check RLS policy.';
    }
    return 'HTTP ' + status + (detail ? ': ' + detail : '');
  }

  async function fetchRemoteRow() {
    const endpoint = Sync.config.url + '/rest/v1/' + Scorer.SUPABASE_TABLE +
      '?room_id=eq.' + encodeURIComponent(Sync.config.roomId) + '&select=room_id,state,rev,updated_at';
    const resp = await supabaseFetch(endpoint, 'GET');
    if (!resp.ok) {
      const errText = await resp.text().catch(function () { return ''; });
      throw new Error(formatError(resp.status, errText));
    }
    const rows = await resp.json();
    return (Array.isArray(rows) && rows.length > 0) ? rows[0] : null;
  }

  async function upsertRemoteRow(state) {
    const endpoint = Sync.config.url + '/rest/v1/' + Scorer.SUPABASE_TABLE + '?on_conflict=room_id';
    const payload = {
      room_id: Sync.config.roomId,
      state: state,
      rev: state.rev || 0,
      updated_at: state.updatedAt || Date.now()
    };
    const resp = await supabaseFetch(
      endpoint,
      'POST',
      { 'Content-Type': 'application/json', 'Prefer': 'resolution=merge-duplicates,return=representation' },
      JSON.stringify(payload)
    );
    if (!resp.ok) {
      const errText = await resp.text().catch(function () { return ''; });
      throw new Error(formatError(resp.status, errText));
    }
    return await resp.json();
  }

  Sync.pull = async function (app, silent) {
    if (!Sync.isReady() || Sync.isSyncing) return;
    const fb = document.getElementById('syncFeedback');
    Sync.isSyncing = true;
    if (!silent) app.updateSyncStatus('Syncing...', 'Pulling...', '');

    try {
      const row = await fetchRemoteRow();
      if (!row) {
        await upsertRemoteRow(app.state);
        Sync.lastSyncedRev = app.state.rev || 0;
        Sync.lastSyncTimestamp = Date.now();
        const t = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        app.updateSyncStatus('Synced', 'Room "' + Sync.config.roomId + '" · ' + t, 'synced');
        if (!silent && fb) fb.textContent = 'Initialized new room "' + Sync.config.roomId + '" in Supabase at ' + t + '.';
        app.showSyncNotice('');
        return;
      }

      if (row.state && Array.isArray(row.state.players) && row.state.players.length >= 2) {
        const norm = Scorer.normalizeState(row.state);
        const remoteRev = Math.max(norm.rev || 0, typeof row.rev === 'number' ? row.rev : 0);
        norm.rev = remoteRev;

        if (remoteRev > (app.state.rev || 0) || (remoteRev === (app.state.rev || 0) && norm.updatedAt > app.state.updatedAt)) {
          app.state = norm;
          Scorer.safeSetStorage(Scorer.STORAGE_KEY, JSON.stringify(app.state));
          app.ensureFormInputs();
          app.renderAll();
        }
        Sync.lastSyncedRev = Math.max(Sync.lastSyncedRev, remoteRev);
      }

      Sync.lastSyncTimestamp = Date.now();
      const t = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      app.updateSyncStatus('Synced', 'Room "' + Sync.config.roomId + '" · ' + t, 'synced');
      if (!silent && fb) fb.textContent = 'Synced room "' + Sync.config.roomId + '" at ' + t + '.';
      app.showSyncNotice('');
    } catch (e) {
      app.updateSyncStatus('Sync Error', 'Check setup', 'error');
      if (fb) fb.textContent = e.message;
      if (!silent) app.showSyncNotice(e.message);
    } finally {
      Sync.isSyncing = false;
    }
  };

  Sync.push = async function (app, forcePush) {
    if (!Sync.isReady() || Sync.isSyncing) return;
    const fb = document.getElementById('syncFeedback');
    Sync.isSyncing = true;
    app.updateSyncStatus('Syncing...', 'Saving...', '');

    try {
      if (!forcePush) {
        const remoteRow = await fetchRemoteRow();
        if (remoteRow && typeof remoteRow.rev === 'number' && remoteRow.rev > Sync.lastSyncedRev) {
          const norm = Scorer.normalizeState(remoteRow.state);
          norm.rev = remoteRow.rev;
          app.state = norm;
          Sync.lastSyncedRev = remoteRow.rev;
          Sync.lastSyncTimestamp = Date.now();
          Scorer.safeSetStorage(Scorer.STORAGE_KEY, JSON.stringify(app.state));
          app.ensureFormInputs();
          app.renderAll();
          const t = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          app.updateSyncStatus('Synced', 'Conflict resolved · ' + t, 'synced');
          app.showSyncNotice('Another player saved a newer update first. Pulled their latest version instead of overwriting. Review and re-apply if needed.');
          return;
        }
      }

      await upsertRemoteRow(app.state);
      Sync.lastSyncedRev = app.state.rev || 0;
      Sync.lastSyncTimestamp = Date.now();
      const t = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      app.updateSyncStatus('Synced', 'Room "' + Sync.config.roomId + '" · ' + t, 'synced');
      if (fb) fb.textContent = 'Saved to Supabase (' + Sync.config.roomId + ') at ' + t + '.';
      app.showSyncNotice('');
    } catch (e) {
      app.updateSyncStatus('Sync Error', 'Save failed', 'error');
      if (fb) fb.textContent = e.message;
      app.showSyncNotice('Cloud save failed (your changes are still saved locally): ' + e.message);
    } finally {
      Sync.isSyncing = false;
    }
  };

  Sync.setupAutoPoll = function (app, seconds) {
    if (Sync.pollTimer) {
      clearInterval(Sync.pollTimer);
      Sync.pollTimer = null;
    }
    if (seconds > 0) {
      Sync.pollTimer = setInterval(function () {
        if (document.visibilityState === 'visible' && Sync.isReady()) {
          Sync.pull(app, true);
        }
      }, seconds * 1000);
    }
  };
})(window);
