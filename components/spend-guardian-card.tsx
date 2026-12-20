import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { getGeminiKey, setGeminiKey, testGeminiKey } from "@/lib/gemini";
import { arabicDigits } from "@/lib/prayer-times";
import { DEFAULT_SPEND_GUARDIAN, loadSpendGuardian, saveSpendGuardian, type SpendGuardianSettings } from "@/lib/spend-guardian";
import { D } from "@/lib/design-tokens";

const palette = { canvas: D.bg, card: D.panelAlt, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, border: D.border, amber: D.gold, coral: D.danger };

/**
 * "حارس الصرف": lets the user hold their own Gemini key on the device and set the thresholds that
 * trigger the Egyptian-Arabic overspending nudge. No key is ever shipped inside the app.
 */
export function SpendGuardianCard({ t }: { t: (ar: string, en: string) => string }) {
  const [settings, setSettings] = useState<SpendGuardianSettings>(DEFAULT_SPEND_GUARDIAN);
  const [keyDraft, setKeyDraft] = useState("");
  const [hasKey, setHasKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    void (async () => {
      setSettings(await loadSpendGuardian());
      setHasKey(Boolean(await getGeminiKey()));
    })();
  }, []);

  const persist = async (next: SpendGuardianSettings) => {
    setSettings(next);
    await saveSpendGuardian(next);
  };

  const saveKey = async () => {
    if (!keyDraft.trim()) return;
    setBusy(true);
    setStatus(null);
    await setGeminiKey(keyDraft.trim());
    const probe = await testGeminiKey();
    setHasKey(true);
    setKeyDraft("");
    setBusy(false);
    setStatus(probe.ok ? t("المفتاح شغال ✔", "Key works ✔") : t("المفتاح اتحفظ بس مش بيرد — راجع المفتاح أو الاتصال.", "Key saved but it did not answer. Check the key or the connection."));
  };

  return (
    <View style={styles.card}>
      <Pressable onPress={() => setOpen((value) => !value)} style={styles.head}>
        <View style={styles.icon}><MaterialIcons name="shield-moon" size={19} color={palette.canvas} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{t("حارس الصرف", "Spend guardian")}</Text>
          <Text style={styles.caption}>
            {settings.enabled
              ? t(`ينبهك لو مصروف عدّى ${arabicDigits(settings.bigExpenseEgp)} جنيه أو الشهر عدّى ${arabicDigits(settings.monthlyLimitEgp)} جنيه.`, `Alerts when one purchase passes ${settings.bigExpenseEgp} EGP or the month passes ${settings.monthlyLimitEgp} EGP.`)
              : t("متوقف — مفيش تنبيهات صرف.", "Off — no spending alerts.")}
          </Text>
        </View>
        <MaterialIcons name={open ? "expand-less" : "expand-more"} size={22} color={palette.muted} />
      </Pressable>

      {open ? (
        <View style={styles.body}>
          <Pressable onPress={() => void persist({ ...settings, enabled: !settings.enabled })} style={[styles.toggle, settings.enabled && styles.toggleOn]}>
            <MaterialIcons name={settings.enabled ? "toggle-on" : "toggle-off"} size={22} color={settings.enabled ? palette.cyan : palette.muted} />
            <Text style={styles.toggleText}>{settings.enabled ? t("التنبيهات مفعّلة", "Alerts on") : t("التنبيهات متوقفة", "Alerts off")}</Text>
          </Pressable>

          <Text style={styles.label}>{t("المصروف الكبير (جنيه)", "Large expense (EGP)")}</Text>
          <TextInput
            value={String(settings.bigExpenseEgp)}
            onChangeText={(value) => void persist({ ...settings, bigExpenseEgp: Math.max(0, Number(value.replace(/[^0-9]/g, "")) || 0) })}
            keyboardType="number-pad"
            style={styles.input}
            placeholder="500"
            placeholderTextColor={palette.muted}
          />

          <Text style={styles.label}>{t("حد الشهر (جنيه)", "Monthly limit (EGP)")}</Text>
          <TextInput
            value={String(settings.monthlyLimitEgp)}
            onChangeText={(value) => void persist({ ...settings, monthlyLimitEgp: Math.max(0, Number(value.replace(/[^0-9]/g, "")) || 0) })}
            keyboardType="number-pad"
            style={styles.input}
            placeholder="6000"
            placeholderTextColor={palette.muted}
          />

          <Text style={styles.label}>{t("مفتاح Gemini (يتخزن على جهازك بس)", "Gemini key (stored on this device only)")}</Text>
          <TextInput
            value={keyDraft}
            onChangeText={setKeyDraft}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
            placeholder={hasKey ? t("مفتاح محفوظ — الصق مفتاح جديد لتغييره", "Key saved — paste a new one to replace it") : "AIza..."}
            placeholderTextColor={palette.muted}
          />
          <Pressable onPress={() => void saveKey()} disabled={busy || !keyDraft.trim()} style={[styles.save, (busy || !keyDraft.trim()) && styles.disabled]}>
            {busy ? <ActivityIndicator size="small" color={palette.canvas} /> : <MaterialIcons name="key" size={17} color={palette.canvas} />}
            <Text style={styles.saveText}>{t("حفظ واختبار المفتاح", "Save and test key")}</Text>
          </Pressable>
          {status ? <Text style={styles.status}>{status}</Text> : null}
          <Text style={styles.note}>
            {t("من غير مفتاح، التنبيهات بتشتغل بجُمل جاهزة بالعامية المصرية. بالمفتاح، الجُمل بتتولد جديدة كل مرة.", "Without a key, alerts rotate through ready Egyptian-Arabic lines. With a key, each line is freshly generated.")}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: palette.card, borderWidth: 1, borderColor: "rgba(242,193,78,0.34)", borderRadius: 18, padding: 14, gap: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  icon: { width: 34, height: 34, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: palette.amber },
  title: { color: palette.ink, fontSize: 13, fontWeight: "900" },
  caption: { color: palette.muted, fontSize: 10, lineHeight: 15, marginTop: 3 },
  body: { gap: 8 },
  toggle: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: palette.border, backgroundColor: "rgba(255,255,255,0.03)" },
  toggleOn: { borderColor: "rgba(45,212,191,0.45)", backgroundColor: "rgba(45,212,191,0.08)" },
  toggleText: { color: palette.ink, fontSize: 11, fontWeight: "800" },
  label: { color: palette.muted, fontSize: 10, fontWeight: "800", marginTop: 4 },
  input: { minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.canvas, color: palette.ink, paddingHorizontal: 12, fontSize: 12, textAlign: "right" },
  save: { minHeight: 46, borderRadius: 12, backgroundColor: palette.cyan, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 7, marginTop: 6 },
  disabled: { opacity: 0.55 },
  saveText: { color: palette.canvas, fontSize: 12, fontWeight: "900" },
  status: { color: palette.emerald, fontSize: 10, fontWeight: "800" },
  note: { color: palette.muted, fontSize: 9.5, lineHeight: 15 },
});
