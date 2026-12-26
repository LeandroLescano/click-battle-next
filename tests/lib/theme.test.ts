import assert from "node:assert/strict";
import test from "node:test";

import {customPalette, DEFAULT_COLOR, normalizeColor} from "../../lib/theme.ts";

function brightness(hex: string) {
  assert.match(hex, /^#[0-9a-f]{6}$/);
  const channels = hex
    .slice(1)
    .match(/../g)!
    .map((channel) => {
      const value = parseInt(channel, 16) / 255;
      return value <= 0.04045
        ? value / 12.92
        : Math.pow((value + 0.055) / 1.055, 2.4);
    });
  return channels.reduce(
    (sum, channel, i) => sum + channel * [0.2126, 0.7152, 0.0722][i],
    0
  );
}

test("invalid or partial preferences fall back to a usable palette", () => {
  for (const value of [
    null,
    "",
    "null",
    "transparent",
    "#fff",
    "#12xx12",
    "var(--invalid)"
  ]) {
    assert.equal(normalizeColor(value), DEFAULT_COLOR);
  }
  assert.equal(normalizeColor("#DeFaCe"), "#DeFaCe");
});

test("custom themes keep readable text pairs for bright, saturated and dark colors", () => {
  const levels = ["00", "10", "40", "80", "c0", "ff"];
  for (const r of levels)
    for (const g of levels)
      for (const b of levels) {
        const color = "#" + r + g + b;
        const colors = Object.fromEntries(customPalette(color));
        const l = (n: number) =>
          brightness(colors["--color-primary-" + n]) + 0.05;
        assert.equal(Object.keys(colors).length, 9);
        assert.ok(1.05 / l(300) >= 4.5, color);
        assert.ok(l(50) / l(300) >= 4.5, color);
        assert.ok(l(100) / l(400) >= 4.5, color);
        assert.ok(l(200) / l(500) >= 4.5, color);
        assert.ok(l(200) / l(600) >= 4.5, color);
        assert.ok(l(50) / l(700) >= 7, color);
      }
});
