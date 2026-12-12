# Smooth Selection: a smooth text highlight for Chrome

Smooth Selection is a free, open-source Chrome extension that gives every
website a smooth highlight: when you select text, the highlight glides into
place instead of jumping, filling each line in reading order. It also lets
you change the text highlight color, which Chrome has no setting for: any
color and opacity, rounded corners, or a rainbow. There's also one script
for desktop apps built on Electron. From the maker of
[Smooth Caret](https://github.com/dooovid/smooth-caret), the smooth typing
cursor.

![Smooth Selection: a highlight gliding across lines of text, next to its settings popup](dev/store/screenshot-1.png)

## What it does

- Click inside a highlight: both ends close in on the click.
- Click outside it: it winds back to where it was started.
- Arrow keys: it folds into that end.
- A new selection elsewhere: the old one shrinks toward it while the new one
  grows from where it was started. Text in neither never lights up.
- Search boxes, text boxes and other fields glide too, scrolling with the
  field's own text.

The popup looks and works like Smooth Caret's, with "Selection" in its name
shown highlighted in your color and rounding:

- Motion: Glide (how long the ends take to arrive, 0 jumps), Easing (Ease
  Out, Ease In & Out, Spring, Linear; the same curves as Smooth Caret's
  caret) and Rounding (the bars' corners).
- Color: Match page (each site's own selection color, else Chrome's) or a
  color of your own from the picker, opacity included. A see-through color
  reads well on light and dark pages alike. Rainbow turns its hue with the
  clock, at a speed you set, with the same formula as Smooth Caret's, so the
  two match.
- An on/off switch and a per-site switch.

Each change shows at once on the try-it text at the top: a motion change
plays its highlight again, and with nothing selected there it selects the
first sentence to show the change on.

## Install

From the Chrome Web Store (link to come once it's listed). It updates
itself from there.

### Without the Web Store

Every version is on the [Releases](https://github.com/dooovid/smooth-selection/releases)
page as a zip.

1. Download `smooth-selection-<version>.zip` from the
   [latest release](https://github.com/dooovid/smooth-selection/releases/latest)
   and unzip it. Keep the folder somewhere it can stay: Chrome loads the
   extension from it each time it starts.
2. Open `chrome://extensions` (`edge://extensions` in Edge,
   `brave://extensions` in Brave) and turn on **Developer mode**, top right.
3. Click **Load unpacked** and pick the unzipped folder.

It won't update itself this way. For a new version, unzip it, move its files
into the same folder, replacing the old ones, and press the reload arrow on
the extension's card. Your settings stay. Loading it from a different
folder makes Chrome treat it as a new extension, without them.

### From source

Clone this repo, then do steps 2 and 3 above with the repo's folder.

After changing `content.js` (or pulling a change), press the reload arrow on
the extension's card, then reload the page. Reloading only the page keeps
the content script Chrome read when the extension was loaded. The popup is
read from disk each time it opens, so it can look up to date while pages
still run the old script.

## Install in an Electron app

Desktop apps like Claude, Slack, Discord and Notion are web pages inside
Electron, where Chrome extensions can't reach.
[`smooth-selection.js`](smooth-selection.js) is the same highlight and
settings menu as a single script you paste into the app's DevTools. Tap
**Right Option** (Right Alt on Windows and Linux) to show or hide its menu.
Settings are saved in the app.

### Paste it into DevTools

1. **Turn on DevTools**, if the app keeps them off:
   - **Claude:** run this, then quit and reopen Claude:
     ```bash
     echo '{"allowDevTools": true}' > ~/Library/Application\ Support/Claude/developer_settings.json
     ```
   - **Discord:** quit Discord, add `"DANGEROUS_ENABLE_DEVTOOLS_ONLY_ENABLE_IF_YOU_KNOW_WHAT_YOURE_DOING": true` to `~/Library/Application Support/discord/settings.json`, and reopen it.
   - **Other apps** often have DevTools on already. If the shortcut in step 3 does nothing, the prompt below can find the setting for you.
2. **Copy the script.** On a Mac this puts it on your clipboard:
   ```bash
   curl -s https://raw.githubusercontent.com/dooovid/smooth-selection/main/smooth-selection.js | pbcopy
   ```
   Or open [`smooth-selection.js`](smooth-selection.js) on GitHub and use its **Copy raw file** button.
3. **Paste it into the console.** Press ⌘⌥I (Ctrl+Shift+I on Windows and Linux), open the **Console** tab, paste and press Enter. If the console warns you about pasting, type `allow pasting`, press Enter and paste again.

Selecting text now glides, and the menu opens: the extension's popup, with
the same settings. It uses Right Option rather than Right Shift so it can
run next to [Smooth Caret's](https://github.com/dooovid/smooth-caret)
script, whose menu is on Right Shift. Pasting it again just opens the menu.
When it leaves a selection to Chrome (in a password field, or where the app
recolors selected text), it says why in the console.

The console works too:

```js
smoothSelection.set({ colorMode: 'custom', color: 'rgba(255, 92, 170, 0.4)', radius: 8 })
smoothSelection.off()  // Chrome's own highlight again; smoothSelection.on() brings it back
smoothSelection.menu()  // shows or hides the menu
smoothSelection.settings  // what it's using now
```

The settings and their defaults are listed at the top of
[`content.js`](content.js) (`DEFAULTS`).

It lasts until the window reloads or the app restarts (the settings stay),
so paste it again then. To make that quicker, save it once as a snippet
under **Sources → Snippets** and run it from there with ⌘Enter (Ctrl+Enter).

**Prompt for an agent:** a coding agent (Claude Code, Codex, Cursor…) can do
steps 1 and 2 for you. Paste this in, with your app's name in the first line:

```text
Help me run Smooth Selection in my ___ desktop app by pasting it into the app's DevTools console.

Smooth Selection (https://github.com/dooovid/smooth-selection) replaces the text-selection highlight with one that glides into place. For apps a browser extension can't reach, it ships as one self-contained script:
https://raw.githubusercontent.com/dooovid/smooth-selection/main/smooth-selection.js
Pasting it into a page's console starts it right away and opens a small settings menu (Right Option shows or hides it). Running it a second time only reopens the menu.

1. Check that the app is built on Electron (or Chromium).
2. Find out whether its DevTools are turned off, and if so, how this app turns them on (a settings file, a flag, an environment variable). Turn them on without modifying the app's own files: they're code-signed and get replaced on every update. Back up any file you change, and ask me before quitting the app if it needs a restart.
3. Download the script and read it before I run it. It should make no network requests. Then copy it to my clipboard.
4. Tell me the shortcut that opens DevTools in this app.

When you're done, tell me how to undo the DevTools change.
```

### More permanent: a launcher made by an agent

Pasting has to be redone every time the app starts. If you want Smooth
Selection in every window automatically, a coding agent can build you a
launcher that starts the app and injects the script itself. It works over
the app's remote debugging port, so while the app runs this way, other
programs on your computer can control it too. Paste this in, with your app's
name in the first line:

```text
Set up Smooth Selection in my ___ desktop app with a launcher.

Smooth Selection (https://github.com/dooovid/smooth-selection) replaces the text-selection highlight with one that glides into place. For apps a browser extension can't reach, it ships as one self-contained script:
https://raw.githubusercontent.com/dooovid/smooth-selection/main/smooth-selection.js
Running it in a page starts it right away and adds a small settings menu (Right Option shows or hides it). Settings are saved in the page's localStorage. Running it a second time only reopens the menu, so injecting it twice is harmless.

What I want: Smooth Selection in every window of the app, every time I open it, and after the app reloads a window. Don't modify the app's own files: they're code-signed and get replaced on every update.

1. Check that the app is built on Electron (or Chromium), and find how to start it from the command line on this computer.
2. Download the script and read it before running it. It should make no network requests.
3. Build a small launcher that quits the app if it's running, starts it with --remote-debugging-port on 127.0.0.1, and stays connected over the Chrome DevTools Protocol. For every page target, including windows opened later, it calls Page.addScriptToEvaluateOnNewDocument with the script, plus Runtime.evaluate once for the page that's already loaded. Make the launcher one thing I can double-click or run, and have it exit when the app quits.
4. If the app ignores or blocks the debugging flag, stop and tell me. I'll paste the script into DevTools instead.
5. Tell me the trade-off: while the debugging port is open, other programs on this computer can control the app.

When you're done, tell me how to start the app with Smooth Selection, and how to undo everything.
```

## How it works

All of it is in `content.js`.

- The two ends of a selection are character positions in a small index of
  the text nodes around it. They ease toward their targets with the chosen
  easing, arriving in about the Glide time.
- Every frame the text between them is measured with `Range.getClientRects()`,
  merged into one bar per line, and drawn in an overlay layer at the text's
  stacking level. The bars multiply on light text backgrounds and screen on
  dark ones, so text stays readable either way. Under Match page, the page's
  own `::selection` background is used as the color when it sets one.
- Text inside an `<input>` or `<textarea>` isn't in the page's DOM, so a
  field's selection is its `selectionStart` and `selectionEnd`, eased the same
  way. A hidden copy of the field's text with the same text styles and width
  (the mirror, as in Smooth Caret) says where they fall. The field's own
  scroll position is read every frame and not eased, and the bars are cut at
  an input's content box or a textarea's padding box.
- Chrome's highlight is hidden with a `::selection` rule only while the
  selection is one this script draws. In a field, only that field's (it gets
  a `smooth-selection-field` attribute, put on only once its text has been
  measured, so a field this can't measure keeps Chrome's highlight). Chrome
  keeps drawing in password fields, fields that don't say where their
  selection is (email, number, date), selections inside shadow DOM (a whole
  field inside one is drawn), CodeMirror/Monaco/Ace, Google Docs, and on
  pages that recolor selected text (an overlay can't recolor text). The text
  inside a field that's part of a bigger page selection is also left to
  Chrome.
- Text on screen is measured every frame; the rest of a big selection (Select
  All on a long page) fills in over the next few frames, starting from the
  middle of the screen. Measured rects are cached until something moves:
  scrolling, resizing, DOM changes, fonts loading, transitions ending, plus a
  check every 500ms while a highlight is up.
- DOM changes inside the selection (typing, a chat re-rendering) rebuild the
  index from the selection as it is then, so stale text is never painted.

## Testing

From this folder, `python3 -m http.server 8793`, then:

- `http://localhost:8793/dev/test.html`: cases for every
  behavior above and a "Run checks" button (40 scripted checks, most
  comparing the bars with Chrome's own rects). `?run` runs them on load. `?timer` runs
  frames on a timer, for a hidden tab or browser pane where
  `requestAnimationFrame` barely runs.
- `http://localhost:8793/dev/popup.html`: the popup outside the extension.

## Releasing

- `dev/render-icons.sh` renders the logo, `dev/icon.svg`, into `icons/` with
  headless Chrome.
- `node dev/store/art/render.mjs` renders the store screenshots and promo
  tiles into `dev/store/` from the pages in `dev/store/art/`. The popup in
  them is the real one, so re-run it after changing the popup.
- `dev/package.sh` zips the extension into `dev/store/` for upload.
- `dev/store/LISTING.md` has every field the Web Store dashboard asks for.
- `node dev/inject/build.mjs` rebuilds `smooth-selection.js`, the Electron
  script, from `content.js`, `ui.js`, the `.ui` block of `popup.html`,
  `popup.css` and `dev/inject/`. Re-run it after changing any of them, and
  commit both. `ui.js` is the settings UI both the popup and that menu
  mount.
- Changing a default in `DEFAULTS` (`content.js` and `ui.js`) would move
  existing users who never touched that setting onto the new value, since
  only changed settings are saved. To keep them on the old one, add an entry
  to `DEFAULT_CHANGES` in `background.js` with the version that changes it
  (and bump `manifest.json` to it), and to `OLD_DEFAULTS` in
  `dev/inject/store.js` for the Electron script (bumping `DEFAULTS_VERSION`).

## Known gaps

- It doesn't look at `prefers-reduced-motion`; neither does Smooth Caret.
- In a window that isn't focused, Chrome greys its highlight. This one keeps
  its color.
- In a panel that scrolls on its own, the highlight can trail the text by one
  frame while the panel scrolls.
- A page that hides selections with its own `::selection` rule (other than the
  editors listed above) gets a highlight anyway.
- Text over a background image is assumed to be on a dark background when it's
  light and vice versa, which picks the blend. Low-contrast text over an image
  can get the wrong one.
- On a page that styles `::selection`, or whose CSS is served from another
  origin, starting a selection in a new element restyles the whole page once
  (to read the page's selection color). That's a few milliseconds on most
  pages and up to ~35ms on huge ones.
- Vertical writing modes aren't tested.

## Folding it into Smooth Caret

`content.js` is one IIFE with its own guard, test flag and debug hooks
(`__SMOOTHSELECTION_TEST__`, `__smoothSelectionDebug`), so it can be added to
Smooth Caret's manifest as a second content script. Most of its settings use
the same keys as Smooth Caret's (`enabled`, `disabledSites`, `duration`,
`easing`, `colorMode`, `color`), so rename them there, for example to
`selectionEnabled`. The popup's controls are a copy of Smooth Caret's
`extension/ui.js`, cut down; there they'd be a third tab or a section of the
existing ones.

## FAQ

**How do I change the highlight color in Chrome?** Chrome has no setting for
it. Install Smooth Selection, click its toolbar icon, open the Color tab and
pick a color. It applies right away in every open tab, and Match page puts
each site's own selection color back.

**Can I keep a custom selection color without the animation?** Yes: set
Glide to 0 ms.

**Does it work in Edge, Brave and other Chromium browsers?** It's a standard
Manifest V3 extension, so it should; it's tested in Chrome and Brave.

**Does it send any data?** No. See below.

## Privacy

It runs entirely in the browser, stores only its settings and sends nothing
anywhere. See [PRIVACY.md](PRIVACY.md).

## License

[GPL-3.0](LICENSE), like Smooth Caret.
