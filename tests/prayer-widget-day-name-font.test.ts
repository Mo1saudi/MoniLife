import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * «الخميس» used to be drawn in Aref Ruqaa, a calligraphic face that stacks the letters at different
 * heights: at widget size it read as scattered letters rather than a word. The day name now follows
 * the rest of the widget in Cairo, and a config saved with the old face is moved over once.
 *
 * The config module pulls in the native widget bridge and storage, so the rules are checked on the
 * source the app ships rather than by importing it here.
 */
const source = readFileSync(new URL("../lib/prayer-widget.ts", import.meta.url).pathname, "utf8");

/** The `name:` element of each preset (omni and roofa), with its font. */
const dayNameFonts = [...source.matchAll(/^ {2}name: \{ color: (?:D\.\w+|"#[0-9A-F]{6}"), size: \d+, font: "(\w+)", bold: true \},$/gm)].map(
  (match) => match[1],
);

describe("prayer widget day name font", () => {
  it("uses Cairo for the day name in every preset", () => {
    expect(dayNameFonts).toHaveLength(2);
    expect(dayNameFonts).toEqual(["cairo", "cairo"]);
  });

  it("moves a config saved with the calligraphic face to Cairo once", () => {
    expect(source).toContain('if (value.design !== 3 && elements.name) elements.name = { ...elements.name, font: "cairo" };');
  });

  it("keeps a font the user picks after the migration", () => {
    // A design-3 config skips the migration, and design 3 is what normalize writes back.
    expect(source).toContain("const fresh = value.design !== 2 && value.design !== 3;");
    expect(source).toMatch(/^ {4}design: 3,$/m);
    expect(source).toContain("design: 3,");
  });
});
