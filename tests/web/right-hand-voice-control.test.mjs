import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { matchRightHandVoiceCommand, rightHandVoiceCommandExamples } from "../../lib/rightHandVoiceCommands.ts";

assert.equal(matchRightHandVoiceCommand("mark miss", "en"), "mark");
assert.equal(matchRightHandVoiceCommand("repeat loop", "en"), "repeat");
assert.equal(matchRightHandVoiceCommand("faster", "en"), "faster");
assert.equal(matchRightHandVoiceCommand("pause", "en"), "pause");
assert.equal(matchRightHandVoiceCommand("más rápido", "es"), "faster", "accent-insensitive Spanish command matching");
assert.equal(matchRightHandVoiceCommand("répéter", "fr"), "repeat");
assert.equal(matchRightHandVoiceCommand("schneller", "de"), "faster");
assert.equal(matchRightHandVoiceCommand("ループを繰り返す", "ja"), "repeat");
assert.equal(matchRightHandVoiceCommand("标记错误", "zh-CN"), "mark");
assert.equal(matchRightHandVoiceCommand("stop", "es"), null, "untranslated English commands are not silently accepted in another locale");
for (const locale of ["en", "es", "fr", "de", "it", "pt", "nl", "pl", "ru", "uk", "tr", "ar", "he", "hi", "bn", "ur", "id", "vi", "th", "ja", "ko", "zh-CN", "zh-TW"]) {
  const examples = rightHandVoiceCommandExamples(locale);
  assert.equal(examples.length, 6, `${locale} should expose start, pause, tempo, repeat, and mark examples`);
  assert.ok(examples.every((phrase) => phrase.length > 0), `${locale} commands should be populated`);
}
const hook = readFileSync(new URL("../../lib/useRightHandVoiceControl.ts", import.meta.url), "utf8");
assert.match(hook, /await import\("\.\/rightHandVoiceCommands"\)/, "locale dictionaries load only after the user enables voice control");
console.log("Localized right-hand voice command checks passed.");
