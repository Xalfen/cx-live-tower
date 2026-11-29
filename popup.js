const KEY = self.CX_STORAGE_KEY;
const API = self.CX_API;
const NAMES = self.CX_RACE_NAMES;
let S = { ...self.CX_DEFAULTS };

const $ = id => document.getElementById(id);

function todayContext() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_cro`;
}
function decode(html) { const t = document.createElement('textarea'); t.innerHTML = html; return t.value; }
function opt(value, text) { const o = document.createElement('option'); o.value = value; o.textContent = text; return o; }

async function api(path) {
  const r = await fetch(API + path, { credentials: 'omit', cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

async function save(patch) {
  S = { ...S, ...patch };
  await chrome.storage.local.set({ [KEY]: S });
}

function paint() {
  $('enabled').checked = S.enabled;
  $('onlyWithVideo').checked = S.onlyWithVideo;
  $('groupBreaks').checked = S.groupBreaks;
  $('rows').value = String(S.rows);
  $('delay').value = String(S.delay);
  $('delayOut').textContent = `${S.delay} s`;
  $('top').value = String(S.top);
  $('scale').value = String(S.scale);
  document.querySelectorAll('.seg').forEach(seg => {
    const k = seg.dataset.key;
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === S[k]));
  });
}

async function fillCalendar() {
  const sel = $('context');
  sel.textContent = '';
  const today = todayContext();
  sel.append(opt('auto', `Auto — aujourd’hui (${today.slice(6, 8)}/${today.slice(4, 6)})`));
  try {
    const r = await chrome.runtime.sendMessage({ type: 'calendar' });
    if (r && r.ok) {
      r.data.forEach(ev => sel.append(opt(ev.context, `${ev.date} · ${decode(ev.venue)}`)));
    }
  } catch (e) { /* calendar optional */ }
  if (S.context !== 'auto' && ![...sel.options].some(o => o.value === S.context)) sel.append(opt(S.context, S.context));
  sel.value = S.context;
}

async function fillRaces() {
  const sel = $('race');
  const status = $('raceStatus');
  sel.textContent = '';
  sel.append(opt('auto', 'Auto — course en cours'));
  const ctx = S.context === 'auto' ? todayContext() : S.context;
  status.textContent = 'Chargement…';
  try {
    const [list, cms] = await Promise.all([
      api(`results/xco/${ctx}/race-list`).catch(() => null),
      api(`results/uci/dh/cms/${ctx}`).catch(() => null)
    ]);
    const names = {};
    ((cms && cms.Childs) || []).forEach(d => (d.Childs || []).forEach(c => { names[c.Name] = c.DisplayName; }));
    const codes = list || [];
    const ovs = await Promise.all(codes.map(c => api(`results/xco/${ctx}/overview/${c}`).catch(() => null)));
    let liveName = '';
    codes.forEach((c, i) => {
      const ov = ovs[i];
      if (!ov && !names[c]) return; // categories with no timing data
      let tag = '';
      if (ov) {
        if (/progress|running/i.test(ov.Status || '')) { tag = ' — EN COURS'; liveName = names[c] || NAMES[c] || c; }
        else if (/finish/i.test(ov.Status || '')) tag = ' — terminée';
      } else tag = ' — à venir';
      sel.append(opt(c, `${names[c] || NAMES[c] || c}${tag}`));
    });
    if (S.race !== 'auto' && ![...sel.options].some(o => o.value === S.race)) sel.append(opt(S.race, S.race));
    if (!codes.length) status.textContent = 'Aucune course pour cette date.';
    else if (liveName) { status.textContent = ''; const s = document.createElement('span'); s.className = 'live'; s.textContent = `● En direct : ${liveName}`; status.append(s); }
    else status.textContent = cms && cms.DisplayName ? cms.DisplayName : '';
  } catch (e) {
    status.textContent = 'Live timing injoignable.';
  }
  sel.value = S.race;
}

function wire() {
  $('enabled').addEventListener('change', e => save({ enabled: e.target.checked }));
  $('onlyWithVideo').addEventListener('change', e => save({ onlyWithVideo: e.target.checked }));
  $('groupBreaks').addEventListener('change', e => save({ groupBreaks: e.target.checked }));
  $('rows').addEventListener('change', e => save({ rows: +e.target.value }));
  $('context').addEventListener('change', async e => { await save({ context: e.target.value, race: 'auto' }); fillRaces(); });
  $('race').addEventListener('change', e => save({ race: e.target.value }));
  const setDelay = v => { v = Math.max(0, Math.min(300, v)); $('delayOut').textContent = `${v} s`; $('delay').value = String(v); save({ delay: v }); };
  $('delay').addEventListener('input', e => setDelay(+e.target.value));
  $('dMinus').addEventListener('click', () => setDelay(S.delay - 5));
  $('dPlus').addEventListener('click', () => setDelay(S.delay + 5));
  $('top').addEventListener('input', e => save({ top: +e.target.value }));
  $('scale').addEventListener('input', e => save({ scale: +e.target.value }));
  document.querySelectorAll('.seg').forEach(seg => seg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    save({ [seg.dataset.key]: b.dataset.v }).then(paint);
  }));
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area === 'local' && ch[KEY]) { S = self.CX_merge(ch[KEY].newValue); paint(); }
  });
}

async function diagnose() {
  const d = $('diag');
  const set = (cls, text) => { d.className = 'diag ' + cls; d.textContent = text; };
  let tab;
  try { [tab] = await chrome.tabs.query({ active: true, currentWindow: true }); } catch (e) { return; }
  if (!tab) return;
  let r = null;
  try { r = await chrome.tabs.sendMessage(tab.id, { type: 'ping' }); } catch (e) { r = null; }
  if (!r) {
    set('', 'Tour inactive sur cet onglet : activez ce site ci-dessous (ou rechargez la page).');
    return;
  }
  if (!r.enabled) return set('warn', 'Tour masquée : cochez « Affichée » (ou ⌥⇧T).');
  if (r.onlyWithVideo && !r.video) return set('warn', 'Tour masquée : aucune vidéo détectée. Décochez « Seulement quand une vidéo… ».');
  if (r.lastErr && !r.lastOk) return set('warn', 'Tour affichée, mais live timing injoignable : ' + r.lastErr);
  set('ok', r.race ? `✓ Tour active sur cet onglet — ${r.race} (${r.ctx})` : '✓ Tour active sur cet onglet');
}

// ---------- per-site activation ----------
const SITE_RE = /^https?:\/\/[^*\/]+\/\*$/;
const BUILTIN_RE = /(^|\.)(hbomax|max)\.com$/;
async function extraSites() {
  const { origins = [] } = await chrome.permissions.getAll();
  return origins.filter(o => SITE_RE.test(o) && !o.includes('chronorace.be'));
}
const prettyHost = o => o.replace(/^https?:\/\//, '').replace(/\/\*$/, '').replace(/^www\./, '');

async function paintSite() {
  const hostEl = $('siteHost'), btn = $('siteBtn'), list = $('siteList');
  let url = null;
  try { const [tab] = await chrome.tabs.query({ active: true, currentWindow: true }); url = new URL(tab.url); } catch (e) { url = null; }
  const extra = await extraSites();
  btn.hidden = false; btn.disabled = false; btn.onclick = null; btn.className = 'sitebtn';
  if (!url || !/^https?:$/.test(url.protocol)) {
    hostEl.textContent = '—';
    btn.textContent = 'Page non compatible'; btn.disabled = true;
  } else if (BUILTIN_RE.test(url.hostname)) {
    hostEl.textContent = url.hostname.replace(/^www\./, '');
    btn.textContent = '✓ HBO Max : intégré'; btn.disabled = true;
  } else {
    const pattern = `${url.origin}/*`;
    hostEl.textContent = url.hostname.replace(/^www\./, '');
    if (extra.includes(pattern)) {
      btn.textContent = 'Désactiver sur ce site'; btn.className = 'sitebtn off';
      btn.onclick = async () => { await chrome.permissions.remove({ origins: [pattern] }); paintSite(); };
    } else {
      btn.textContent = 'Activer sur ce site';
      btn.onclick = async () => {
        // permission prompt; the service worker registers + injects on permissions.onAdded
        const ok = await chrome.permissions.request({ origins: [pattern] }).catch(() => false);
        if (ok) { paintSite(); setTimeout(diagnose, 800); }
      };
    }
  }
  list.textContent = '';
  extra.forEach(o => {
    const chip = document.createElement('span'); chip.className = 'chip';
    chip.append(document.createTextNode(prettyHost(o)));
    const x = document.createElement('button'); x.textContent = '✕'; x.title = 'Retirer ce site';
    x.onclick = async () => { await chrome.permissions.remove({ origins: [o] }); paintSite(); };
    chip.append(x); list.append(chip);
  });
}

(async () => {
  S = self.CX_merge((await chrome.storage.local.get(KEY))[KEY]);
  paint();
  wire();
  paintSite();
  diagnose();
  setInterval(diagnose, 3000);
  await fillCalendar();
  fillRaces();
})();
