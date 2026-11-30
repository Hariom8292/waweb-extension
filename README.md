# WA Plus (personal)

A small, **100% free** Chrome extension that adds privacy and comfort features to [WhatsApp Web](https://web.whatsapp.com).
No accounts, no servers, no paid APIs, no tracking: everything runs locally in your browser.

## Features

| | |
|---|---|
| **Privacy blur** | Blur message text, photos/videos, profile pictures, chat-list names & previews, and the open chat's name. Hover to peek. Adjustable strength. Optional "blur everything when the window loses focus". |
| **PIN lock** | Lock WhatsApp Web behind a 4–12 digit PIN. Lock on demand, when WhatsApp opens, or after inactivity. Keystrokes can't reach WhatsApp while locked. 5 wrong tries → 30 s cooldown. |
| **Themes** | Dim, Warm, High-contrast, Ocean, Grape, Rose colour presets (photos keep their real colours), font choice, and a custom CSS box. |
| **Click-to-chat** | Open a chat with any number without saving it as a contact, with an optional pre-filled message. |

### Hotkeys (on the WhatsApp tab)

- **Alt + X**: toggle privacy blur
- **Alt + L**: lock now

## Install (unpacked)

1. Download this repo (Code → Download ZIP) and unzip it, or `git clone` it.
2. Open `chrome://extensions` in Chrome (or Edge/Brave).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and pick the folder that contains `manifest.json`.
5. Pin the extension, open WhatsApp Web, and reload the tab once.

To update after pulling new code: click the ↻ reload icon on the extension card, then reload WhatsApp Web.

## Files

```
manifest.json   Manifest V3 config
settings.js     Defaults + storage helpers (shared)
content.js      Runs on web.whatsapp.com: blur classes, themes, lock screen, hotkeys
content.css     Blur rules. All WhatsApp selectors live here
popup.html/css/js  Toolbar popup (settings, PIN, click-to-chat)
icons/          Extension icons
```

## Notes

- **WhatsApp changes its page markup now and then.** If a blur stops working, the fix is almost always a selector in `content.css`.
- The PIN lock is a privacy screen, not encryption. Someone with access to your unlocked computer could still disable the extension or open DevTools.
- Settings sync through your Chrome profile. The PIN hash stays on this device only (`chrome.storage.local`).
- Not affiliated with WhatsApp or Meta. This extension only changes how the page looks and doesn't touch WhatsApp's internals or network traffic.
