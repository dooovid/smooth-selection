// The console handle, alongside the menu:
//   smoothSelection.set({ color: 'rgba(255, 92, 170, 0.4)', radius: 8 })
//   smoothSelection.off() / smoothSelection.on()
//   smoothSelection.settings
//   smoothSelection.menu()   shows or hides the menu, like a Right Option tap
function setSettings(patch) {
  const known = {};
  for (const [key, value] of Object.entries(patch || {})) {
    if (key in knownDefaults) known[key] = value;
    else console.warn(`Smooth Selection: no setting called "${key}". The settings are ${Object.keys(knownDefaults).join(', ')}.`);
  }
  previewSettings(known);
  persistSettings(known);
  menuUI.reload();
}

window.smoothSelection = Object.freeze({
  set(patch) {
    setSettings(patch);
    return this.settings;
  },
  on() {
    setSettings({ enabled: true });
  },
  off() {
    setSettings({ enabled: false });
  },
  menu(force) {
    toggleMenu(force);
  },
  get settings() {
    return { ...knownDefaults, ...readSaved() };
  },
});

toggleMenu(true);
console.info(
  `%cSmooth Selection%c is on in ${location.host || location.href}. Tap ${MENU_KEY} to show or hide its menu.`,
  'font-weight:bold;color:#8f7cff', '',
);
