import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useEffect, useState } from "react";
import { Pressable, Switch, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { loadWaterReminder, reminderHours, saveWaterReminder, scheduleWaterReminders, type WaterReminderSettings } from "@/lib/water-reminder";
import { D } from "@/lib/design-tokens";

const palette = { card: D.panelAlt, raised: D.panel, cyan: D.accent, ink: D.ink, muted: D.muted, border: D.border, gold: D.gold };
const OPTIONS = [1, 2, 3, 4];

/** تذكير المية: مفتاح تشغيل + كل كام ساعة. الإشعارات بتتجدول على الجهاز ومابتتبعتش لأي سيرفر. */
export function WaterReminderCard({ scope, t }: { scope: string; t: (ar: string, en: string) => string }) {
  const [settings, setSettings] = useState<WaterReminderSettings | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    void loadWaterReminder(scope).then(setSettings);
  }, [scope]);

  const apply = async (next: WaterReminderSettings) => {
    setSettings(next);
    await saveWaterReminder(scope, next);
    const count = await scheduleWaterReminders(scope, next);
    setNote(next.enabled ? t(`${count} تذكير في اليوم — أول واحد ${next.startHour}:00`, `${count} reminders a day, first at ${next.startHour}:00`) : t("التذكير مقفول.", "Reminders are off."));
  };

  if (!settings) return null;
  const times = reminderHours(settings);

  return (
    <View style={{ gap: 10, backgroundColor: palette.card, borderRadius: 18, borderWidth: 1, borderColor: palette.border, padding: 14, marginTop: 14 }}>
      <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }}>
        <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 8 }}>
          <MaterialIcons name="water-drop" size={18} color={palette.cyan} />
          <Text style={{ color: palette.ink, fontSize: 13, fontWeight: "800" }}>{t("تذكير شرب المية", "Water reminders")}</Text>
        </View>
        <Switch
          value={settings.enabled}
          onValueChange={(value) => { void apply({ ...settings, enabled: value }); }}
          trackColor={{ false: D.border, true: "rgba(45,212,191,0.55)" }}
          thumbColor={settings.enabled ? palette.cyan : D.muted}
        />
      </View>

      <View style={{ flexDirection: "row-reverse", gap: 6, flexWrap: "wrap" }}>
        {OPTIONS.map((option) => (
          <Pressable
            key={option}
            onPress={() => { void apply({ ...settings, everyHours: option }); }}
            style={{ borderRadius: 999, borderWidth: 1, borderColor: settings.everyHours === option ? "rgba(45,212,191,0.55)" : palette.border, backgroundColor: settings.everyHours === option ? "rgba(45,212,191,0.14)" : "transparent", paddingHorizontal: 11, paddingVertical: 6 }}
          >
            <Text style={{ color: settings.everyHours === option ? palette.cyan : palette.muted, fontSize: 10.5, fontWeight: "800" }}>
              {t(`كل ${option} ساعة`, `every ${option}h`)}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={{ color: palette.muted, fontSize: 10.5, lineHeight: 17 }}>
        {note || t(`هيذكّرك ${times.length} مرة من ${settings.startHour}:00 لـ ${settings.endHour}:00، كل يوم.`, `${times.length} reminders from ${settings.startHour}:00 to ${settings.endHour}:00, daily.`)}
      </Text>
    </View>
  );
}
