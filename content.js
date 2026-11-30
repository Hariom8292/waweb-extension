// WA Plus — content script for web.whatsapp.com
// Privacy blur classes, theme injection, PIN lock screen, idle auto-lock, hotkeys.
// Hotkeys: Alt+X toggle blur · Alt+L lock now
(() => {
  const root = document.documentElement;
  let settings = WAP_DEFAULTS;
  let pinHash = null;
  let locked = false;
  let lastActivity = Date.now();

  // ---------------------------------------------------------------- blur + theme
  const THEMES = {
    none:     { filter: "", hue: 0 },
    dim:      { filter: "brightness(.82)", hue: 0 },
    warm:     { filter: "sepia(.28) saturate(1.1)", hue: 0 },
    contrast: { filter: "contrast(1.2)", hue: 0 },
    ocean:    { filter: "hue-rotate(65deg)", hue: 65 },
    grape:    { filter: "hue-rotate(130deg)", hue: 130 },
    rose:     { filter: "hue-rotate(190deg)", hue: 190 }
  };

  function applySettings() {
    const s = settings;
    const on = s.blurEnabled;
    root.classList.toggle("wap-b-messages", on && s.blur.messages);
    root.classList.toggle("wap-b-media", on && s.blur.media);
    root.classList.toggle("wap-b-avatars", on && s.blur.avatars);
    root.classList.toggle("wap-b-chatlist", on && s.blur.chatList);
    root.classList.toggle("wap-b-header", on && s.blur.header);
    root.classList.toggle("wap-hover", s.unblurOnHover);
    root.style.setProperty("--wap-blur", `${Number(s.blurAmount) || 6}px`);
    if (!s.blurWhenAway) root.classList.remove("wap-away");
    applyTheme();
  }

  function applyTheme() {
    const t = THEMES[settings.theme.preset] || THEMES.none;
    root.style.setProperty("--wap-counter", `hue-rotate(${-t.hue}deg)`);
    let css = "";
    if (t.filter) css += `#app > div { filter: ${t.filter}; }\n`;
    const font = (settings.theme.font || "").replace(/[;{}<>]/g, "");
    if (font) css += `#app, #app * { font-family: ${font}, system-ui, sans-serif !important; }\n`;
    css += settings.theme.customCss || "";
    let el = document.getElementById("wap-theme");
    if (!el) {
      el = document.createElement("style");
      el.id = "wap-theme";
      (document.head || root).appendChild(el);
    }
    el.textContent = css;
  }

  // ---------------------------------------------------------------- overlay UI
  // Lives in a closed shadow root so WhatsApp's styles can't touch it.
  const host = document.createElement("wap-overlay");
  const shadow = host.attachShadow({ mode: "closed" });
  shadow.innerHTML = `
    <style>
      :host { all: initial; }
      .lock {
        position: fixed; inset: 0; z-index: 2147483647;
        display: none; align-items: center; justify-content: center;
        background: rgba(11, 20, 26, .72); backdrop-filter: blur(6px);
        font: 15px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; color: #e9edef;
      }
      .lock.show { display: flex; }
      .card {
        width: min(320px, calc(100vw - 32px)); padding: 28px 24px 22px;
        background: #202c33; border-radius: 16px; text-align: center;
        box-shadow: 0 20px 60px rgba(0,0,0,.45);
      }
      .icon { width: 44px; height: 44px; margin: 0 auto 12px; border-radius: 50%;
        background: #25d366; display: grid; place-items: center; }
      h2 { margin: 0 0 4px; font-size: 18px; font-weight: 600; }
      p { margin: 0 0 18px; color: #8696a0; font-size: 13px; }
      input {
        box-sizing: border-box; width: 100%; padding: 12px; border-radius: 10px;
        border: 1px solid #2a3942; background: #111b21; color: #e9edef;
        font-size: 20px; letter-spacing: 8px; text-align: center; outline: none;
      }
      input:focus { border-color: #25d366; }
      button {
        margin-top: 12px; width: 100%; padding: 11px; border: 0; border-radius: 10px;
        background: #25d366; color: #0b141a; font-weight: 600; font-size: 15px; cursor: pointer;
      }
      button:disabled { opacity: .5; cursor: not-allowed; }
      .err { min-height: 18px; margin-top: 10px; color: #f15c6d; font-size: 13px; }
      .shake { animation: shake .3s; }
      @keyframes shake { 25% { transform: translateX(-6px) } 75% { transform: translateX(6px) } }
      .toast {
        position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%);
        z-index: 2147483647; padding: 10px 16px; border-radius: 10px;
        background: #202c33; color: #e9edef; font: 14px system-ui, sans-serif;
        box-shadow: 0 8px 24px rgba(0,0,0,.35); opacity: 0; transition: opacity .2s;
        pointer-events: none;
      }
      .toast.show { opacity: 1; }
    </style>
    <div class="lock" role="dialog" aria-modal="true" aria-label="WhatsApp locked">
      <form class="card" autocomplete="off">
        <div class="icon">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="#0b141a"><path d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5Zm-3 8V7a3 3 0 1 1 6 0v3H9Z"/></svg>
        </div>
        <h2>WhatsApp is locked</h2>
        <p>Enter your WA Plus PIN</p>
        <input type="password" inputmode="numeric" maxlength="12" aria-label="PIN" />
        <button type="submit">Unlock</button>
        <div class="err" aria-live="polite"></div>
      </form>
    </div>
    <div class="toast" role="status"></div>`;

  const lockEl = shadow.querySelector(".lock");
  const form = shadow.querySelector("form");
  const input = shadow.querySelector("input");
  const btn = shadow.querySelector("button");
  const errEl = shadow.querySelector(".err");
  const toastEl = shadow.querySelector(".toast");
  let failures = 0;
  let cooldownUntil = 0;
  let toastTimer;

  function mountHost() {
    if (!host.isConnected) root.appendChild(host);
  }

  function toast(msg) {
    mountHost();
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2200);
  }

  function lock() {
    if (!pinHash) {
      toast("Set a PIN in the WA Plus popup first");
      return;
    }
    locked = true;
    mountHost();
    root.classList.add("wap-locked");
    lockEl.classList.add("show");
    input.value = "";
    errEl.textContent = "";
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    setTimeout(() => input.focus(), 30);
  }

  function unlock() {
    locked = false;
    failures = 0;
    root.classList.remove("wap-locked");
    lockEl.classList.remove("show");
    lastActivity = Date.now();
  }

  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (Date.now() < cooldownUntil) return;
    const pin = input.value.trim();
    if (!pin) return;
    if ((await wapHashPin(pin)) === pinHash) return unlock();
    failures++;
    input.value = "";
    form.classList.remove("shake");
    void form.offsetWidth;
    form.classList.add("shake");
    if (failures >= 5) {
      cooldownUntil = Date.now() + 30000;
      btn.disabled = true;
      errEl.textContent = "Too many attempts. Wait 30 seconds.";
      setTimeout(() => { btn.disabled = false; failures = 0; errEl.textContent = ""; input.focus(); }, 30000);
    } else {
      errEl.textContent = "Wrong PIN";
    }
  });

  // While locked, swallow every keyboard/clipboard event aimed at WhatsApp.
  // Events from inside the shadow root are retargeted to `host`, so they pass.
  for (const type of ["keydown", "keypress", "keyup", "paste", "beforeinput", "input", "drop"]) {
    window.addEventListener(type, e => {
      if (locked && e.target !== host) {
        e.stopImmediatePropagation();
        e.preventDefault();
        if (type === "keydown") input.focus();
      }
    }, true);
  }
  // Keep focus trapped on the PIN box.
  window.addEventListener("focusin", e => {
    if (locked && e.target !== host) setTimeout(() => input.focus(), 0);
  }, true);

  // ---------------------------------------------------------------- hotkeys
  window.addEventListener("keydown", async e => {
    if (!e.altKey || e.ctrlKey || e.metaKey || locked) return;
    if (e.code === "KeyX") {
      e.preventDefault();
      e.stopImmediatePropagation();
      settings = { ...settings, blurEnabled: !settings.blurEnabled };
      applySettings();
      toast(settings.blurEnabled ? "Privacy blur on" : "Privacy blur off");
      await wapSaveSettings(settings);
    } else if (e.code === "KeyL") {
      e.preventDefault();
      e.stopImmediatePropagation();
      lock();
    }
  }, true);

  // ---------------------------------------------------------------- away blur + idle lock
  window.addEventListener("blur", () => {
    if (settings.blurWhenAway) root.classList.add("wap-away");
  });
  window.addEventListener("focus", () => root.classList.remove("wap-away"));

  let lastBump = 0;
  const bump = () => {
    const now = Date.now();
    if (now - lastBump > 1000) { lastBump = now; lastActivity = now; }
  };
  for (const type of ["mousemove", "mousedown", "keydown", "wheel", "touchstart"]) {
    window.addEventListener(type, bump, { passive: true, capture: true });
  }
  setInterval(() => {
    const mins = Number(settings.autoLockMinutes) || 0;
    if (!locked && pinHash && mins > 0 && Date.now() - lastActivity > mins * 60000) lock();
  }, 10000);

  // ---------------------------------------------------------------- wiring
  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg && msg.type === "wap-lock") {
      lock();
      reply({ ok: !!pinHash });
    }
  });

  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area === "sync" && changes.settings) {
      settings = wapMerge(WAP_DEFAULTS, changes.settings.newValue || {});
      applySettings();
    }
    if (area === "local" && changes.pinHash) {
      pinHash = changes.pinHash.newValue || null;
      if (!pinHash && locked) unlock();
    }
  });

  (async () => {
    [settings, pinHash] = await Promise.all([wapLoadSettings(), wapGetPinHash()]);
    applySettings();
    if (settings.lockOnOpen && pinHash) lock();
    // <head> may not exist yet at document_start; move the theme tag once it does.
    document.addEventListener("DOMContentLoaded", () => {
      const el = document.getElementById("wap-theme");
      if (el && document.head && el.parentNode !== document.head) document.head.appendChild(el);
      mountHost();
    });
  })();
})();
