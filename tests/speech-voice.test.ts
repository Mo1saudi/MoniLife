import { describe, expect, it } from "vitest";

import { pickArabicVoice, speechOptions } from "../lib/speech-voice";

const voice = (identifier: string, language: string, name = "") => ({ identifier, language, name });

describe("picking the Arabic voice", () => {
  it("prefers Egyptian Arabic over other Arabic voices", () => {
    const picked = pickArabicVoice([voice("a", "ar-SA", "ar-sa-x-sau-local"), voice("b", "ar-EG", "ar-eg-x-egr-local"), voice("c", "en-US")]);
    expect(picked?.identifier).toBe("b");
  });

  it("prefers an offline voice over a network one at the same language", () => {
    const picked = pickArabicVoice([voice("net", "ar-EG", "ar-eg-x-egr-network"), voice("local", "ar-EG", "ar-eg-x-egr-local")]);
    expect(picked?.identifier).toBe("local");
  });

  it("falls back to any Arabic voice when no Egyptian one exists", () => {
    const picked = pickArabicVoice([voice("en", "en-US"), voice("sa", "ar-SA")]);
    expect(picked?.identifier).toBe("sa");
  });

  it("returns nothing when the phone has no Arabic voice", () => {
    expect(pickArabicVoice([voice("en", "en-US")])).toBeUndefined();
  });

  it("hands back a calm, natural delivery for the chosen voice", () => {
    const options = speechOptions(voice("b", "ar-EG"));
    expect(options.language).toBe("ar-EG");
    expect(options.voice).toBe("b");
    expect(options.rate).toBeLessThan(1);
    expect(options.pitch).toBe(1);
  });
});
