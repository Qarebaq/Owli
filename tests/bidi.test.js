const test = require("node:test");
const assert = require("node:assert/strict");
const bidi = require("../shared/bidi.js");

test("cleanText removes bidi control characters and trims", () => {
  assert.equal(bidi.cleanText("\u200F  سلام\u200E دنیا \u202E"), "سلام دنیا");
  assert.equal(bidi.cleanText("\u061Cabc\u2069"), "abc");
  assert.equal(bidi.cleanText(null), "");
});

test("firstStrongDirection detects Persian, Arabic, Hebrew and Latin", () => {
  assert.equal(bidi.firstStrongDirection("سلام hello"), "rtl");
  assert.equal(bidi.firstStrongDirection("hello سلام"), "ltr");
  assert.equal(bidi.firstStrongDirection("مرحبا بالعالم"), "rtl");
  assert.equal(bidi.firstStrongDirection("שלום עולם"), "rtl");
  assert.equal(bidi.firstStrongDirection("12345 !!!"), null);
});

test("preferredAlignment follows the first strong character", () => {
  assert.equal(bidi.preferredAlignment("سلام hello"), "rtl");
  assert.equal(bidi.preferredAlignment("hello سلام"), "ltr");
  assert.equal(bidi.preferredAlignment("123 سلام"), "rtl");
  assert.equal(bidi.preferredAlignment("123 hello"), "ltr");
  assert.equal(bidi.preferredAlignment("12345 !!!"), null);
});

test("directionStats counts strong characters", () => {
  const stats = bidi.directionStats("سلام hello 123");
  assert.equal(stats.rtl, 4);
  assert.equal(stats.ltr, 5);
});
