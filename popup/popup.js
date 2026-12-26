const api = globalThis.browser ?? globalThis.chrome;
const { DEFAULT_SETTINGS, sanitizeSettings } = globalThis.OwliSettings;

const enabledInput      = document.querySelector("#enabled");
const siteLabel         = document.querySelector("#site");
const siteStatus        = document.querySelector("#siteStatus");
const siteStatusText    = document.querySelector("#siteStatusText");
const siteToggle        = document.querySelector("#siteToggle");
const exceptionNotice   = document.querySelector("#exceptionNotice");
const globalToggle      = document.querySelector("#globalToggle");
const globalLabel       = document.querySelector("#globalToggleLabel");
const modeInputs        = [...document.querySelectorAll("input[name='mode']")];
const pupils            = [document.querySelector(".pupil-l"), document.querySelector(".pupil-r")];
const addExceptionBtn   = document.querySelector("#addException");
const removeExBtn       = document.querySelector("#removeException");
const openSettingsBtn   = document.querySelector("#openSettings");

let hostname = "";
let siteSupported = false;
let activeTabId = null;
let settings = sanitizeSettings(DEFAULT_SETTINGS);

// Eye tracking
document.addEventListener("mousemove", (event) => {
  pupils.forEach((pupil, index) => {
    if (!pupil) return;
    const rect = pupil.closest("svg").getBoundingClientRect();
    const cx = rect.left + rect.width * (index === 0 ? 0.39 : 0.61);
    const cy = rect.top + rect.height * 0.47;
    const angle = Math.atan2(event.clientY - cy, event.clientX - cx);
    pupil.style.transform = `translate(${Math.cos(angle) * 1.2}px,${Math.sin(angle) * 1.2}px)`;
  });
});

async function getActiveTab() {
  try {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    return tab ?? null;
  } catch (error) {
    console.error("Owli: failed to read active tab", error);
    return null;
  }
}

function detectPage(tab) {
  hostname = "";
  siteSupported = false;

  try {
    const url = new URL(tab?.url ?? "");
    if (url.protocol === "http:" || url.protocol === "https:") {
      hostname = url.hostname;
      siteSupported = Boolean(hostname);
    }
  } catch (_) {
    // Internal browser pages or tabs without a URL stay unsupported.
  }
}

function isException() {
  return siteSupported && settings.exceptions.includes(hostname);
}

function render() {
  const exception = isException();
  const siteOverride = settings.siteOverrides[hostname];
  const on = siteSupported && !exception && (siteOverride ?? settings.enabled);

  enabledInput.checked = on;
  enabledInput.disabled = !siteSupported || exception;
  siteToggle.classList.toggle("is-disabled", enabledInput.disabled);

  if (!siteSupported) {
    siteToggle.title = "در این صفحه قابل اجرا نیست";
  } else if (exception) {
    siteToggle.title = "این سایت در لیست استثناهاست";
  } else {
    siteToggle.title = on
      ? "فعال برای این سایت؛ برای غیرفعال کردن کلیک کنید"
      : "غیرفعال برای این سایت؛ برای فعال کردن کلیک کنید";
  }

  siteLabel.textContent = siteSupported ? hostname : "—";
  siteLabel.title = siteSupported ? hostname : "";

  if (!siteSupported) {
    siteStatus.dataset.state = "idle";
    siteStatusText.textContent = "در این صفحه قابل اجرا نیست";
  } else if (exception) {
    siteStatus.dataset.state = "exception";
    siteStatusText.textContent = "این سایت مستثناست";
  } else if (on) {
    siteStatus.dataset.state = "active";
    siteStatusText.textContent = "فعال روی این سایت";
  } else {
    siteStatus.dataset.state = "idle";
    siteStatusText.textContent = "غیرفعال روی این سایت";
  }

  exceptionNotice.hidden = !exception;
  addExceptionBtn.hidden = !siteSupported || exception;
  removeExBtn.hidden = !siteSupported || !exception;

  modeInputs.forEach((input) => {
    input.checked = input.value === settings.mode;
  });

  globalLabel.textContent = settings.enabled
    ? "خاموش کردن روی همه سایت‌ها"
    : "روشن کردن روی همه سایت‌ها";
  globalToggle.classList.toggle("is-off", !settings.enabled);
}

async function persist(patch) {
  try {
    await api.storage.local.set(patch);
  } catch (error) {
    console.error("Owli: failed to save settings", error);
  }
}

async function notifyTab() {
  if (activeTabId === null) return;
  try {
    await api.tabs.sendMessage(activeTabId, { type: "smart-bidi-refresh" });
  } catch (_) {
    // Content script is unavailable on browser-internal or restricted pages.
  }
}

function bindEvents() {
  enabledInput.addEventListener("change", async () => {
    if (!siteSupported) return;
    settings.siteOverrides = {
      ...settings.siteOverrides,
      [hostname]: enabledInput.checked
    };
    render();
    await persist({ siteOverrides: settings.siteOverrides });
    await notifyTab();
  });

  modeInputs.forEach((input) => {
    input.addEventListener("change", async () => {
      if (!input.checked) return;
      settings.mode = input.value;
      await persist({ mode: settings.mode });
      await notifyTab();
    });
  });

  globalToggle.addEventListener("click", async () => {
    settings.enabled = !settings.enabled;
    settings.siteOverrides = {};
    render();
    await persist({
      enabled: settings.enabled,
      siteOverrides: settings.siteOverrides
    });
    await notifyTab();
  });

  addExceptionBtn.addEventListener("click", async () => {
    if (!siteSupported || isException()) return;
    settings.exceptions = [...settings.exceptions, hostname];
    render();
    await persist({ exceptions: settings.exceptions });
    await notifyTab();
  });

  removeExBtn.addEventListener("click", async () => {
    settings.exceptions = settings.exceptions.filter((site) => site !== hostname);
    render();
    await persist({ exceptions: settings.exceptions });
    await notifyTab();
  });

  openSettingsBtn.addEventListener("click", () => {
    api.runtime.openOptionsPage();
  });

  api.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;

    let changed = false;
    for (const key of ["enabled", "mode", "siteOverrides", "exceptions"]) {
      if (key in changes) {
        settings = { ...settings, [key]: changes[key].newValue };
        changed = true;
      }
    }

    if (!changed) return;
    settings = sanitizeSettings(settings);
    render();
  });
}

(async () => {
  const tab = await getActiveTab();
  activeTabId = tab?.id ?? null;
  detectPage(tab);

  try {
    const stored = await api.storage.local.get(sanitizeSettings(DEFAULT_SETTINGS));
    settings = sanitizeSettings(stored);
  } catch (error) {
    console.error("Owli: failed to load settings", error);
  }

  render();
  bindEvents();
})();
