# Smooth Selection privacy policy

*Last updated: December 10, 2026*

Smooth Selection is a Chrome extension that draws the text-selection highlight on web pages itself, so that it glides instead of jumping. It works entirely inside your browser.

## What it reads

To draw its highlight exactly over the text you select, the extension reads, while you have a selection on a page:

- where the selected text is on screen, and the layout of the text around it, so it can draw one bar per line;
- the page's own selection color, when you've picked Match page;
- the site's hostname, to check whether you've turned the extension off there.

All of this stays in memory on your device, is used only to draw the highlight, and is gone when the selection changes. None of it is saved.

## What it stores

Only its own settings: on or off, the sites you turned it off for, glide time, easing, rounding, color and rainbow. They're kept in `chrome.storage.local` on your device and aren't synced. The settings popup also remembers which of its tabs you last had open. Removing the extension deletes all of it.

## What it sends

Nothing. Smooth Selection makes no network requests, loads no remote code and has no analytics, ads, accounts or third-party services. It doesn't collect, sell or share any data.

## Permissions

- **storage**: saves the settings above.
- **activeTab**: when you open the popup, reads the current tab's address so the popup can offer a switch for that site.
- **Runs on all sites**: draws the highlight wherever you select text, on any page.

## Changes and contact

If this policy changes, the new version will be posted here with a new date. The source code is public at [github.com/dooovid/smooth-selection](https://github.com/dooovid/smooth-selection). For questions, [open an issue](https://github.com/dooovid/smooth-selection/issues).
