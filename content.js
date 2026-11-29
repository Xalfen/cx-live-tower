// Content script: polls Chronorace through the service worker, buffers snapshots
// (stream-delay sync), and keeps the tower mounted — including in fullscreen.
(() => {
  if (window.top !== window) return;
  // A previous copy may still be here (extension reloaded / re-injected): if it is
  // alive (fresh heartbeat) keep it, otherwise take over and drop its stale tower.
  if (window.__cxLiveTowerBeat && Date.now() - window.__cxLiveTowerBeat < 2500) return;
  window.__cxLiveTowerBeat = Date.now();
  document.querySelectorAll('cx-live-tower').forEach(e => e.remove());

  const KEY = self.CX_STORAGE_KEY;
  const NAMES = self.CX_RACE_NAMES;
  const POLL_MS = 3000;
  const PICK_MS = 45000;
  const REG_MS = 120000;
  const BUFFER_MS = 60000;

  let S = { ...self.CX_DEFAULTS };
  const tower = CXTower.create();

  let ctx = null;          // resolved Chronorace context, e.g. 20261129_cro
  let race = null;         // resolved race code, e.g. ME
  let meta = { venue: '', races: {} };
  let reg = {}, regKey = '', regTs = 0;
  let buf = [], bufKey = '';
  let lastPick = 0, lastOk = 0, lastErr = '';
  let busy = false, dead = false;
  let noRaceMsg = '';

  // ---------- helpers ----------
  async function api(path) {
    if (!chrome.runtime || !chrome.runtime.id) { dead = true; throw new Error('extension reloaded'); }
    const r = await chrome.runtime.sendMessage({ type: 'api', path });
    if (!r || !r.ok) throw new Error(r ? r.error : 'no response');
    return r.data;
  }

  function todayContext() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_cro`;
  }

  function parseMeta(cms) {
    const out = { venue: '', races: {} };
    if (!cms) return out;
    const dn = String(cms.DisplayName || '');
    const m = dn.match(/\s-\s([^,]+),/);
    out.venue = m ? m[1].trim() : '';
    (cms.Childs || []).forEach(disc => (disc.Childs || []).forEach(cat => {
      if (cat && cat.Name) out.races[cat.Name] = cat.DisplayName || cat.Name;
    }));
    return out;
  }

  async function loadMeta(c) {
    try {
      const m = parseMeta(await api(`results/uci/dh/cms/${c}`));
      if (c === ctx) meta = m;
    } catch (e) { /* cosmetic only */ }
  }

  // Pick the race to display: forced code, else the one in progress, else the
  // most recently started, else the next one.
  async function pickRace() {
    const list = (await api(`results/xco/${ctx}/race-list`)) || [];
    if (S.race !== 'auto') return S.race;
    if (!list.length) return null;
    const ovs = await Promise.all(list.map(code =>
      api(`results/xco/${ctx}/overview/${code}`).then(ov => ({ code, ov })).catch(() => ({ code, ov: null }))));
    const now = Date.now();
    const withData = ovs.filter(x => x.ov && typeof x.ov === 'object');
    const t = x => Date.parse(x.ov.RaceStartDateTime || '') || 0;
    const live = withData.filter(x => /progress|running/i.test(String(x.ov.Status || '')));
    if (live.length) return live.sort((a, b) => t(b) - t(a))[0].code;
    const started = withData.filter(x => t(x) && t(x) <= now).sort((a, b) => t(b) - t(a));
    if (started.length) return started[0].code;
    const upcoming = withData.filter(x => t(x) > now).sort((a, b) => t(a) - t(b));
    if (upcoming.length) return upcoming[0].code;
    return list.includes('ME') ? 'ME' : list[0];
  }

  // ---------- polling ----------
  async function tick() {
    if (busy || dead || !S.enabled) return;
    busy = true;
    try {
      const c = S.context === 'auto' ? todayContext() : S.context;
      if (c !== ctx) { ctx = c; race = null; meta = { venue: '', races: {} }; lastPick = 0; loadMeta(c); }
      const forcedChanged = S.race !== 'auto' && race !== S.race;
      if (!race || forcedChanged || Date.now() - lastPick > PICK_MS) {
        const picked = await pickRace();
        lastPick = Date.now();
        if (picked !== race) race = picked;
      }
      if (!race) {
        noRaceMsg = S.context === 'auto' ? 'Aucune course aujourd’hui' : 'Aucune course trouvée';
        lastOk = Date.now(); lastErr = '';
        return;
      }
      noRaceMsg = '';
      const key = `${ctx}/${race}`;
      if (key !== regKey || Date.now() - regTs > REG_MS) {
        const r = await api(`results/xco/${ctx}/registration/${race}`);
        reg = r || {}; regKey = key; regTs = Date.now();
      }
      const ov = await api(`results/xco/${ctx}/overview/${race}`);
      if (key !== bufKey) { buf = []; bufKey = key; }
      const now = Date.now();
      buf.push({ t: now, snap: CXTower.normalize(ov, reg) });
      const keep = Math.max(BUFFER_MS, S.delay * 1000 + 30000);
      while (buf.length > 2 && buf[1].t < now - keep) buf.shift();
      lastOk = now; lastErr = '';
    } catch (e) {
      lastErr = String((e && e.message) || e);
    } finally {
      busy = false;
    }
  }

  // ---------- rendering ----------
  function mountPoint() {
    const fe = document.fullscreenElement || document.webkitFullscreenElement;
    if (fe && fe.tagName !== 'VIDEO' && fe.tagName !== 'IFRAME') return fe;
    return document.documentElement;
  }

  // <video> may sit inside (open) shadow roots
  function hasVideo(root = document, depth = 0) {
    if (root.querySelector('video')) return true;
    if (depth > 6) return false;
    for (const e of root.querySelectorAll('*')) if (e.shadowRoot && hasVideo(e.shadowRoot, depth + 1)) return true;
    return false;
  }
  let videoSeen = false, videoCheckedAt = 0;

  function frame() {
    if (!dead && !(chrome.runtime && chrome.runtime.id)) dead = true;
    if (dead) { tower.setVisible(false); return; }
    window.__cxLiveTowerBeat = Date.now();
    if (S.onlyWithVideo && Date.now() - videoCheckedAt > 2000) { videoSeen = hasVideo(); videoCheckedAt = Date.now(); }
    const show = S.enabled && (!S.onlyWithVideo || videoSeen);
    lastShow = show;
    tower.setVisible(show);
    if (!show) return;
    tower.mount(mountPoint());

    const now = Date.now();
    const base = {
      raceKey: bufKey,
      raceName: race ? (meta.races[race] || NAMES[race] || race) : 'CX Live',
      venue: meta.venue,
      gapMode: S.gapMode,
      limit: S.rows,
      groupBreaks: S.groupBreaks,
      delay: S.delay,
      stale: lastOk > 0 && now - lastOk > 15000,
      error: !!lastErr && !lastOk
    };

    if (noRaceMsg) { tower.render({ ...base, raceKey: 'none', status: 'none', rows: [], message: noRaceMsg }); return; }
    if (!buf.length) {
      tower.render({ ...base, status: 'none', rows: [], message: lastErr ? 'Connexion au live timing…' : 'Chargement…' });
      return;
    }
    const target = now - S.delay * 1000;
    let snap = null;
    for (let i = buf.length - 1; i >= 0; i--) { if (buf[i].t <= target) { snap = buf[i].snap; break; } }
    if (!snap) {
      // not enough history yet for the requested delay: show nothing rather than spoil
      const left = Math.ceil((buf[0].t - target) / 1000);
      tower.render({ ...base, status: 'buffering', bufferLeft: left, rows: [], message: 'Synchronisation avec le flux…' });
      return;
    }
    tower.render({ ...base, ...snap, message: snap.status === 'upcoming' && !snap.rows.length ? 'Départ à venir' : '' });
  }

  // ---------- fullscreen / SPA re-mounts ----------
  const remount = () => {
    if (!S.enabled || dead) return;
    tower.mount(mountPoint()); tower.raise(); frame();
    setTimeout(() => { if (!dead) { tower.mount(mountPoint()); tower.raise(); } }, 400);
  };
  document.addEventListener('fullscreenchange', remount, true);
  document.addEventListener('webkitfullscreenchange', remount, true);

  // ---------- settings ----------
  function applySettings(next, prev) {
    S = self.CX_merge(next);
    tower.setLayout({ side: S.side, top: S.top, scale: S.scale });
    if (prev) {
      if (prev.delay !== S.delay) tower.toast(S.delay ? `Délai ${S.delay} s` : 'Délai 0 s — direct');
      if (prev.gapMode !== S.gapMode) tower.toast(S.gapMode === 'interval' ? 'Intervalle' : 'Écart au leader');
      if (prev.context !== S.context || prev.race !== S.race) { lastPick = 0; if (prev.context !== S.context) ctx = null; }
      if (!prev.enabled && S.enabled) tick();
    }
    frame();
  }

  chrome.storage.local.get(KEY).then(v => { applySettings(v && v[KEY]); tick(); });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[KEY]) applySettings(changes[KEY].newValue, S);
  });

  // Popup diagnostics
  let lastShow = false;
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg && msg.type === 'shutdown') { dead = true; tower.host.remove(); return; }
    if (msg && msg.type === 'ping') {
      sendResponse({
        injected: true, visible: lastShow, enabled: S.enabled, onlyWithVideo: S.onlyWithVideo,
        video: videoSeen || hasVideo(), mounted: tower.host.isConnected,
        race, ctx, lastOk, lastErr, snapshots: buf.length
      });
    }
  });

  setInterval(tick, POLL_MS);
  setInterval(frame, 500);
})();
