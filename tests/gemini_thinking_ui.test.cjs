// Exercise the real production model-switching UI code with a minimal DOM stub.
// No browser storage, API keys, network or external packages required.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const tableMatch = html.match(/const GEMINI_THINKING_LEVELS = Object\.freeze\(\{([\s\S]*?)\}\);/);
assert.ok(tableMatch);
const levelsByModel = new Function("return {" + tableMatch[1] + "}")();
const geminiThinkingLevelsFor = (model) => levelsByModel[model] || null;
const betaStart = "updateGeminiArgonFlexAvailability() {";
const stableStart = "function syncGeminiThinkingLevelControls() {";
let body;
if (html.includes(betaStart)) {
  const start = html.indexOf(betaStart) + betaStart.length;
  const end = html.indexOf("updateUserModelOptions() {", start);
  assert.ok(end > start);
  body = html.slice(start, end).replace(/\n\s*},\s*$/, "");
} else {
  const start = html.indexOf(stableStart);
  assert.ok(start >= 0);
  const end = html.indexOf("const DEFAULT_DEEPSEEK_MODEL", start);
  assert.ok(end > start);
  body = html.slice(start + stableStart.length, end).replace(/\n\s*}\s*$/, "");
}
const el = () => ({ hidden: false, style: {} });
const select = {
  options: [],
  value: "",
  replaceChildren(...options) { this.options = [...options]; },
  add(option) { this.options.push(option); },
};
const elements = {
  geminiModelNameSelect: { value: "gemini-4-carbon" },
  geminiArgonFlexRow: el(),
  geminiThinkingLevel38Row: el(),
  geminiThinkingLevelArgonRow: el(),
  geminiThinkingLevelCurrentRow: el(),
  geminiThinkingLevelCurrentSelect: select,
  geminiThinkingBudgetLegacy: el(),
  geminiThinkingBudgetLegacyNote: el(),
};
const state = { settings: { geminiThinkingLevelsByModel: {
  "gemini-4-carbon": "high", "gemini-4-neon": "low",
  "gemini-3.6-flash": "minimal",
} } };
const Option = function(text, value) { this.text = text; this.value = value; };
const sync = new Function("elements", "state", "geminiThinkingLevelsFor", "Option", body);

test("model switch restores a model-specific level and never exposes Budget for Gemini 3/4", () => {
  for (const [model, expectedValue, minimal] of [
    ["gemini-4-carbon", "high", false],
    ["gemini-4-neon", "low", false],
    ["gemini-4-hydrogen", "", false],
    ["gemini-3.6-flash", "minimal", true],
    ["gemini-3.1-flash-lite", "", true],
  ]) {
    elements.geminiModelNameSelect.value = model;
    sync(elements, state, geminiThinkingLevelsFor, Option);
    assert.equal(elements.geminiThinkingLevelCurrentRow.hidden, false, model);
    assert.equal(elements.geminiThinkingBudgetLegacy.hidden, true, model);
    assert.equal(select.value, expectedValue, model);
    assert.deepEqual(select.options.map(x => x.value),
      minimal ? ["", "minimal", "low", "medium", "high"] : ["", "low", "medium", "high"], model);
  }
});

test("legacy 3.8/Argon controls and numeric 2.5 Budget remain available", () => {
  for (const [model, row] of [
    ["gemini-3.8-flash", "geminiThinkingLevel38Row"],
    ["gemini-4-argon", "geminiThinkingLevelArgonRow"],
  ]) {
    elements.geminiModelNameSelect.value = model;
    sync(elements, state, geminiThinkingLevelsFor, Option);
    assert.equal(elements[row].hidden, false, model);
    assert.equal(elements.geminiThinkingLevelCurrentRow.hidden, true, model);
    assert.equal(elements.geminiThinkingBudgetLegacy.hidden, true, model);
  }
  elements.geminiModelNameSelect.value = "gemini-2.5-pro";
  sync(elements, state, geminiThinkingLevelsFor, Option);
  assert.equal(elements.geminiThinkingBudgetLegacy.hidden, false);
  assert.equal(elements.geminiThinkingLevelCurrentRow.hidden, true);
});
