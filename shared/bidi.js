(function initBidi(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.OwliBidi = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, () => {
  "use strict";

  const RTL_RE = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/u;
  const LATIN_RE = /[A-Za-z\u00C0-\u024F]/u;
  const STRONG_RE = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFFA-Za-z\u00C0-\u024F]/gu;
  const BIDI_CONTROL_RE = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu;

  function cleanText(value) {
    return String(value || "").replace(BIDI_CONTROL_RE, "").trim();
  }

  function firstStrongDirection(text) {
    for (const ch of text) {
      if (RTL_RE.test(ch)) return "rtl";
      if (LATIN_RE.test(ch)) return "ltr";
    }
    return null;
  }

  function directionStats(text) {
    let rtl = 0;
    let ltr = 0;
    const chars = text.match(STRONG_RE) || [];
    for (const ch of chars) {
      if (RTL_RE.test(ch)) rtl++;
      else if (LATIN_RE.test(ch)) ltr++;
    }
    return { rtl, ltr };
  }

  function preferredAlignment(text) {
    const first = firstStrongDirection(text);
    const { rtl, ltr } = directionStats(text);

    if (!rtl && !ltr) return null;

    // The first strong character is the safest paragraph-level signal.
    // A dominance fallback helps with text beginning with numbers or punctuation.
    if (first) return first;
    return rtl >= ltr ? "rtl" : "ltr";
  }

  return {
    RTL_RE,
    LATIN_RE,
    cleanText,
    firstStrongDirection,
    directionStats,
    preferredAlignment
  };
});
