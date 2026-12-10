// Settings for the pasted-in build, kept in the page's localStorage since
// there's no extension storage here. chromeShim stands in for the slice of
// chrome.storage that content.js uses; the menu calls previewSettings for
// every change and persistSettings for the throttled saves. inPage is how
// content.js knows it was pasted in (see IN_PAGE there).
const SETTINGS_KEY = 'smoothSelection.settings';
const settingsListeners = [];
let knownDefaults = {};
let saved = null; // the saved settings, read once and kept up to date here

function readSaved() {
  if (!saved) {
    try {
      saved = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
    } catch {
      saved = {};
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
