// Regression tests for Gemini 3.8 Flash. No API calls or credentials.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const src = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8").replace(/\r\n/g, "\n");
let scripts = 0;
for (const match of src.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
  if (match[1].trim()) { new vm.Script(match[1]); scripts++; }
}
assert.ok(scripts > 0);
const supportMatch = src.match(/const GEMINI_THINKING_LEVELS = Object\.freeze\(\{([\s\S]*?)\}\);/);
assert.ok(supportMatch, "thinking support model table");
const levelTable = new Function("return {" + supportMatch[1] + "}")();
const geminiThinkingLevelsFor = model => levelTable[model] || null;
function extract(from, to, offset=0) {
  const a = src.indexOf(from, offset), b = src.indexOf(to, a+from.length);
  assert.ok(a>=0&&b>a, "not found: "+from);
  return src.slice(a,b);
}
const messages = new Function(
 "apiMessages","selectedApiProvider","modelNameToUse","contextEnableDummyUser",
 "contextDummyUser","contextEnableDummyModel","contextDummyModel",
 "contextTemperature","contextMaxTokens","contextTopP",
 "contextPresencePenalty","contextFrequencyPenalty","contextGeminiTopK",
 "contextGeminiThinkingBudget","contextGeminiThinkingLevel38","contextGeminiThinkingLevelArgon",
 "contextGeminiThinkingLevelsByModel","contextGeminiIncludeThoughts","geminiThinkingLevelsFor",
 extract("const dummyUserTextToUse =", "let systemInstructionForProvider =") +
 "\nreturn {apiMessages,commonGenerationConfig};"
);
function m(model,level,thoughts=false,savedLevels={[model]:level}){
 return messages([{role:"user",parts:[{text:"Test"}]}],"gemini",model,
 true,"dummy user",true,"dummy model",0.7,1024,0.9,0,0,40,777,
 model==="gemini-3.8-flash"?level:"",
 model==="gemini-4-argon"?level:"",savedLevels,thoughts,geminiThinkingLevelsFor);
}
const req = new Function(
 "model","generationConfig","messagesForApi","systemInstruction",
 "state","serviceTier","geminiThinkingLevelsFor",extract("const finalGenerationConfig = { ...generationConfig };",
 "const tools = [];",src.indexOf("async callGeminiApi("))+
 "\nreturn requestBody;"
);
const state={settings:{geminiThinkingBudget:777,geminiIncludeThoughts:true}};
function request(model,x,serviceTier) {
 return req(model,x.commonGenerationConfig,x.apiMessages,{parts:[{text:"System"}]},state,serviceTier,geminiThinkingLevelsFor);
}
for(const level of ["low","medium","high"]){
 const input=m("gemini-3.8-flash",level,true);
 assert.deepEqual(input.apiMessages.map(x=>x.role),["user","user"]);
 const body=request("gemini-3.8-flash",input);
 assert.deepEqual(body.generationConfig.thinkingConfig,
  {thinkingLevel:level.toUpperCase(),includeThoughts:true});
 for(const key of ["temperature","topP","topK","presencePenalty",
  "frequencyPenalty","candidateCount"]) {
  assert.ok(!(key in body.generationConfig),key);
 }
 assert.equal(body.safetySettings.length,4);
}
const standard=request("gemini-3.8-flash",m("gemini-3.8-flash",""));
assert.ok(!standard.generationConfig?.thinkingConfig?.thinkingBudget);
assert.ok(!standard.generationConfig?.thinkingConfig?.thinkingLevel);
for(const level of ["low","medium","high"]){
 const input=m("gemini-4-argon",level,true);
 assert.deepEqual(input.apiMessages.map(x=>x.role),["user","user"]);
 const body=request("gemini-4-argon",input,"flex");
 assert.equal(body.service_tier,"flex");
 assert.deepEqual(body.generationConfig.thinkingConfig,
  {thinkingLevel:level.toUpperCase(),includeThoughts:true});
 for(const key of ["temperature","topP","topK","presencePenalty",
  "frequencyPenalty","candidateCount"]) {
  assert.ok(!(key in body.generationConfig),key);
 }
 assert.equal(body.safetySettings.length,4);
}
const argonDefault=request("gemini-4-argon",m("gemini-4-argon",""));
assert.ok(!argonDefault.generationConfig?.thinkingConfig?.thinkingBudget);
assert.ok(!argonDefault.generationConfig?.thinkingConfig?.thinkingLevel);
assert.ok(!("service_tier" in argonDefault));
const legacy=m("gemini-2.5-pro","low");
assert.deepEqual(legacy.apiMessages.map(x=>x.role),["user","user","model"]);
assert.equal(request("gemini-2.5-pro",legacy).generationConfig.thinkingConfig.thinkingBudget,777);
for (const model of ["gemini-4-carbon","gemini-4-neon","gemini-4-hydrogen"]) {
 for (const level of ["low","medium","high"]) {
  const input=m(model,level,true);
  assert.deepEqual(input.apiMessages.map(x=>x.role),["user","user"]);
  const body=request(model,input);
  assert.equal(body.generationConfig.thinkingConfig.thinkingLevel,level.toUpperCase());
  assert.ok(!("thinkingBudget" in body.generationConfig.thinkingConfig));
  for (const field of ["temperature","topP","topK","presencePenalty","frequencyPenalty"])
   assert.ok(!(field in body.generationConfig),model+" "+field);
 }
 const body=request(model,m(model,""));
 assert.ok(!body.generationConfig?.thinkingConfig?.thinkingLevel);
 assert.ok(!body.generationConfig?.thinkingConfig?.thinkingBudget);
}
for (const model of ["gemini-3.6-flash","gemini-3.5-flash-lite"]) {
 const body=request(model,m(model,"minimal",true));
 assert.equal(body.generationConfig.thinkingConfig.thinkingLevel,"MINIMAL");
 assert.ok(!("thinkingBudget" in body.generationConfig.thinkingConfig));
}
for (const model of ["gemini-3.1-flash-lite","gemini-3-flash-preview"]) {
 assert.ok(geminiThinkingLevelsFor(model).includes("minimal"));
 const body=request(model,m(model,"minimal"));
 assert.equal(body.generationConfig.thinkingConfig.thinkingLevel,"MINIMAL");
 assert.ok(!("thinkingBudget" in body.generationConfig.thinkingConfig));
}
const separateLevels={"gemini-4-carbon":"high","gemini-4-neon":"low"};
for (const [model,level] of Object.entries(separateLevels)) {
 const body=request(model,m(model,"",false,separateLevels));
 assert.equal(body.generationConfig.thinkingConfig.thinkingLevel,level.toUpperCase());
}
const invalid=request("gemini-4-hydrogen",m("gemini-4-hydrogen","xhigh"));
assert.ok(!invalid.generationConfig?.thinkingConfig?.thinkingLevel);
assert.ok(!invalid.generationConfig?.thinkingConfig?.thinkingBudget);
assert.equal((src.match(/id="gemini-thinking-level-38"/g)||[]).length,1);
assert.equal((src.match(/id="gemini-thinking-level-argon"/g)||[]).length,1);
assert.ok(!/id="gemini-thinking-level-argon"[\s\S]{0,250}value="(?:none|minimal)"/i.test(src));
assert.match(src,/contextConcatDummyModel && dummyModelTextToUse && !usesGeminiThinkingLevel/);
console.log("PASS Gemini 3.8 / Argon thinking levels, Flex, 2.5 legacy and inline JavaScript");
