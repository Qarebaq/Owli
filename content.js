(() => {
  "use strict";

  const api = globalThis.browser ?? globalThis.chrome;
  const bidi = globalThis.OwliBidi;
  const { DEFAULT_SETTINGS, sanitizeSettings } = globalThis.OwliSettings;

  const ROOT_CLASS = "smart-bidi-enabled";
  const PROCESSED = "data-smart-bidi";
  const STYLE_PROPS = ["direction", "text-align", "unicode-bidi"];
  const RELEVANT_STORAGE_KEYS = new Set(["enabled", "mode", "siteOverrides", "exceptions"]);

  // Only real text blocks are processed. Large message/container elements are
  // intentionally excluded because styling both parent and child breaks mixed text.
  const TEXT_SELECTOR = [
    "p", "li", "blockquote", "dd", "dt", "figcaption",
    "h1", "h2", "h3", "h4", "h5", "h6",
    "td", "th"
  ].join(",");

  const EDITABLE_SELECTOR = [
    "textarea",
    "input[type='text']",
    "input[type='search']",
    "input:not([type])",
    "[contenteditable='true']",
    "[contenteditable='']",
    "[role='textbox']"
  ].join(",");

  const EXCLUDED_SELECTOR = [
    "pre", "code", "kbd", "samp", "svg", "math",
    "script", "style", "select", "option",
    "[contenteditable='false']",
    "[aria-hidden='true']"
  ].join(",");

  let settings = sanitizeSettings(DEFAULT_SETTINGS);
  const hostname = location.hostname;

  // Stores the page's original dir attribute and inline bidi styles so Owli can
  // be disabled or reconfigured without erasing styles owned by the website.
  const originalStates = new WeakMap();

  function effectiveEnabled() {
    if (settings.exceptions.includes(hostname)) return false;
    const override = settings.siteOverrides[hostname];
    return typeof override === "boolean" ? override : settings.enabled;
  }

  function isExcluded(el) {
    return Boolean(el.closest(EXCLUDED_SELECTOR));
  }

  function isEditable(el) {
    return Boolean(el.matches?.(EDITABLE_SELECTOR));
  }

  function isInsideEditable(el) {
    return Boolean(el.closest(EDITABLE_SELECTOR));
  }

  function rawText(el) {
    return ("value" in el ? el.value : el.textContent) || "";
  }

  function rememberOriginalState(el) {
    if (originalStates.has(el)) return;

    const styles = {};
    for (const prop of STYLE_PROPS) {
      styles[prop] = {
        value: el.style.getPropertyValue(prop),
        priority: el.style.getPropertyPriority(prop)
      };
    }

    originalStates.set(el, {
      hadDir: el.hasAttribute("dir"),
      dir: el.getAttribute("dir"),
      styles
    });
  }

  function restoreOriginalState(el) {
    const state = originalStates.get(el);

    if (!state) {
      for (const prop of STYLE_PROPS) el.style.removeProperty(prop);
      el.removeAttribute("dir");
    } else {
      if (state.hadDir) el.setAttribute("dir", state.dir ?? "");
      else el.removeAttribute("dir");

      for (const prop of STYLE_PROPS) {
        const saved = state.styles[prop];
        if (saved.value) el.style.setProperty(prop, saved.value, saved.priority);
        else el.style.removeProperty(prop);
      }

      originalStates.delete(el);
    }

    el.removeAttribute(PROCESSED);
  }

  function setStyle(el, prop, value) {
    if (
      el.style.getPropertyValue(prop) === value &&
      el.style.getPropertyPriority(prop) === "important"
    ) {
      return;
    }
    el.style.setProperty(prop, value, "important");
  }

  function removeStyle(el, prop) {
    if (el.style.getPropertyValue(prop)) el.style.removeProperty(prop);
  }

  function setAutoDirection(el, text) {
    const alignment = bidi.preferredAlignment(text);

    if (!alignment) {
      if (el.hasAttribute(PROCESSED)) restoreOriginalState(el);
      return;
    }

    rememberOriginalState(el);
    el.setAttribute(PROCESSED, "auto");

    if (el.getAttribute("dir") !== "auto") el.setAttribute("dir", "auto");
    setStyle(el, "text-align", alignment === "rtl" ? "right" : "left");

    // Do not force unicode-bidi here. dir=auto lets the browser's Unicode bidi
    // algorithm correctly arrange Persian, English, numbers, punctuation and links.
    removeStyle(el, "direction");
    removeStyle(el, "unicode-bidi");
  }

  function setForcedDirection(el, dir) {
    rememberOriginalState(el);
    el.setAttribute(PROCESSED, dir);

    if (el.getAttribute("dir") !== dir) el.setAttribute("dir", dir);
    setStyle(el, "direction", dir);
    setStyle(el, "text-align", dir === "rtl" ? "right" : "left");
    setStyle(el, "unicode-bidi", "isolate");
  }

  function processElement(el) {
    if (!(el instanceof HTMLElement) || isExcluded(el) || isInsideEditable(el)) return;

    const text = bidi.cleanText(rawText(el));
    if (!text) {
      if (el.hasAttribute(PROCESSED)) restoreOriginalState(el);
      return;
    }
    if (text.length > 50000) return;

    if (settings.mode === "rtl" || settings.mode === "ltr") {
      setForcedDirection(el, settings.mode);
    } else {
      setAutoDirection(el, text);
    }
  }

  function processEditable(el) {
    if (!(el instanceof HTMLElement) || isExcluded(el)) return;

    const text = bidi.cleanText(rawText(el));
    rememberOriginalState(el);
    el.setAttribute(PROCESSED, "editable");

    if (settings.mode === "rtl" || settings.mode === "ltr") {
      if (el.getAttribute("dir") !== settings.mode) el.setAttribute("dir", settings.mode);
      setStyle(el, "direction", settings.mode);
      setStyle(el, "text-align", settings.mode === "rtl" ? "right" : "left");
      removeStyle(el, "unicode-bidi");
    } else {
      // dir=auto updates naturally while typing and handles mixed input better
      // than repeatedly forcing RTL/LTR on every keystroke.
      if (el.getAttribute("dir") !== "auto") el.setAttribute("dir", "auto");
      const alignment = bidi.preferredAlignment(text);
      setStyle(
        el,
        "text-align",
        alignment === "rtl" ? "right" : alignment === "ltr" ? "left" : "start"
      );
      removeStyle(el, "direction");
      removeStyle(el, "unicode-bidi");
    }
  }

  function scan(root = document) {
    if (!effectiveEnabled()) return;
    document.documentElement.classList.add(ROOT_CLASS);

    if (root instanceof Element) {
      if (root.matches(TEXT_SELECTOR)) processElement(root);
      if (isEditable(root)) processEditable(root);
    }

    root.querySelectorAll?.(TEXT_SELECTOR).forEach(processElement);
    root.querySelectorAll?.(EDITABLE_SELECTOR).forEach(processEditable);
  }

  function restoreElement(el) {
    restoreOriginalState(el);
  }

  function clearStyles() {
    document.documentElement.classList.remove(ROOT_CLASS);
    document.querySelectorAll(`[${PROCESSED}]`).forEach(restoreElement);
  }

  function apply() {
    clearStyles();
    if (effectiveEnabled()) scan(document);
  }

  let queued = false;
  const pendingRoots = new Set();

  function addPendingRoot(root) {
    if (root === document) {
      pendingRoots.add(document.documentElement);
    } else if (root && root.nodeType === Node.ELEMENT_NODE) {
      pendingRoots.add(root);
    }
  }

  function queueScan(root) {
    if (!effectiveEnabled()) return;
    addPendingRoot(root);
    if (queued || pendingRoots.size === 0) return;

    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const roots = [...pendingRoots];
      pendingRoots.clear();
      if (!effectiveEnabled()) return;
      roots.forEach(scan);
    });
  }

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === "characterData") {
        const parent = mutation.target.parentElement;
        if (!parent) continue;

        const editable = parent.closest(EDITABLE_SELECTOR);
        if (editable) {
          queueScan(editable);
          continue;
        }

        const block = parent.closest(TEXT_SELECTOR);
        if (block) queueScan(block);
      } else {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            queueScan(node);
          } else if (node.nodeType === Node.TEXT_NODE) {
            const block = node.parentElement?.closest(TEXT_SELECTOR);
            if (block) queueScan(block);
          }
        });
      }
    }
  });

  document.addEventListener("input", (event) => {
    const target = event.target;
    if (target instanceof HTMLElement && isEditable(target) && effectiveEnabled()) {
      processEditable(target);
    }
  }, true);

  (async () => {
    try {
      const saved = await api.storage.local.get(sanitizeSettings(DEFAULT_SETTINGS));
      settings = sanitizeSettings(saved);
    } catch (error) {
      console.error("Owli: failed to load settings", error);
    }

    apply();
    observer.observe(document.documentElement, {
      subtree: true,
      childList: true,
      characterData: true
    });
  })();

  api.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;

    let shouldApply = false;
    for (const [key, change] of Object.entries(changes)) {
      if (!RELEVANT_STORAGE_KEYS.has(key)) continue;
      settings = { ...settings, [key]: change.newValue };
      shouldApply = true;
    }

    if (!shouldApply) return;
    settings = sanitizeSettings(settings);
    apply();
  });

  api.runtime.onMessage.addListener((message) => {
    if (message?.type === "smart-bidi-refresh") {
      apply();
      return Promise.resolve({ enabled: effectiveEnabled(), hostname });
    }
    return undefined;
  });
})();
