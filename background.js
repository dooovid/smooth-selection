// Keeps people on the glide and rounding they already had when the defaults
// change. Only settings someone changed are saved (content.js and ui.js fill
// the rest from DEFAULTS), so without this an update would move everyone who
// never touched a slider onto the new defaults. A fresh install gets the new
// ones.
//
// Each entry: installs updated from `before` or an older version keep `old`
// for any of its keys they never set.
const DEFAULT_CHANGES = [
  { before: '1.1.1', old: { duration: 150, radius: 4 } }, // 80ms glide, square corners since 1.1.1
];

// -1, 0 or 1 for dotted versions like 1.1.0.
function compareVersions(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

chrome.runtime.onInstalled.addListener(({ reason, previousVersion }) => {
  if (reason !== 'update' || !previousVersion) return;
  const old = {};
  for (const change of DEFAULT_CHANGES) {
    if (compareVersions(previousVersion, change.before) < 0) Object.assign(old, change.old);
  }
  const keys = Object.keys(old);
  if (!keys.length) return;
  chrome.storage.local.get(keys, (saved) => {
    const keep = {};
    for (const key of keys) if (!(key in saved)) keep[key] = old[key];
    if (Object.keys(keep).length) chrome.storage.local.set(keep);
  });
});
