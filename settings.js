// Shared defaults + helpers. Loaded by both the content script and the popup.
// Settings live in chrome.storage.sync; the PIN hash lives in chrome.storage.local
// (never synced to other devices).

const WAP_DEFAULTS = {
  blurEnabled: true,
  blur: {
    messages: true,  // message text in the open chat
    media: true,     // photos / videos / stickers in the open chat
    avatars: true,   // profile pictures everywhere
    chatList: false, // contact names + last-message previews in the left list
    header: false    // contact name at the top of the open chat
  },
  blurAmount: 6,         // px
  unblurOnHover: true,
  blurWhenAway: false,   // blur everything when the browser window loses focus
  autoLockMinutes: 0,    // 0 = off
  lockOnOpen: false,
  theme: {
    preset: "none",      // none | dim | warm | contrast | ocean | grape | rose
    font: "",            // CSS font-family, empty = WhatsApp default
    customCss: ""
  }
};

function wapMerge(base, over) {
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const k in over || {}) {
    const v = over[k];
    out[k] = v && typeof v === "object" && !Array.isArray(v) && base && typeof base[k] === "object"
      ? wapMerge(base[k], v)
      : v;
  }
  return out;
}

async function wapLoadSettings() {
  const { settings } = await chrome.storage.sync.get("settings");
  return wapMerge(WAP_DEFAULTS, settings || {});
}

async function wapSaveSettings(settings) {
  await chrome.storage.sync.set({ settings });
}

async function wapHashPin(pin) {
  const data = new TextEncoder().encode("wa-plus:" + pin);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}

async function wapGetPinHash() {
  const { pinHash } = await chrome.storage.local.get("pinHash");
  return pinHash || null;
}
