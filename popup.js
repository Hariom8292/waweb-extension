// WA Plus — popup
(async () => {
  const $ = sel => document.querySelector(sel);
  const $$ = sel => [...document.querySelectorAll(sel)];
  let settings = await wapLoadSettings();

  // --- tabs (remember last tab) ---
  const showTab = name => {
    $$("nav button").forEach(b => b.setAttribute("aria-selected", String(b.dataset.tab === name)));
    $$("section[data-panel]").forEach(s => (s.hidden = s.dataset.panel !== name));
    try { localStorage.setItem("wap-tab", name); } catch {}
  };
  $$("nav button").forEach(b => b.addEventListener("click", () => showTab(b.dataset.tab)));
  try { showTab(localStorage.getItem("wap-tab") || "privacy"); } catch { showTab("privacy"); }

  // --- generic bound settings: data-key="a.b" ---
  const getPath = (obj, path) => path.split(".").reduce((o, k) => o?.[k], obj);
  const setPath = (obj, path, val) => {
    const keys = path.split(".");
    const out = structuredClone(obj);
    let o = out;
    keys.slice(0, -1).forEach(k => (o = o[k]));
    o[keys.at(-1)] = val;
    return out;
  };
  let saveTimer;
  const save = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => wapSaveSettings(settings), 250);
  };

  for (const el of $$("[data-key]")) {
    const key = el.dataset.key;
    const v = getPath(settings, key);
    if (el.type === "checkbox") el.checked = !!v;
    else el.value = v ?? "";
    const evt = el.tagName === "TEXTAREA" || el.type === "range" ? "input" : "change";
    el.addEventListener(evt, () => {
      let val = el.type === "checkbox" ? el.checked : el.value;
      if (el.type === "range" || key === "autoLockMinutes") val = Number(val);
      settings = setPath(settings, key, val);
      if (key === "blurAmount") $("#blurAmountOut").textContent = `${val}px`;
      save();
    });
  }
  $("#blurAmountOut").textContent = `${settings.blurAmount}px`;

  // master switch
  const master = $("#blurEnabled");
  master.checked = settings.blurEnabled;
  master.addEventListener("change", () => {
    settings = { ...settings, blurEnabled: master.checked };
    save();
  });

  // theme swatches
  const markSwatch = () =>
    $$("#swatches button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.preset === settings.theme.preset)));
  $$("#swatches button").forEach(b =>
    b.addEventListener("click", () => {
      settings = setPath(settings, "theme.preset", b.dataset.preset);
      markSwatch();
      save();
    })
  );
  markSwatch();

  // --- PIN ---
  const pinMsg = (text, kind = "") => { const m = $("#pinMsg"); m.textContent = text; m.className = `msg ${kind}`; };
  const refreshPinUi = async () => {
    const has = !!(await wapGetPinHash());
    $("#pinTitle").textContent = has ? "Change PIN" : "Set a PIN";
    $("#pinCurrent").hidden = !has;
    $("#pinRemove").hidden = !has;
    return has;
  };
  await refreshPinUi();

  const checkCurrent = async () => {
    const existing = await wapGetPinHash();
    if (!existing) return true;
    return (await wapHashPin($("#pinCurrent").value.trim())) === existing;
  };

  $("#pinForm").addEventListener("submit", async e => {
    e.preventDefault();
    const pin = $("#pinNew").value.trim();
    if (!/^\d{4,12}$/.test(pin)) return pinMsg("PIN must be 4–12 digits.", "err");
    if (pin !== $("#pinConfirm").value.trim()) return pinMsg("PINs don't match.", "err");
    if (!(await checkCurrent())) return pinMsg("Current PIN is wrong.", "err");
    await chrome.storage.local.set({ pinHash: await wapHashPin(pin) });
    $$("#pinForm input").forEach(i => (i.value = ""));
    await refreshPinUi();
    pinMsg("PIN saved.", "ok");
  });

  $("#pinRemove").addEventListener("click", async () => {
    if (!(await checkCurrent())) return pinMsg("Enter your current PIN to remove it.", "err");
    await chrome.storage.local.remove("pinHash");
    $$("#pinForm input").forEach(i => (i.value = ""));
    await refreshPinUi();
    pinMsg("PIN removed. Lock is off.", "ok");
  });

  // --- WhatsApp tab helpers ---
  const waTabs = () => chrome.tabs.query({ url: "https://web.whatsapp.com/*" });

  $("#lockNow").addEventListener("click", async () => {
    if (!(await wapGetPinHash())) return pinMsg("Set a PIN first.", "err");
    const tabs = await waTabs();
    if (!tabs.length) return pinMsg("No WhatsApp Web tab is open.", "err");
    await Promise.all(tabs.map(t => chrome.tabs.sendMessage(t.id, { type: "wap-lock" }).catch(() => {})));
    window.close();
  });

  // --- click to chat ---
  $("#c2c").addEventListener("submit", async e => {
    e.preventDefault();
    const msg = $("#c2cMsg");
    const phone = $("#c2cPhone").value.replace(/[^\d]/g, "");
    if (phone.length < 8 || phone.length > 15) {
      msg.textContent = "Enter the full number with country code (digits only).";
      msg.className = "msg err";
      return;
    }
    const text = $("#c2cText").value.trim();
    const url = `https://web.whatsapp.com/send?phone=${phone}${text ? `&text=${encodeURIComponent(text)}` : ""}`;
    const [tab] = await waTabs();
    if (tab) {
      await chrome.tabs.update(tab.id, { url, active: true });
      await chrome.windows.update(tab.windowId, { focused: true });
    } else {
      await chrome.tabs.create({ url });
    }
    window.close();
  });
})();
