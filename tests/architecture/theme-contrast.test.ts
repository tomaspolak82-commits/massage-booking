import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

// Contrast of the theme colours computed by the WCAG 2.x formula (relative luminance of sRGB), not guessed
// (plan phase 8, T5). Reads the colours from the @theme block of globals.css, so a changed colour is checked again.

const css = readFileSync(new URL("../../src/app/globals.css", import.meta.url), "utf8");
const theme = /@theme\s*\{([\s\S]*?)\}/.exec(css)?.[1] ?? "";
const colours = new Map([...theme.matchAll(/--color-([a-z-]+):\s*(#[0-9a-f]{6});/gi)].map((m) => [m[1], m[2]]));

function luminance(hex: string): number {
  const channel = (offset: number) => {
    const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const colour = (name: string) => {
  const value = colours.get(name);
  if (!value) throw new Error(`--color-${name} is missing in the @theme block of globals.css`);
  return value;
};

describe("the WCAG contrast formula", () => {
  test("gives the known extremes: black on white 21:1, a colour on itself 1:1", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#d41874", "#d41874")).toBeCloseTo(1, 5);
  });
  test("gives the value of the WebAIM contrast checker for #767676 on white (4.54:1)", () => {
    expect(contrast("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
  });
});

// The four colours measured from the owner's draft (plan phase 7, "Pro fázi 8"): white text passes only on berry,
// dark text on all except rose. These are facts about the draft that decided where text may sit (T4).
describe("colours of the owner's draft", () => {
  test.each([
    ["sun", false],
    ["ember", false],
    ["rose", false],
    ["berry", true],
  ])("white text on %s passes 4.5:1: %s", (name, passes) => {
    expect(contrast("#ffffff", colour(name)) >= 4.5).toBe(passes);
  });
  test.each([
    ["sun", true],
    ["ember", true],
    ["rose", false],
    ["berry", false],
  ])("ink text on %s passes 4.5:1: %s", (name, passes) => {
    expect(contrast(colour("ink"), colour(name)) >= 4.5).toBe(passes);
  });
});

// Every text and background pair the theme uses: normal text needs 4.5:1, field borders, focus outlines and other
// parts of controls 3:1 (WCAG 2.x, 1.4.3 and 1.4.11).
const TEXT_PAIRS: [string, string][] = [
  ["ink", "paper"],
  ["ink", "panel"],
  ["ink-muted", "paper"],
  ["ink-muted", "panel"],
  ["paper", "berry"],
  ["paper", "berry-dark"],
  ["berry", "paper"],
  ["berry-dark", "paper"],
  ["berry-dark", "panel"],
  ["ink", "sun"],
  ["ink", "ember"],
  ["ink", "pending"],
  ["ink", "confirmed"],
  ["ink", "cancelled"],
  ["error", "paper"],
  ["error", "error-bg"],
  ["ink", "error-bg"],
  // The pending bar is tinted with the pending colour: its links and muted text sit on it.
  ["berry-dark", "pending"],
  ["ink-muted", "pending"],
  // The client's page (N-5): white on the dark blue button, the pink tint of the price and the chosen time, grey ground.
  ["paper", "night"],
  ["night", "paper"],
  ["berry-dark", "blush"],
  ["ink", "blush"],
  ["ink", "mist"],
  ["ink-muted", "mist"],
];
const CONTROL_PAIRS: [string, string][] = [
  ["line", "paper"],
  ["line", "panel"],
  ["focus", "paper"],
  ["focus", "panel"],
  ["berry", "paper"],
  ["berry", "panel"],
  ["line", "pending"],
  ["focus", "pending"],
  ["night", "paper"],
  ["berry", "blush"],
  ["focus", "mist"],
];

describe("N-2 theme colours pass WCAG AA", () => {
  test.each(TEXT_PAIRS)("N-2/AK2 text %s on %s has at least 4.5:1", (text, background) => {
    expect(contrast(colour(text), colour(background))).toBeGreaterThanOrEqual(4.5);
  });
  test.each(CONTROL_PAIRS)("N-2/AK2 control part %s next to %s has at least 3:1", (part, background) => {
    expect(contrast(colour(part), colour(background))).toBeGreaterThanOrEqual(3);
  });
});

// N-3/AK1: the default palette of Tailwind is switched off and no code uses one of its colours; with the palette off
// such a class would silently give no colour at all.
const DEFAULT_COLOURS = "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black";
const COLOUR_CLASS = new RegExp(String.raw`\b(?:bg|text|border(?:-[trblxy])?|outline|ring|accent|decoration|fill|stroke|from|via|to|divide|caret)-(${DEFAULT_COLOURS})(-\d{2,3})?\b`, "g");

// An arbitrary value (bg-[#123456], min-w-[44rem], p-[13px]) bypasses the theme for colours, sizes and spaces alike
// (N-3/AK1, found by the Codex review 2026-11-11). Within a class string: a letter or digit, a dash and "[".
const ARBITRARY_CLASS = /className=[^>]*?\b[a-z0-9:-]+-\[[^\]]+\]/g;

describe("N-3 own theme only", () => {
  test("N-3/AK1 no file in src uses an arbitrary value outside the theme in a class", () => {
    const files = readdirSync(new URL("../../src", import.meta.url), { recursive: true, encoding: "utf8" }).filter((file) => /\.tsx$/.test(file));
    const found = files.flatMap((file) => {
      const text = readFileSync(new URL(`../../src/${file.replaceAll("\\", "/")}`, import.meta.url), "utf8");
      return [...text.matchAll(ARBITRARY_CLASS)].map((m) => `${file}: ${m[0]}`);
    });
    expect(files.length).toBeGreaterThan(20);
    expect(found).toEqual([]);
  });
  test("N-3/AK1 the default colour palette of Tailwind is switched off in the theme", () => {
    expect(theme).toMatch(/--color-\*:\s*initial;/);
  });
  test("N-3/AK1 no file in src uses a colour class that is not in the theme", () => {
    const files = readdirSync(new URL("../../src", import.meta.url), { recursive: true, encoding: "utf8" }).filter((file) => /\.tsx?$/.test(file));
    const found = files.flatMap((file) => {
      const text = readFileSync(new URL(`../../src/${file.replaceAll("\\", "/")}`, import.meta.url), "utf8");
      return [...text.matchAll(COLOUR_CLASS)].filter((m) => m[2] || !colours.has(m[1])).map((m) => `${file}: ${m[0]}`);
    });
    expect(files.length).toBeGreaterThan(50);
    expect(found).toEqual([]);
  });
});

// N-5/AK1: the white text of the band lies on the photo under a dark blue shade. The worst case is a white pixel of
// the photo: the shade mixed with white (in sRGB, as color-mix(in srgb, …) does) must still give 4.5:1.
describe("N-5 the band with the photo", () => {
  test("N-5/AK1 white text on the shaded photo has at least 4.5:1 even over a white pixel", () => {
    const shade = Number(/--hero-shade:\s*(\d+)%;/.exec(css)?.[1]) / 100;
    expect(shade).toBeGreaterThan(0);
    expect(css).toMatch(/background: color-mix\(in srgb, var\(--color-night\) var\(--hero-shade\), transparent\);/);
    const night = colour("night");
    const mixed = `#${[1, 3, 5]
      .map((offset) => Math.round(parseInt(night.slice(offset, offset + 2), 16) * shade + 255 * (1 - shade)))
      .map((value) => value.toString(16).padStart(2, "0"))
      .join("")}`;
    expect(contrast(colour("paper"), mixed)).toBeGreaterThanOrEqual(4.5);
  });
});
