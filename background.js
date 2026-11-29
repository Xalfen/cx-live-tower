// Service worker: fetches Chronorace JSON for the content script (so the page's
// CSP never gets in the way), parses the season calendar, handles hotkeys.
importScripts('defaults.js');

const API = self.CX_API;
const KEY = self.CX_STORAGE_KEY;
const TMPL_URL = 'https://prod.chronorace.be/angular/js/modules/uci/uci-tmpl.js';
const PATH_RE = /^results\/[A-Za-z0-9_\-\/]+$/;

async function apiFetch(path) {
  if (!PATH_RE.test(path)) throw new Error('bad path');
  const res = await fetch(API + path, { credentials: 'omit', cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

// Season calendar, scraped from Chronorace's own UCI cyclo-cross page template.
async function getCalendar(force) {
  const cached = (await chrome.storage.local.get('cxCalendar')).cxCalendar;
  if (!force && cached && Date.now() - cached.ts < 6 * 3600 * 1000) return cached.events;
  const res = await fetch(TMPL_URL, { credentials: 'omit', cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const js = await res.text();
  const i = js.indexOf('modules/uci/views/cro2020.html');
  if (i < 0) throw new Error('calendar not found');
  const b = js.indexOf('<tbody>', i), e = js.indexOf('</tbody>', b);
  const body = js.slice(b, e);
  const events = [];
  const rowRe = /<tr><td>(.*?)<\/td><td>(.*?)<\/td><td>(.*?)<\/td>/g;
  let m;
  while ((m = rowRe.exec(body))) {
    const ctxs = [...new Set([...m[3].matchAll(/context:'([^']+)'/g)].map(x => x[1]))];
    const races = [...new Set([...m[3].matchAll(/key:'([^']+)'/g)].map(x => x[1]))];
    ctxs.forEach(context => events.push({ date: m[1], venue: m[2], context, races }));
  }
  await chrome.storage.local.set({ cxCalendar: { ts: Date.now(), events } });
  return events;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg) return;
  if (msg.type === 'api') {
    apiFetch(msg.path).then(data => sendResponse({ ok: true, data }), err => sendResponse({ ok: false, error: String(err && err.message || err) }));
    return true;
  }
  if (msg.type === 'calendar') {
    getCalendar(msg.force).then(data => sendResponse({ ok: true, data }), err => sendResponse({ ok: false, error: String(err && err.message || err) }));
    return true;
  }
});

chrome.commands.onCommand.addListener(async cmd => {
  const cur = self.CX_merge((await chrome.storage.local.get(KEY))[KEY]);
  if (cmd === 'toggle-overlay') cur.enabled = !cur.enabled;
  else if (cmd === 'toggle-gap') cur.gapMode = cur.gapMode === 'interval' ? 'leader' : 'interval';
  else if (cmd === 'delay-up') cur.delay = Math.min(300, (cur.delay || 0) + 5);
  else if (cmd === 'delay-down') cur.delay = Math.max(0, (cur.delay || 0) - 5);
  else return;
  await chrome.storage.local.set({ [KEY]: cur });
});

// ---------- sites ----------
// HBO Max is built in (manifest content_scripts). Any other site is opt-in from the
// popup: it requests the site's permission, then we register a content script for it.
const PAGES = ['https://*.hbomax.com/*', 'https://*.max.com/*'];
const FILES = ['defaults.js', 'tower.js', 'content.js'];
const SITE_RE = /^https?:\/\/[^*\/]+\/\*$/;               // exact origin, no wildcard host
const sid = origin => 'site-' + origin.replace(/[^a-z0-9]/gi, '_');

async function extraSites() {
  const { origins = [] } = await chrome.permissions.getAll();
  return origins.filter(o => SITE_RE.test(o) && !o.includes('chronorace.be'));
}

async function syncSites() {
  const wanted = await extraSites();
  const registered = await chrome.scripting.getRegisteredContentScripts();
  const have = new Set(registered.map(r => r.id));
  const want = new Set(wanted.map(sid));
  const drop = registered.filter(r => r.id.startsWith('site-') && !want.has(r.id)).map(r => r.id);
  if (drop.length) await chrome.scripting.unregisterContentScripts({ ids: drop });
  const add = wanted.filter(o => !have.has(sid(o))).map(o => ({
    id: sid(o), matches: [o], js: FILES, runAt: 'document_idle', allFrames: false, persistAcrossSessions: true
  }));
  if (add.length) await chrome.scripting.registerContentScripts(add);
  return wanted;
}

// Inject into tabs already open (install/reload, or a site just enabled).
async function injectOpenTabs(patterns) {
  if (!patterns || !patterns.length) return;
  const tabs = await chrome.tabs.query({ url: patterns }).catch(() => []);
  for (const t of tabs) {
    chrome.scripting.executeScript({ target: { tabId: t.id }, files: FILES }).catch(() => { /* discarded tab */ });
  }
}

async function shutdownTabs(patterns) {
  const tabs = await chrome.tabs.query({}).catch(() => []);
  const hosts = patterns.map(p => new URL(p.replace(/\*$/, '')).origin);
  for (const t of tabs) {
    let o = ''; try { o = new URL(t.url || '').origin; } catch (e) { continue; }
    if (hosts.includes(o)) chrome.tabs.sendMessage(t.id, { type: 'shutdown' }).catch(() => {});
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const extra = await syncSites().catch(() => []);
  injectOpenTabs([...PAGES, ...extra]);
});
chrome.runtime.onStartup.addListener(() => { syncSites().catch(() => {}); });
chrome.permissions.onAdded.addListener(async p => {
  await syncSites().catch(() => {});
  injectOpenTabs((p.origins || []).filter(o => SITE_RE.test(o)));
});
chrome.permissions.onRemoved.addListener(async p => {
  await syncSites().catch(() => {});
  const gone = (p.origins || []).filter(o => SITE_RE.test(o));
  if (gone.length) shutdownTabs(gone);
});
