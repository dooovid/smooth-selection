# Chrome Web Store listing

Everything the developer dashboard asks for, tab by tab. Paste the text in the boxes as it is.

## Package

Upload `dev/store/smooth-selection-<version>.zip`, made by `dev/package.sh`.

## Store listing tab

**Title** and **summary** come from `manifest.json` and can't be edited in the dashboard:

- Title: `Smooth Selection – Animated Text Highlight & Selection Color`
- Summary: `Text selection that glides: the highlight eases from word to word and line to line. Set its speed, easing, rounding and color.`

Like Smooth Caret's, the title leads with the brand and then the words people search for ("text highlight", "selection color"). The store's keyword-spam rule (Yellow Argon) rejects lists of sites or brands and any keyword repeated more than 5 times, so the description names kinds of pages instead of sites.

**Description**

```text
Smooth Selection makes selecting text feel smooth on every website. Instead of snapping into place, the highlight glides after your cursor, fills each line in the order you read it, and folds away just as smoothly.

HOW IT MOVES
• Drag across lines and they fill in reading order; drag back and they clear the same way
• Click inside a highlight and both ends close in on the click
• Click outside it and it winds back to where you started
• Double-click, triple-click, Shift+arrow keys and Select All glide too

MAKE IT YOURS
Open the toolbar popup and try every change live on its own text:
• Glide: how long the highlight takes to arrive, from instant to slow and floaty
• Easing: Ease Out, Ease In & Out, Spring or Linear
• Rounding: from square corners to soft, rounded ones
• Color: any color and opacity, an eyedropper, or Match page to keep each site's own selection color
• Rainbow: cycles through the hues at the speed you pick
• Turn it off on one site, or everywhere, with a single switch

STAYS OUT OF THE WAY
• It asks the browser exactly where the selected text is, so the highlight lines up with it across columns, scrolling panels and wrapped lines.
• Text stays readable: the highlight blends into light and dark pages alike.
• Text fields, code editors, Google Docs and pages that restyle selected text keep Chrome's own highlight.

PRIVATE
Smooth Selection runs entirely in your browser. It collects nothing and sends nothing: no accounts, no analytics, no network requests. The only thing it stores is your settings.

From the maker of Smooth Caret, the smooth typing cursor.

Open source: https://github.com/dooovid/smooth-selection
```

**Category:** Functionality & UI (under Make Chrome Yours)

**Language:** English

**Graphic assets** (all in `dev/store/`)

| Field | File |
| --- | --- |
| Store icon (128×128) | `icon-128.png` |
| Screenshots (1280×800, up to 5) | `screenshot-1.png`, `screenshot-2.png`, `screenshot-3.png`, in that order |
| Small promo tile (440×280) | `promo-small.png` |
| Marquee promo tile (1400×560) | `promo-marquee.png` |
| YouTube video | leave empty |

The screenshots and tiles are rendered by `node dev/store/art/render.mjs`.

**Additional fields**

- Official URL: leave as None. It needs a domain verified in Google Search Console.
- Homepage URL: `https://github.com/dooovid/smooth-selection`
- Support URL: `https://github.com/dooovid/smooth-selection/issues`
- Mature content: off

## Privacy tab

**Single purpose description**

```text
Smooth Selection replaces the text-selection highlight on web pages with an animated one that glides to each new selection, with settings for its speed, easing, corner rounding and color.
```

**Permission justifications**

storage:

```text
Saves the user's highlight settings (on/off, sites they turned it off for, glide time, easing, rounding, color, rainbow) in chrome.storage.local, so every tab uses them and they survive restarts. Nothing is synced or sent anywhere.
```

activeTab:

```text
When the user opens the toolbar popup, the extension reads the current tab's URL to get its hostname, so the popup can show an "On <site>" switch that turns the highlight off for that site. It uses no other tab access.
```

Host permission (the dashboard lists the content script's <all_urls> match here):

```text
The extension draws the highlight for whatever text the user selects, so its content script has to run on every site. It runs in all frames, including about:blank and srcdoc frames, because articles, emails and embedded content are often shown in iframes. The script only reads where the selected text is on screen and the layout of the text around it, in memory, to draw the highlight over it, plus the page's own selection color when the user picked Match page. It makes no network requests and sends no data anywhere.
```

**Are you using remote code?** No, I am not using remote code.

**Data usage**

- What user data do you plan to collect? Tick **none** of the boxes. The extension sends nothing off the device. It does read the selected text's layout locally, which is why there's a privacy policy below.
- Tick all three certifications: you don't sell or transfer user data to third parties, you don't use it for anything unrelated to the single purpose, and you don't use it for creditworthiness or lending.

**Privacy policy URL** (it works once the GitHub repo is public)

```text
https://github.com/dooovid/smooth-selection/blob/main/PRIVACY.md
```

## Distribution tab

- Payments: Free of charge
- Visibility: Public
- Distribution: all regions

## Test instructions tab

```text
No account or setup needed. After installing, open any article (for example a Wikipedia page) and select text by dragging across a few lines: the highlight glides after the cursor and fills the lines in reading order instead of jumping. Click inside the highlight to fold it away, or outside it to rewind it. Click the toolbar icon to open the settings popup. It has its own text at the top, and every change applies live there and in every open tab.
```
