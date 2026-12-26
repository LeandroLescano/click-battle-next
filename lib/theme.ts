export const DEFAULT_COLOR = "#5463e6";

export function normalizeColor(color: string | null) {
  return color && /^#[0-9a-f]{6}$/i.test(color) ? color : DEFAULT_COLOR;
}

// Keep the brightness of each token close to the default theme, even when
// the chosen color is pure white or black. Mix with white/black in linear RGB.
// https://www.w3.org/WAI/WCAG22/Understanding/relative-luminance.html
const tones = {
  50: 0.947,
  100: 0.68,
  200: 0.404,
  250: 0.282,
  300: 0.164,
  400: 0.107,
  500: 0.048,
  600: 0.024,
  700: 0.016
};

const linear = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

function hex(value: number) {
  const channel =
    value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;
  return Math.round(channel * 255)
    .toString(16)
    .padStart(2, "0");
}

export function customPalette(base: string) {
  const color = normalizeColor(base);
  const rgb = [1, 3, 5].map((i) =>
    linear(parseInt(color.slice(i, i + 2), 16) / 255)
  );
  const luminance = rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
  return Object.entries(tones).map(([index, target]) => {
    const mix = (value: number) =>
      target > luminance
        ? value + ((1 - value) * (target - luminance)) / (1 - luminance)
        : (value * target) / luminance;
    return [
      "--color-primary-" + index,
      "#" + rgb.map(mix).map(hex).join("")
    ] as const;
  });
}
