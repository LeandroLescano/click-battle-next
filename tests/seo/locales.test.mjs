import assert from "node:assert/strict";
import test from "node:test";

import checker from "../../check-translations.js";

const {collectKeys, validate} = checker;

test("the translation check recognizes options, rich text, fallback labels and conditional keys", () => {
  const source = `
  // t("not a translation")
  t("Time left", {seconds:3});
  const next=t(ready ? "Start" : "Wait");
  const label=t(loadingText || "Loading...");
  const rich=<Trans i18nKey="roomTitle" />;
  const button=<Button loadingText={"Saving..."} />;
  t(dynamicKey);
 `;
  const {used} = collectKeys("test.tsx", source);
  assert.deepEqual(
    [...used],
    ["Time left", "Start", "Wait", "Loading...", "roomTitle", "Saving..."]
  );
});

test("metadata and mode labels are checked even when read from a table", () => {
  const seo = collectKeys(
    "lib/seo/routes.ts",
    'const route={title:"CPS",fullTitle:"Full",description:"Clicks",path:"/ignore"};'
  );
  assert.deepEqual([...seo.used], ["CPS", "Full", "Clicks"]);
  const modes = collectKeys(
    "lib/game/gameModes.ts",
    'const labels=[{titleKey:"Speed",descriptionKey:"Description"}];const getGameModeLabelKey=()=>{return "Speed label"};function debug(){return "ignore"}'
  );
  assert.deepEqual([...modes.used], ["Speed", "Description", "Speed label"]);
});

test("missing keys, empty copy and swapped interpolation names are distinct from valid reordering", () => {
  const messages = {
    en: {greeting: "Hello {{name}}, {{count}}!"},
    es: {greeting: "{{count}} para {{name}}", Start: "Empezar"},
    pr: {greeting: "Olá {{name}}, {{count}}", Start: "Começar"}
  };
  assert.deepEqual(validate(["greeting", "Start"], messages), []);
  messages.pr.greeting = "Olá {{player}}, {{count}}";
  messages.es.Start = " ";
  const errors = validate(["greeting", "Start", "End"], messages);
  assert.equal(errors.length, 4);
  assert.ok(errors.includes('pr variables differ for "greeting"'));
  assert.ok(errors.includes('es missing "Start"'));
});
