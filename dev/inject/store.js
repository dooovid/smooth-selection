// Settings for the pasted-in build, kept in the page's localStorage since
// there's no extension storage here. chromeShim stands in for the slice of
// chrome.storage that content.js uses; the menu calls previewSettings for
// every change and persistSettings for the throttled saves. inPage is how
// content.js knows it was pasted in (see IN_PAGE there).
const SETTINGS_KEY = 'smoothSelection.settings';
const settingsListeners = [];
let knownDefaults = {};
let saved = null; // the saved settings, read once and kept up to date here

// Like background.js in the extension: settings saved by a script from
// before the defaults changed keep the glide and rounding they had. Only
// changed settings are saved, so a missing key there meant the old default.
// DEFAULTS_KEY marks settings saved since, and a first run.
const DEFAULTS_KEY = 'smoothSelection.defaults';
const DEFAULTS_VERSION = '2'; // 2: 80ms glide, square corners
const OLD_DEFAULTS = { duration: 150, radius: 4 };

function readSaved() {
  if (!saved) {
    let stored = null;
    try {
      stored = localStorage.getItem(SETTINGS_KEY);
      saved = JSON.parse(stored) || {};
    } catch {
      saved = {};
    }
    try {
      if (localStorage.getItem(DEFAULTS_KEY) !== DEFAULTS_VERSION) {
        if (stored !== null) {
          saved = { ...OLD_DEFAULTS, ...saved };
          localStorage.setItem(SETTINGS_KEY, JSON.stringify(saved));
        }
        localStorage.setItem(DEFAULTS_KEY, DEFAULTS_VERSION);
      }
    } catch {
      // Storage blocked: nothing was saved before either.
    }
  }
  return saved;
}

const chromeShim = {
  storage: {
    local: {
      get(defaults, cb) {
        knownDefaults = { ...knownDefaults, ...defaults };
        cb({ ...defaults, ...readSaved() });
      },
    },
    onChanged: { addListener: (fn) => settingsListeners.push(fn) },
  },
  inPage: { replay: null },
};

function previewSettings(patch) {
  const changes = {};
  for (const [key, value] of Object.entries(patch)) changes[key] = { newValue: value };
  for (const fn of settingsListeners) fn(changes, 'local');
}

function persistSettings(patch) {
  Object.assign(readSaved(), patch);
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(saved));
  } catch {
    // Storage blocked: the change lasts until the page reloads.
  }
}
