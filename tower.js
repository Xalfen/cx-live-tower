// F1-style timing tower renderer + Chronorace data normalisation.
// DOM is built with createElement/textContent only (no innerHTML, no remote assets)
// so it works under strict page CSP / Trusted Types.
(() => {
  if (self.CXTower) return;

  const ROW_H = 27;
  const GROUP_GAP = 4;

  const NATION_COLORS = {
    NED: '#ff7a00', BEL: '#f5d000', FRA: '#2a5bd7', GBR: '#d0102e', CZE: '#1d5fb4',
    ITA: '#0a9c4f', ESP: '#e0201b', SUI: '#e2231a', GER: '#9a9a9a', USA: '#3c5ab8',
    LUX: '#4fb3ff', SVK: '#2747a6', POL: '#e8414b', HUN: '#3b8f3b', AUT: '#ef3340',
    DEN: '#c8102e', CAN: '#ff2a2a', IRL: '#169b62', SLO: '#1b5fbf', SWE: '#ffcd00',
    NOR: '#ba0c2f', AUS: '#00843d', JPN: '#e0e0e0', POR: '#046a38', CRO: '#ff3d3d',
    LAT: '#9e3039', LTU: '#fdb913', EST: '#0072ce', FIN: '#4a8fe7', NZL: '#a0a0a0'
  };

  const CSS = `
:host { all: initial; }
.wrap { position: relative; transform-origin: top left; }
.wrap.right { transform-origin: top right; }
.tower {
  width: 300px;
  font-family: "Avenir Next Condensed", "Barlow Condensed", "Roboto Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif;
  font-weight: 600;
  color: #fff;
  background: rgba(14, 14, 20, 0.86);
  border-radius: 10px;
  overflow: hidden;
  box-shadow: 0 10px 30px rgba(0,0,0,.45);
  -webkit-font-smoothing: antialiased;
  font-variant-numeric: tabular-nums;
  user-select: none;
}
.head { display: flex; height: 38px; }
.brand {
  width: 54px; display: flex; align-items: center; justify-content: center;
  background: #e10600; font-weight: 800; font-size: 19px; letter-spacing: .5px; font-style: italic;
}
.lapbox {
  flex: 1; display: flex; align-items: center; justify-content: center; gap: 7px;
  background: #f4f4f4; color: #111; font-size: 21px; font-weight: 700; letter-spacing: .5px;
}
.lapbox .lbl { font-size: 13px; font-weight: 600; color: #555; letter-spacing: 1px; }
.lapbox.finish {
  color: #fff; text-shadow: 0 1px 2px #000;
  background:
    repeating-conic-gradient(#111 0 25%, #f4f4f4 0 50%) 0 0 / 12px 12px;
}
.lapbox.finish .val { background: #111; color: #fff; padding: 1px 10px; border-radius: 4px; text-shadow: none; letter-spacing: 1.5px; }
.lapbox.last { background: #ffd400; }
.sub {
  display: flex; justify-content: space-between; align-items: center;
  padding: 0 10px; height: 22px; font-size: 12px; letter-spacing: 1.2px; text-transform: uppercase;
  color: #cfcfd6; background: rgba(255,255,255,.06); border-bottom: 1px solid rgba(255,255,255,.08);
  white-space: nowrap; overflow: hidden;
}
.sub .race { color: #fff; font-weight: 700; }
.sub .venue { overflow: hidden; text-overflow: ellipsis; margin-left: 8px; }
.rows { position: relative; transition: height .4s ease; }
.row {
  position: absolute; left: 0; right: 0; top: 0; height: ${ROW_H}px;
  display: grid; grid-template-columns: 30px 4px 36px 1fr 22px 20px 62px; align-items: center;
  transition: transform .6s cubic-bezier(.2,.8,.2,1), opacity .35s ease;
  border-bottom: 1px solid rgba(255,255,255,.05);
  font-size: 15.5px; text-transform: uppercase;
}
.row .pos { text-align: center; font-weight: 700; font-size: 15px; color: #fff; }
.row .stripe { height: 17px; border-radius: 1px; }
.row .nat { font-size: 11px; color: #9a9aa6; letter-spacing: .5px; padding-left: 6px; font-weight: 600; }
.row .name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 700; letter-spacing: .2px; padding-right: 2px; }
.row .chg { font-size: 10px; text-align: center; font-weight: 700; }
.row .chg.up { color: #19e07a; }
.row .chg.down { color: #ff4040; }
.row .fl { justify-self: center; }
.row .fl.on {
  width: 16px; height: 14px; border-radius: 3px; background: #a020f0;
  font-size: 9px; line-height: 14px; text-align: center; font-weight: 800; letter-spacing: 0;
}
.row .gap { text-align: right; padding-right: 10px; color: #e6e6ee; font-size: 14.5px; letter-spacing: .3px; }
.row .gap.label { font-size: 11px; color: #9a9aa6; letter-spacing: 1px; }
.row.out { color: #8a8a94; }
.row.out .name, .row.out .pos { color: #8a8a94; }
.row.flash-up { animation: fu 1.6s ease; }
.row.flash-down { animation: fd 1.6s ease; }
@keyframes fu { 0% { background: rgba(25,224,122,.35); } 100% { background: transparent; } }
@keyframes fd { 0% { background: rgba(255,64,64,.30); } 100% { background: transparent; } }
.msg { padding: 14px 12px; font-size: 13px; letter-spacing: 1px; color: #cfcfd6; text-transform: uppercase; text-align: center; }
.msg:empty { display: none; }
.foot {
  display: flex; justify-content: space-between; align-items: center;
  height: 20px; padding: 0 10px; font-size: 10.5px; letter-spacing: 1.2px; color: #9a9aa6; text-transform: uppercase;
  background: rgba(255,255,255,.04);
}
.foot .live::before { content: ""; display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: #e10600; margin-right: 5px; vertical-align: 0; }
.foot .live.stale::before { background: #ffb400; }
.foot .live.off::before { background: #666; }
.toast {
  position: absolute; left: 50%; top: 44px; transform: translateX(-50%);
  background: rgba(0,0,0,.85); color: #fff; padding: 6px 12px; border-radius: 6px;
  font-family: inherit; font-size: 13px; letter-spacing: 1px; text-transform: uppercase; white-space: nowrap;
  opacity: 0; transition: opacity .25s ease; pointer-events: none;
}
.toast.on { opacity: 1; }
`;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function setText(e, t) { t = t == null ? '' : String(t); if (e.textContent !== t) e.textContent = t; }
  function setClass(e, c) { if (e.className !== c) e.className = c; }

  function fmtTime(ms) {
    if (ms == null || isNaN(ms)) return '';
    const s = Math.round(ms / 1000);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    const p = n => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${p(m)}:${p(sec)}` : `${m}:${p(sec)}`;
  }
  function fmtGap(ms) { return ms == null || isNaN(ms) ? '' : '+' + fmtTime(ms); }

  // Chronorace overview + registration -> flat model
  function normalize(ov, reg) {
    if (!ov || typeof ov !== 'object') return { status: 'upcoming', rows: [] };
    reg = reg || {};
    const st = String(ov.Status || '');
    let status = 'upcoming';
    if (/finish/i.test(st)) status = 'finished';
    else if (/progress|running|started/i.test(st)) status = 'live';
    else if (ov.FirstFinished) status = 'finished';
    else if ((ov.CurLap || 0) > 0) status = 'live';

    const groupOf = {};
    (ov.Groups || []).forEach((g, gi) => (g.Riders || []).forEach(b => { groupOf[b] = gi; }));
    const fastestBib = ov.FastestLaps && ov.FastestLaps[0] ? ov.FastestLaps[0].Dossard : null;

    const data = (ov.OverviewData || []).slice().sort((a, b) => (a.Pos || 9999) - (b.Pos || 9999));
    const leaderLap = data[0] && data[0].CurrentSituation ? data[0].CurrentSituation.Lap : null;

    const rows = data.map(o => {
      const r = reg[String(o.Dossard)] || {};
      const cs = o.CurrentSituation || {};
      const code = String(o.Status || 'OK').toUpperCase();
      let lapsDown = 0;
      if (code === 'R80' && leaderLap != null && cs.Lap != null) lapsDown = Math.max(0, leaderLap - cs.Lap);
      return {
        bib: o.Dossard,
        pos: o.Pos,
        strPos: String(o.StrPos || o.Pos || '').replace(/\.$/, ''),
        name: (r.LastName || r.Nom || ('#' + o.Dossard)).trim(),
        first: r.FirstName || '',
        nat: r.Pays || '',
        team: r.Team || '',
        status: code,
        inRace: !!o.InRace,
        lap: cs.Lap,
        gapLeader: cs.GapWithFirst,
        gapPrev: cs.GapWithPrev,
        totalTime: cs.TotalTime,
        lapsDown,
        group: groupOf[o.Dossard] != null ? groupOf[o.Dossard] : -1,
        fastest: fastestBib != null && fastestBib === o.Dossard
      };
    });

    return {
      status,
      lap: ov.CurLap || 0,
      maxLaps: ov.MaxLaps || 0,
      left: ov.Left,
      firstFinished: !!ov.FirstFinished,
      raceTime: ov.RaceTime,
      start: ov.RaceStartDateTime,
      rows
    };
  }

  function create() {
    const host = document.createElement('cx-live-tower');
    // Popover = browser "top layer": stays above players that use <dialog>/popovers,
    // which no z-index can beat. UA popover styles are neutralised inline.
    const canPop = typeof host.showPopover === 'function';
    if (canPop) host.setAttribute('popover', 'manual');
    host.style.cssText = 'inset:auto;position:fixed;z-index:2147483647;pointer-events:none;top:90px;left:24px;' +
      'margin:0;padding:0;border:0;background:transparent;overflow:visible;width:auto;height:auto;display:block;';
    function ensureTop() {
      if (!canPop || !host.isConnected) return;
      try { if (!host.matches(':popover-open')) host.showPopover(); } catch (e) { /* not fatal */ }
    }
    const root = host.attachShadow({ mode: 'open' });
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
      root.adoptedStyleSheets = [sheet];
    } catch (e) {
      root.appendChild(el('style', null, CSS));
    }

    const wrap = el('div', 'wrap');
    const tower = el('div', 'tower');
    const head = el('div', 'head');
    const brand = el('div', 'brand', 'CX');
    const lapbox = el('div', 'lapbox');
    const lapLbl = el('span', 'lbl', '');
    const lapVal = el('span', 'val', '');
    lapbox.append(lapLbl, lapVal);
    head.append(brand, lapbox);
    const sub = el('div', 'sub');
    const subRace = el('span', 'race', '');
    const subVenue = el('span', 'venue', '');
    sub.append(subRace, subVenue);
    const rowsBox = el('div', 'rows');
    const msg = el('div', 'msg', '');
    const foot = el('div', 'foot');
    const footL = el('span', 'live', 'LIVE');
    const footR = el('span', 'right', '');
    foot.append(footL, footR);
    const toastEl = el('div', 'toast', '');
    tower.append(head, sub, rowsBox, msg, foot);
    wrap.append(tower, toastEl);
    root.append(wrap);

    const rowEls = new Map();
    const prevPos = new Map();
    const changes = new Map();
    let raceKey = null;
    let toastTimer = null;

    function makeRow() {
      const r = el('div', 'row');
      r._pos = el('span', 'pos');
      r._stripe = el('span', 'stripe');
      r._nat = el('span', 'nat');
      r._name = el('span', 'name');
      r._chg = el('span', 'chg');
      r._fl = el('span', 'fl');
      r._gap = el('span', 'gap');
      r.append(r._pos, r._stripe, r._nat, r._name, r._chg, r._fl, r._gap);
      return r;
    }

    function clearRows() {
      rowEls.forEach(e => e.remove());
      rowEls.clear(); prevPos.clear(); changes.clear();
    }

    function gapText(r, i, m) {
      if (r.status !== 'OK') {
        if (r.status === 'R80') return r.lapsDown > 0 ? `-${r.lapsDown} LAP${r.lapsDown > 1 ? 'S' : ''}` : 'R80';
        return { text: r.status, label: true };
      }
      if (i === 0) {
        if (m.status === 'finished' && r.totalTime) return fmtTime(r.totalTime);
        return { text: m.gapMode === 'interval' ? 'INTERVAL' : 'LEADER', label: true };
      }
      if (m.gapMode === 'interval') {
        if (!r.gapPrev) return { text: '—', label: true };
        return fmtGap(r.gapPrev);
      }
      if (r.gapLeader == null) return '';
      return fmtGap(r.gapLeader);
    }

    function render(m) {
      const now = Date.now();
      // header
      let lbl = '', val = '', cls = 'lapbox';
      if (m.status === 'live') {
        if (m.firstFinished) { val = 'FINISH'; cls += ' finish'; }
        else if (!m.lap) { val = 'START'; }
        else if (m.maxLaps && m.lap >= m.maxLaps) { val = 'LAST LAP'; cls += ' last'; }
        else { lbl = 'LAP'; val = m.maxLaps ? `${m.lap}/${m.maxLaps}` : String(m.lap); }
      } else if (m.status === 'finished') { val = 'FINISH'; cls += ' finish'; }
      else if (m.status === 'buffering') { lbl = 'SYNC'; val = `${m.bufferLeft || 0}s`; }
      else if (m.status === 'upcoming') { val = 'NOT STARTED'; }
      else { val = 'CX LIVE'; }
      setClass(lapbox, cls); setText(lapLbl, lbl); setText(lapVal, val);
      setText(subRace, m.raceName || '');
      setText(subVenue, m.venue || '');

      // footer
      let liveCls = 'live';
      let liveTxt = 'LIVE TIMING';
      if (m.error) { liveCls += ' off'; liveTxt = 'NO SIGNAL'; }
      else if (m.stale) { liveCls += ' stale'; liveTxt = 'SIGNAL LOST'; }
      else if (m.status !== 'live') { liveCls += ' off'; liveTxt = m.status === 'finished' ? 'FINAL' : 'LIVE TIMING'; }
      setClass(footL, liveCls); setText(footL, liveTxt);
      setText(footR, m.delay ? `DELAY ${m.delay}s` : (m.gapMode === 'interval' ? 'INTERVAL' : 'GAP TO LEADER'));

      setText(msg, m.message || '');

      // rows
      if (m.raceKey !== raceKey) { clearRows(); raceKey = m.raceKey; }
      const list = (m.rows || []).slice(0, m.limit || 20);
      const seen = new Set();
      let y = 0, prevGroup = null;
      list.forEach((r, i) => {
        if (m.groupBreaks && m.status === 'live' && i > 0 && r.group !== prevGroup) y += GROUP_GAP;
        prevGroup = r.group;
        let e = rowEls.get(r.bib);
        if (!e) {
          e = makeRow();
          e.style.opacity = '0';
          e.style.transform = `translateY(${y + 14}px)`;
          rowsBox.appendChild(e);
          rowEls.set(r.bib, e);
          void e.offsetHeight; // commit start state so the transition runs
        }
        // position change tracking
        const pp = prevPos.get(r.bib);
        if (pp != null && r.pos != null && pp !== r.pos && r.status === 'OK') {
          const d = pp - r.pos;
          changes.set(r.bib, { d, until: now + 8000 });
          e.classList.remove('flash-up', 'flash-down');
          void e.offsetWidth;
          e.classList.add(d > 0 ? 'flash-up' : 'flash-down');
        }
        if (r.pos != null) prevPos.set(r.bib, r.pos);

        setText(e._pos, r.status === 'OK' || r.status === 'R80' ? (r.strPos || r.pos) : '');
        e._stripe.style.background = NATION_COLORS[r.nat] || '#5a5a66';
        setText(e._nat, r.nat);
        setText(e._name, r.name);
        const c = changes.get(r.bib);
        if (c && c.until > now) {
          setClass(e._chg, 'chg ' + (c.d > 0 ? 'up' : 'down'));
          setText(e._chg, (c.d > 0 ? '▲' : '▼') + Math.abs(c.d));
        } else {
          if (c) changes.delete(r.bib);
          setClass(e._chg, 'chg'); setText(e._chg, '');
        }
        setClass(e._fl, r.fastest ? 'fl on' : 'fl');
        setText(e._fl, r.fastest ? 'FL' : '');
        const g = gapText(r, i, m);
        if (typeof g === 'object') { setClass(e._gap, 'gap label'); setText(e._gap, g.text); }
        else { setClass(e._gap, 'gap'); setText(e._gap, g); }
        setClass(e, 'row' + (r.status !== 'OK' ? ' out' : '') +
          (e.classList.contains('flash-up') ? ' flash-up' : '') +
          (e.classList.contains('flash-down') ? ' flash-down' : ''));
        e.style.transform = `translateY(${y}px)`;
        e.style.opacity = '1';
        y += ROW_H;
        seen.add(r.bib);
      });
      rowsBox.style.height = y + 'px';
      rowEls.forEach((e, bib) => {
        if (!seen.has(bib)) {
          rowEls.delete(bib);
          e.style.opacity = '0';
          setTimeout(() => e.remove(), 400);
        }
      });
    }

    function setLayout({ side = 'left', top = 90, scale = 1 } = {}) {
      host.style.top = `${top}px`;
      if (side === 'right') { host.style.left = 'auto'; host.style.right = '24px'; }
      else { host.style.right = 'auto'; host.style.left = '24px'; }
      wrap.className = 'wrap' + (side === 'right' ? ' right' : '');
      wrap.style.transform = `scale(${scale})`;
    }

    function setVisible(v) { host.style.display = v ? 'block' : 'none'; if (v) ensureTop(); }

    function toast(text) {
      setText(toastEl, text);
      toastEl.classList.add('on');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toastEl.classList.remove('on'), 1600);
    }

    function mount(parent) {
      if (host.parentNode !== parent) parent.appendChild(host);
      ensureTop();
    }

    // Re-enter the top layer so we sit above whatever was just put there
    // (e.g. a player iframe/video that went fullscreen).
    function raise() {
      if (!canPop || !host.isConnected) return;
      try { if (host.matches(':popover-open')) host.hidePopover(); host.showPopover(); } catch (e) { /* not fatal */ }
    }

    return { host, render, setLayout, setVisible, toast, mount, raise };
  }

  self.CXTower = { create, normalize, fmtGap, fmtTime };
})();
