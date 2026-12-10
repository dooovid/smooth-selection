# Chrome Web Store listing

Everything the developer dashboard asks for, tab by tab. Paste the text in the boxes as it is.

## Package

Upload `dev/store/smooth-selection-<version>.zip`, made by `dev/package.sh`.

## Store listing tab

**Title** and **summary** come from `manifest.json` and can't be edited in the dashboard:

- Title: `Smooth Selection – Smooth Highlight & Custom Text Highlight Color`
- Summary: `A smooth highlight for every website: selected text glides into place instead of jumping. Change its color, rounding and speed.`

Written for search. Chrome has no setting for the selection color, so people look for one with words like "highlight color", "selection color" and "custom highlight" (the names of the extensions that already do it: Custom Selection, Selection Colors, Custom Highlight, Highlight Color). None of them animate, so "smooth highlight" is this one's own term. The title carries both, the summary repeats them in a sentence, and the description opens with them, adds an FAQ in the words people ask in (which search engines and AI assistants quote), and keeps every word to 5 uses or fewer: the store's spam policy flags a keyword repeated more than 5 times. It names kinds of pages, not sites or brands, which the same policy also flags.

**Description**

```text
Smooth Selection gives every website a smooth highlight. When you select text, the highlight glides into place instead of jumping: it fills each line in reading order, follows your cursor as you drag, and folds away just as smoothly. It also lets you change the selection color, which Chrome itself has no setting for.

ANIMATED TEXT SELECTION
• Drag across lines and they fill in the order you read them; drag back and they clear the same way
• Click inside the selected words and both ends close in on that spot; click outside and it winds back
• Double-click, triple-click, Shift+arrow keys and Select All glide too

CUSTOM HIGHLIGHT COLOR AND STYLE
Open the toolbar popup and try every change live on its sample paragraph:
• Color: any shade and opacity, an eyedropper, or Match page to keep each site's own
• Rainbow mode: cycles through the hues at the speed you pick
• Rounding: square corners or soft, rounded ones
• Glide: how long it takes to arrive, from instant to slow and floaty
• Easing: Ease Out, Ease In & Out, Spring or Linear
• Turn it off on one site, or everywhere, with a single switch

WORKS WHEREVER YOU READ
• Articles, documentation, search results, email and chat
• Lines up exactly with the words, across columns, scrolling panels and wrapped lines
• Stays readable on light and dark pages alike
• Search boxes and text boxes glide too
• Password fields, code editors, Google Docs and pages that restyle what you select keep Chrome's own look

PRIVATE, FREE AND OPEN SOURCE
Runs entirely in your browser. It collects nothing and sends nothing: no accounts, no analytics, no network requests. The only thing it stores is your settings.

FAQ
How do I change the highlight color in Chrome? Install this extension, click its toolbar icon, open the Color tab and pick a shade. It applies right away in every open tab.
Can I keep the new look but skip the animation? Yes: set Glide to 0 ms.
Is it free? Yes, with no ads, and its code is public on GitHub.

From the maker of Smooth Caret, which does the same for the typing cursor.

Source code: https://github.com/dooovid/smooth-selection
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
