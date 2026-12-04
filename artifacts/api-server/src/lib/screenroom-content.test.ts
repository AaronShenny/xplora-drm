import test from "node:test";
import assert from "node:assert/strict";
import { normalizeRulebookUrl } from "./screenroom-content";

test("accepts Google Drive and Docs HTTPS sharing URLs, with optional whitespace", () => {
  for (const url of [
    "https://drive.google.com/file/d/test-rulebook/view?usp=sharing",
    "https://docs.google.com/document/d/test-rulebook/edit",
  ]) assert.equal(normalizeRulebookUrl(`  ${url}  `), url);
});

test("empty input explicitly clears a previously saved rulebook link", () => {
  assert.equal(normalizeRulebookUrl(""), "");
  assert.equal(normalizeRulebookUrl("  "), "");
});

test("rejects unsafe schemes, spoofed hosts and credential-bearing links", () => {
  for (const url of [
    "javascript:alert(1)", "http://drive.google.com/file/d/test/view",
    "https://drive.google.com.evil.invalid/file/d/test/view",
    "https://evil.invalid/?url=https://drive.google.com",
    "https://name:password@drive.google.com/file/d/test/view",
    "not a URL",
  ]) assert.throws(() => normalizeRulebookUrl(url), /HTTPS Google Drive/);
});
