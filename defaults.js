// Shared defaults (service worker, content script, popup).
self.CX_DEFAULTS = {
  enabled: true,
  context: 'auto',      // 'auto' = today's Chronorace context (YYYYMMDD_cro) or e.g. '20261129_cro'
  race: 'auto',         // 'auto' = race in progress, or a race code (ME, WE, MU, MJ, WJ…)
  rows: 20,
  gapMode: 'leader',    // 'leader' | 'interval'
  delay: 0,             // seconds: delay the tower to stay in sync with the video stream
  side: 'left',
  top: 90,
  scale: 1,
  onlyWithVideo: false, // only show when the page contains a <video>
  groupBreaks: true     // small gap between race groups
};

self.CX_RACE_NAMES = {
  ME: 'Men Elite', WE: 'Women Elite',
  MU: 'Men U23', WU: 'Women U23',
  MJ: 'Men Junior', WJ: 'Women Junior',
  MU17: 'Men U17', WU17: 'Women U17',
  MU16: 'Men U16', WU16: 'Women U16',
  M03: 'Masters', XR: 'Team Relay'
};

// Merge stored settings over defaults; v2 turned "video only" off by default.
self.CX_merge = stored => {
  const o = { ...self.CX_DEFAULTS, ...(stored || {}) };
  if (!stored || (stored.v || 1) < 2) o.onlyWithVideo = false;
  o.v = 2;
  return o;
};

self.CX_API = 'https://prod.chronorace.be/api/';
self.CX_STORAGE_KEY = 'cxSettings';
