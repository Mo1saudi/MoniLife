import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Gemini access for OMNI LIFE.
 *
 * The key is never compiled into the app: the user pastes their own Google AI Studio key in
 * Settings and it is stored on the device only. Every caller must degrade gracefully when no
 * key is configured, so the app keeps working offline and without an account.
 */
const KEY_STORAGE = "omni.gemini.api-key";
const MODELS = ["gemini-2.0-flash", "gemini-1.5-flash"] as const;

export async function getGeminiKey(): Promise<string | null> {
  const stored = (await AsyncStorage.getItem(KEY_STORAGE).catch(() => null))?.trim();
  if (stored) return stored;
  const fromEnv = (process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? "").trim();
  return fromEnv || null;
}

export async function setGeminiKey(value: string): Promise<void> {
  const key = value.trim();
  if (key) await AsyncStorage.setItem(KEY_STORAGE, key);
  else await AsyncStorage.removeItem(KEY_STORAGE);
}

export async function hasGeminiKey(): Promise<boolean> {
  return Boolean(await getGeminiKey());
}

type GeminiPart = { text: string } | { inline_data: { mime_type: string; data: string } };

async function callGemini(parts: GeminiPart[], maxOutputTokens: number, temperature: number): Promise<string | null> {
  const key = await getGeminiKey();
  if (!key) return null;
  for (const model of MODELS) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts }],
            generationConfig: { temperature, maxOutputTokens },
          }),
        },
      );
      if (!response.ok) continue;
      const payload = await response.json();
      const text = (payload?.candidates?.[0]?.content?.parts ?? [])
        .map((part: { text?: string }) => part?.text ?? "")
        .join("")
        .trim();
      if (text) return text;
    } catch {
      // Try the next model; a dead network must never break the caller.
    }
  }
  return null;
}

/** Free-form generation. Returns null when there is no key or the call fails. */
export async function geminiText(prompt: string, maxOutputTokens = 220, temperature = 1): Promise<string | null> {
  return callGemini([{ text: prompt }], maxOutputTokens, temperature);
}

/** Audio understanding: turns a recorded clip into text. Returns null on any failure. */
export async function geminiTranscribe(base64: string, mimeType: string, prompt: string): Promise<string | null> {
  return callGemini(
    [
      { inline_data: { mime_type: mimeType || "audio/m4a", data: base64 } },
      { text: prompt },
    ],
    400,
    0.2,
  );
}

/** Lightweight reachability probe used by the settings card. */
export async function testGeminiKey(): Promise<{ ok: boolean; message: string }> {
  const reply = await geminiText("اكتب كلمة: تمام", 12, 0);
  if (!reply) return { ok: false, message: "no-reply" };
  return { ok: true, message: reply };
}
