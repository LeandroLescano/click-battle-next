import assert from "node:assert/strict";
import test from "node:test";

import {readDisplay, saveDisplay} from "../../lib/game/classicDisplay.ts";

test("the tab restores only its matching round and never stores the rest of a profile", () => {
  const initial = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  let data = "";
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: () => data,
      setItem: (_key: string, value: string) => {
        data = value;
      }
    }
  });
  try {
    const player = {
      username: "Tester",
      clicks: 5,
      email: "private@example.org",
      points: 123
    };
    saveDisplay("room:time:player", {localPosition: 1, results: [player]});
    assert.deepEqual(readDisplay("room:time:player"), {
      localPosition: 1,
      results: [{username: "Tester", clicks: 5}]
    });
    assert.doesNotMatch(data, /private|points|email/);
    for (const key of [
      "another:time:player",
      "room:next:player",
      "room:time:other"
    ])
      assert.equal(readDisplay(key), undefined);
    for (const broken of [
      "{",
      "null",
      JSON.stringify({
        round: "room:time:player",
        localPosition: 0,
        results: [player]
      }),
      JSON.stringify({
        round: "room:time:player",
        localPosition: 1,
        results: [{}]
      })
    ]) {
      data = broken;
      assert.equal(readDisplay("room:time:player"), undefined);
    }
  } finally {
    if (initial) Object.defineProperty(globalThis, "sessionStorage", initial);
    else Reflect.deleteProperty(globalThis, "sessionStorage");
  }
});
