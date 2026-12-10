# Smooth Selection: a smooth text highlight for Chrome

Smooth Selection is a free, open-source Chrome extension that gives every
website a smooth highlight: when you select text, the highlight glides into
place instead of jumping, filling each line in reading order. It also lets
you change the text highlight color, which Chrome has no setting for: any
color and opacity, rounded corners, or a rainbow. From the maker of
[Smooth Caret](https://github.com/dooovid/smooth-caret), the smooth typing
cursor.

![Smooth Selection: a highlight gliding across lines of text, next to its settings popup](dev/store/screenshot-1.png)

## What it does

- Click inside a highlight: both ends close in on the click.
- Click outside it: it winds back to where it was started.
- Arrow keys: it folds into that end.
- A new selection elsewhere: the old one shrinks toward it while the new one
  grows from where it was started. Text in neither never lights up.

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

From the Chrome Web Store (link to come once it's listed), or from source:
`chrome://extensions` → Developer mode → Load unpacked → pick this folder.

After changing `content.js` (or pulling a change), press the reload arrow on
the extension's card, then reload the page. Reloading only the page keeps
the content script Chrome read when the extension was loaded. The popup is
read from disk each time it opens, so it can look up to date while pages
still run the old script.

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
- Chrome's highlight is hidden with a `::selection` rule only while the
  selection is one this script draws. Chrome keeps drawing in text fields,
  shadow DOM, CodeMirror/Monaco/Ace, Google Docs, and on pages that recolor
  selected text (an overlay can't recolor text). The text inside a field
  that's part of a bigger selection is also left to Chrome.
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
  behavior above and a "Run checks" button (30 scripted checks, most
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
