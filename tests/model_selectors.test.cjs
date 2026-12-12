// Regular titan823 version: regression tests for the displayed model catalog.
// Tests never access API keys, browser storage or the network.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");

function modelSelect(id) {
  const match = html.match(new RegExp(
    '<select\\b[^>]*\\bid="' + id + '"[^>]*>([\\s\\S]*?)<\\/select>', "i"
  ));
  assert.ok(match, "missing model selector " + id);
  return match[1];
}
function options(markup) {
  return [...markup.matchAll(/<option\s+value="([^"]+)"/gi)].map((m) => m[1]);
}

const models = {
  "gemini-model-name": [
    "gemini-4-carbon", "gemini-4-neon", "gemini-4-hydrogen",
    "gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite", "gemini-4-argon", "gemini-2.5-pro",
  ],
  "deepseek-model-name": ["deepseek-flash", "deepseek-v4-pro", "deepseek-chat"],
  "claude-model-name": [
    "claude-fable-5-2", "claude-fable-5-1",
    "claude-opus-5-5", "claude-sonnet-5-5",
    "claude-haiku-5-5", "claude-opus-5",
  ],
  "openai-model-name": [
    "gpt-6.3-astra", "gpt-6.2-sol", "gpt-6.1-terra",
    "gpt-6-astra", "gpt-6.1-sol", "gpt-6-sol", "gpt-6-luna",
    "gpt-5.6-sol", "gpt-4o",
  ],
  "xai-model-name": ["grok-4.7", "grok-4.5", "grok-3"],
};

test("latest and previously selectable API model IDs coexist without duplicates", () => {
  for (const [id, expected] of Object.entries(models)) {
    const values = options(modelSelect(id));
    assert.equal(new Set(values).size, values.length, `duplicate IDs in ${id}`);
    for (const entry of expected) {
      assert.ok(values.includes(entry), `missing ${entry} in ${id}`);
    }
  }
});

test("model selection labels have no parenthesized annotations", () => {
  for (const id of [...Object.keys(models), "llmaggregator-model-name"]) {
    const labels = [...modelSelect(id).matchAll(/<(?:option|optgroup)\b[^>]*>([^<]*)/gi)]
      .map((m) => m[1].trim());
    for (const label of labels) {
      assert.ok(!/[()（）]/.test(label), `parenthesis in ${id}: ${label}`);
    }
  }
});

test("optgroup markup is well formed", () => {
  for (const id of [...Object.keys(models), "llmaggregator-model-name"]) {
    let inGroup = false;
    for (const [tag] of modelSelect(id).matchAll(/<\/?optgroup\b[^>]*>/gi)) {
      if (/^<\//.test(tag)) {
        assert.ok(inGroup, `unexpected closing optgroup in ${id}`);
        inGroup = false;
      } else {
        assert.ok(!inGroup, `nested optgroup in ${id}`);
        inGroup = true;
      }
    }
    assert.ok(!inGroup, `unclosed optgroup in ${id}`);
  }
});

test("persisted defaults are untouched and live-only Gemini models are excluded", () => {
  assert.match(html, /const DEFAULT_MODEL = 'gemini-3\.5-flash-lite'/);
  assert.match(html, /const DEFAULT_CLAUDE_MODEL = 'claude-haiku-4-5-20251001'/);
  assert.match(html, /const DEFAULT_OPENAI_MODEL = 'gpt-3\.5-turbo'/);
  assert.ok(!options(modelSelect("gemini-model-name")).some((id) => id.includes("-live")));
});

test("all inline JavaScript remains parsable", () => {
  let count = 0;
  for (const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    if (m[1].trim()) { new vm.Script(m[1]); count++; }
  }
  assert.ok(count > 0);
});
