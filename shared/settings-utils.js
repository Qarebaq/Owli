(function initSettingsUtils(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.OwliSettings = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, () => {
  "use strict";

  const VALID_MODES = new Set(["auto", "rtl", "ltr"]);
  const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    mode: "auto",
    siteOverrides: Object.freeze({}),
    exceptions: Object.freeze([])
  });

  const IPV4_RE = /^(?:\d{1,3}\.){3}\d{1,3}$/;
  const IPV6_RE = /^\[[0-9a-f:.]+\]$/i;

  function isValidHostname(hostname) {
    if (!hostname) return false;
    if (hostname === "localhost") return true;
    if (IPV6_RE.test(hostname)) return true;

    if (IPV4_RE.test(hostname)) {
      const parts = hostname.split(".").map(Number);
      return parts.length === 4 && parts.every((part) => part >= 0 && part <= 255);
    }

    if (hostname.length > 253 || !hostname.includes(".")) return false;

    const labels = hostname.split(".");
    return labels.every(
      (label) =>
        label.length > 0 &&
        label.length <= 63 &&
        !label.startsWith("-") &&
        !label.endsWith("-") &&
        /^[a-z0-9-]+$/i.test(label)
    );
  }

  function normalizeHostname(raw) {
    if (typeof raw !== "string") return null;

    const value = raw.trim().toLowerCase();
    if (!value || /\s/.test(value) || value.includes("@")) return null;

    // Reject explicit non-web protocols. Bare domains are parsed with https://.
    const schemeMatch = value.match(/^([a-z][a-z0-9+.-]*):\/\//i);
    if (schemeMatch && !/^https?$/i.test(schemeMatch[1])) return null;

    const candidate = schemeMatch ? value : `https://${value}`;

    let url;
    try {
      url = new URL(candidate);
    } catch (_) {
      return null;
    }

    let hostname = url.hostname.toLowerCase().replace(/\.$/, "");
    if (!hostname) return null;

    // URL normalizes internationalized domains to punycode, matching location.hostname.
    if (!isValidHostname(hostname)) return null;
    return hostname;
  }

  function normalizeMode(mode, fallback = "auto") {
    return VALID_MODES.has(mode) ? mode : fallback;
  }

  function sanitizeSettings(input, defaults = DEFAULT_SETTINGS) {
    const base = defaults && typeof defaults === "object" ? defaults : DEFAULT_SETTINGS;
    const value = input && typeof input === "object" && !Array.isArray(input) ? input : {};

    const rawExceptions = Array.isArray(value.exceptions)
      ? value.exceptions
      : Array.isArray(base.exceptions)
        ? base.exceptions
        : [];

    const exceptions = [];
    for (const item of rawExceptions) {
      const hostname = normalizeHostname(item);
      if (hostname && !exceptions.includes(hostname)) exceptions.push(hostname);
    }

    const rawOverrides =
      value.siteOverrides && typeof value.siteOverrides === "object" && !Array.isArray(value.siteOverrides)
        ? value.siteOverrides
        : base.siteOverrides && typeof base.siteOverrides === "object"
          ? base.siteOverrides
          : {};

    const siteOverrides = {};
    for (const [rawHostname, enabled] of Object.entries(rawOverrides)) {
      if (typeof enabled !== "boolean") continue;
      const hostname = normalizeHostname(rawHostname);
      if (hostname) siteOverrides[hostname] = enabled;
    }

    return {
      enabled: typeof value.enabled === "boolean" ? value.enabled : Boolean(base.enabled ?? true),
      mode: normalizeMode(value.mode ?? base.mode ?? "auto", normalizeMode(base.mode ?? "auto")),
      siteOverrides,
      exceptions
    };
  }

  return {
    VALID_MODES,
    DEFAULT_SETTINGS,
    isValidHostname,
    normalizeHostname,
    normalizeMode,
    sanitizeSettings
  };
});
