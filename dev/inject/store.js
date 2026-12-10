// Settings for the pasted-in build. There's no extension storage here, so
// they live in memory until the window reloads. chromeShim stands in for the
// slice of chrome.storage that content.js uses; applyPatch sends it a change
// the way chrome.storage.onChanged would.
const settingsListeners = [];
const overrides = {};
let knownDefaults = {};

const chromeShim = {
  storage: {
    local: {
      get(defaults, cb) {
        knownDefaults = defaults;
        cb({ ...defaults, ...overrides });
      },
    },
    onChanged: { addListener: (fn) => settingsListeners.push(fn) },
  },
};

function applyPatch(patch) {
  const changes = {};
  for (const [key, value] of Object.entries(patch || {})) {
    if (!(key in knownDefaults)) {
      console.warn(`Smooth Selection: no setting called "${key}". The settings are ${Object.keys(knownDefaults).join(', ')}.`);
      continue;
    }
    overrides[key] = value;
    changes[key] = { newValue: value };
  }
  for (const fn of settingsListeners) fn(changes, 'local');
}
