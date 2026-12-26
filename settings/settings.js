const api = globalThis.browser ?? globalThis.chrome;
const { DEFAULT_SETTINGS, normalizeHostname, sanitizeSettings } = globalThis.OwliSettings;

const $ = (id) => document.getElementById(id);

const navLinks = [...document.querySelectorAll(".nav-link")];
const sections = [...document.querySelectorAll(".section")];
const globalEnabledInput = $("globalEnabled");
const modeInputs = [...document.querySelectorAll("input[name='mode']")];
const addSiteForm = $("addSiteForm");
const newSiteInput = $("newSiteInput");
const inputError = $("inputError");
const exceptionList = $("exceptionList");
const noExceptions = $("noExceptions");
const exceptionCount = $("exceptionCount");
const clearExceptionsBtn = $("clearExceptions");
const overrideList = $("overrideList");
const noOverrides = $("noOverrides");
const overrideCount = $("overrideCount");
const clearOverridesBtn = $("clearOverrides");
const exportBtn = $("exportSettings");
const importBtn = $("importSettings");
const importFileInput = $("importFile");
const dataStatus = $("dataStatus");
const versionElement = $("extVersion");

let settings = sanitizeSettings(DEFAULT_SETTINGS);
let errorTimer;
let statusTimer;

function faNumber(value) {
  return value.toLocaleString("fa-IR");
}

function showError(message) {
  if (!inputError) return;
  inputError.textContent = message;
  clearTimeout(errorTimer);
  if (message) {
    errorTimer = setTimeout(() => {
      inputError.textContent = "";
    }, 3000);
  }
}

function showDataStatus(message, type = "") {
  if (!dataStatus) return;
  dataStatus.textContent = message;
  dataStatus.classList.toggle("is-success", type === "success");
  dataStatus.classList.toggle("is-error", type === "error");
  clearTimeout(statusTimer);
  if (message) {
    statusTimer = setTimeout(() => {
      dataStatus.textContent = "";
      dataStatus.classList.remove("is-success", "is-error");
    }, 4000);
  }
}

async function persist(patch) {
  try {
    await api.storage.local.set(patch);
    return true;
  } catch (error) {
    console.error("Owli: failed to save settings", error);
    showDataStatus("ذخیره تنظیمات با خطا مواجه شد.", "error");
    return false;
  }
}

// Navigation
function showSection(requested, { updateHash = true } = {}) {
  const validSection = sections.some((section) => section.id === requested)
    ? requested
    : "general";

  navLinks.forEach((link) => {
    const active = link.dataset.section === validSection;
    link.classList.toggle("active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });

  sections.forEach((section) => {
    section.classList.toggle("active", section.id === validSection);
  });

  if (updateHash) {
    try {
      history.replaceState(null, "", `#${validSection}`);
    } catch (_) {
      // Ignore history restrictions in unusual browser contexts.
    }
  }
}

navLinks.forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    showSection(link.dataset.section);
  });
});

window.addEventListener("hashchange", () => {
  showSection(location.hash.slice(1), { updateHash: false });
});

// Exceptions
async function removeException(site) {
  settings.exceptions = settings.exceptions.filter((savedSite) => savedSite !== site);
  await persist({ exceptions: settings.exceptions });
  renderExceptions();
}

function createExceptionItem(site) {
  const li = document.createElement("li");
  li.className = "exception-item";

  const domain = document.createElement("span");
  domain.className = "domain";
  domain.textContent = site;
  domain.title = site;

  const badge = document.createElement("span");
  badge.className = "mode-badge";
  badge.textContent = "غیرفعال";

  const removeButton = document.createElement("button");
  removeButton.className = "remove-btn";
  removeButton.type = "button";
  removeButton.title = `حذف ${site}`;
  removeButton.setAttribute("aria-label", `حذف ${site} از استثناها`);
  removeButton.textContent = "×";

  removeButton.addEventListener("click", async () => {
    await removeException(site);
  });

  li.append(domain, badge, removeButton);
  return li;
}

function renderExceptions() {
  if (!exceptionList || !noExceptions) return;

  const list = settings.exceptions;
  exceptionList.replaceChildren();
  noExceptions.hidden = list.length > 0;
  if (exceptionCount) exceptionCount.textContent = faNumber(list.length);
  if (clearExceptionsBtn) clearExceptionsBtn.hidden = list.length === 0;

  list.forEach((site) => {
    exceptionList.appendChild(createExceptionItem(site));
  });
}

// Per-site overrides
async function removeOverride(site) {
  const next = { ...settings.siteOverrides };
  delete next[site];
  settings.siteOverrides = next;
  await persist({ siteOverrides: settings.siteOverrides });
  renderOverrides();
}

function createOverrideItem(site, enabled) {
  const li = document.createElement("li");
  li.className = "exception-item";

  const domain = document.createElement("span");
  domain.className = "domain";
  domain.textContent = site;
  domain.title = site;

  const badge = document.createElement("span");
  badge.className = `mode-badge ${enabled ? "mode-badge--on" : "mode-badge--off"}`;
  badge.textContent = enabled ? "فعال" : "غیرفعال";

  const removeButton = document.createElement("button");
  removeButton.className = "remove-btn";
  removeButton.type = "button";
  removeButton.title = `حذف تنظیم ${site}`;
  removeButton.setAttribute("aria-label", `حذف تنظیم اختصاصی ${site}`);
  removeButton.textContent = "×";

  removeButton.addEventListener("click", async () => {
    await removeOverride(site);
  });

  li.append(domain, badge, removeButton);
  return li;
}

