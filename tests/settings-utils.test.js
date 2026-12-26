const test = require("node:test");
const assert = require("node:assert/strict");
const settingsUtils = require("../shared/settings-utils.js");

test("normalizeHostname normalizes pasted URLs and bare domains", () => {
  assert.equal(
    settingsUtils.normalizeHostname("https://GitHub.com/Qarebaq/Owli?x=1#top"),
    "github.com"
  );
  assert.equal(settingsUtils.normalizeHostname("www.Example.com:8080/path"), "www.example.com");
  assert.equal(settingsUtils.normalizeHostname("example.com."), "example.com");
  assert.equal(settingsUtils.normalizeHostname("localhost:3000"), "localhost");
  assert.equal(settingsUtils.normalizeHostname("127.0.0.1"), "127.0.0.1");
});

test("normalizeHostname rejects invalid or unsafe values", () => {
  assert.equal(settingsUtils.normalizeHostname(""), null);
  assert.equal(settingsUtils.normalizeHostname("not a host"), null);
  assert.equal(settingsUtils.normalizeHostname("foo"), null);
  assert.equal(settingsUtils.normalizeHostname("user@example.com"), null);
  assert.equal(settingsUtils.normalizeHostname("ftp://example.com"), null);
  assert.equal(settingsUtils.normalizeHostname("javascript:alert(1)"), null);
  assert.equal(settingsUtils.normalizeHostname("-bad.example.com"), null);
  assert.equal(settingsUtils.normalizeHostname("bad-.example.com"), null);
  assert.equal(settingsUtils.normalizeHostname("a..example.com"), null);
  assert.equal(settingsUtils.isValidHostname("999.1.1.1"), false);
});

test("sanitizeSettings cleans stored values and falls back to defaults", () => {
  const cleaned = settingsUtils.sanitizeSettings({
    enabled: false,
    mode: "invalid",
    exceptions: ["https://Example.com/path", "example.com", "bad value", "localhost"],
    siteOverrides: {
      "https://Example.com/": false,
      "docs.example.com": true,
      "not valid": true,
      "ignored.example.com": "yes"
    }
  });

  assert.deepEqual(cleaned, {
    enabled: false,
    mode: "auto",
    exceptions: ["example.com", "localhost"],
    siteOverrides: {
      "example.com": false,
      "docs.example.com": true
    }
  });

  assert.deepEqual(settingsUtils.sanitizeSettings(null), {
    enabled: true,
    mode: "auto",
    exceptions: [],
    siteOverrides: {}
  });
});

test("normalizeMode validates supported modes", () => {
  assert.equal(settingsUtils.normalizeMode("rtl"), "rtl");
  assert.equal(settingsUtils.normalizeMode("ltr"), "ltr");
  assert.equal(settingsUtils.normalizeMode("auto"), "auto");
  assert.equal(settingsUtils.normalizeMode("bad"), "auto");
  assert.equal(settingsUtils.normalizeMode("bad", "rtl"), "rtl");
});