function renderOverrides() {
  if (!overrideList || !noOverrides) return;

  const entries = Object.entries(settings.siteOverrides).sort(([a], [b]) =>
    a.localeCompare(b)
  );

  overrideList.replaceChildren();
  noOverrides.hidden = entries.length > 0;
  if (overrideCount) overrideCount.textContent = faNumber(entries.length);
  if (clearOverridesBtn) clearOverridesBtn.hidden = entries.length === 0;

  for (const [site, enabled] of entries) {
    overrideList.appendChild(createOverrideItem(site, enabled));
  }
}

function renderSettingsControls() {
  if (globalEnabledInput) globalEnabledInput.checked = settings.enabled;

  modeInputs.forEach((inputElement) => {
    inputElement.checked = inputElement.value === settings.mode;
  });
}

function renderAll() {
  renderSettingsControls();
  renderExceptions();
  renderOverrides();
}

// Add exception
function addSite() {
  if (!newSiteInput) return;

  const domain = normalizeHostname(newSiteInput.value);

  if (!domain) {
    showError("آدرس معتبر نیست. مثال: github.com");
    newSiteInput.focus();
    return;
  }

  if (settings.exceptions.includes(domain)) {
    showError("این سایت قبلاً اضافه شده.");
    newSiteInput.focus();
    return;
  }

  settings.exceptions = [...settings.exceptions, domain];
  newSiteInput.value = "";
  showError("");
  renderExceptions();
  persist({ exceptions: settings.exceptions });
  newSiteInput.focus();
}

addSiteForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  addSite();
});

newSiteInput?.addEventListener("input", () => {
  if (inputError?.textContent) showError("");
});

// Global enabled toggle
globalEnabledInput?.addEventListener("change", async () => {
  settings.enabled = globalEnabledInput.checked;
  await persist({ enabled: settings.enabled });
});

// Mode radios
modeInputs.forEach((inputElement) => {
  inputElement.addEventListener("change", async () => {
    if (!inputElement.checked) return;
    settings.mode = inputElement.value;
    await persist({ mode: settings.mode });
  });
});

// Clear helpers
clearExceptionsBtn?.addEventListener("click", async () => {
  if (!settings.exceptions.length) return;
  settings.exceptions = [];
  await persist({ exceptions: [] });
  renderExceptions();
});

clearOverridesBtn?.addEventListener("click", async () => {
  if (!Object.keys(settings.siteOverrides).length) return;
  settings.siteOverrides = {};
  await persist({ siteOverrides: {} });
  renderOverrides();
});

// Import / export
exportBtn?.addEventListener("click", () => {
  const payload = {
    app: "Owli",
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    settings: sanitizeSettings(settings)
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json"
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `owli-settings-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showDataStatus("فایل تنظیمات ساخته شد.", "success");
});

importBtn?.addEventListener("click", () => {
  if (!importFileInput) return;
  importFileInput.value = "";
  importFileInput.click();
});

importFileInput?.addEventListener("change", async () => {
  const file = importFileInput.files?.[0];
  if (!file) return;

  if (file.size > 1024 * 1024) {
    showDataStatus("حجم فایل بیش از حد مجاز است.", "error");
    importFileInput.value = "";
    return;
  }

  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const raw =
      parsed && typeof parsed === "object" && parsed.settings && typeof parsed.settings === "object"
        ? parsed.settings
        : parsed;

    const hasKnownKey =
      raw &&
      typeof raw === "object" &&
      !Array.isArray(raw) &&
      ["enabled", "mode", "siteOverrides", "exceptions"].some((key) => key in raw);

    if (!hasKnownKey) throw new Error("Unrecognized settings file");

    settings = sanitizeSettings(raw);
    await api.storage.local.set(settings);
    renderAll();
    showDataStatus("تنظیمات با موفقیت وارد شد.", "success");
  } catch (error) {
    console.error("Owli: failed to import settings", error);
    showDataStatus("فایل تنظیمات معتبر نیست.", "error");
  } finally {
    importFileInput.value = "";
  }
});

// Keep the page in sync with changes made from the popup or another settings tab.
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
  renderAll();
});

// Version
try {
  const manifest = api.runtime.getManifest();
  if (versionElement) {
    versionElement.textContent = `نسخه ${manifest.version}`;
  }
} catch (error) {
  console.error("Could not read extension version:", error);
}

// Initialize
(async () => {
  try {
    const stored = await api.storage.local.get(sanitizeSettings(DEFAULT_SETTINGS));
    settings = sanitizeSettings(stored);
  } catch (error) {
    console.error("Failed to load settings:", error);
    showError("خطا در بارگذاری تنظیمات.");
  }

  renderAll();

  const params = new URLSearchParams(location.search);
  const requestedSection = params.get("section") || location.hash.slice(1) || "general";
  showSection(requestedSection, {
    updateHash: Boolean(params.get("section") || location.hash.slice(1))
  });
})();
