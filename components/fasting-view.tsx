import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { ToolScreen, toolStyles as S } from "@/components/tool-screen";
import { addFastingDay, EMPTY_FASTING_STATE, fastingKindLabel, fastingSummary, fastingSummaryAr, removeFastingDay, setMissedFastingDays, type FastingKind, type FastingState } from "@/lib/fasting-tracker";
import { D } from "@/lib/design-tokens";

const KEY = (scope: string) => `omni-life:fasting:v1:${scope}`;
const KINDS: FastingKind[] = ["voluntary", "ramadan", "makeup"];

const todayIso = () => new Date().toISOString().slice(0, 10);

export function FastingView({ visible, isArabic, scope, onClose }: { visible: boolean; isArabic: boolean; scope: string; onClose: () => void }) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [state, setState] = useState<FastingState>(EMPTY_FASTING_STATE);
  const [missedText, setMissedText] = useState("");

  useEffect(() => {
    if (!visible) return;
    void AsyncStorage.getItem(KEY(scope)).then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as FastingState;
        setState({ days: Array.isArray(parsed.days) ? parsed.days : [], missed: Number(parsed.missed) || 0 });
        setMissedText(parsed.missed ? String(parsed.missed) : "");
      } catch {
        // تخزين قديم بايظ: بنبدأ من جديد.
      }
    });
  }, [scope, visible]);

  const persist = (next: FastingState) => {
    setState(next);
    void AsyncStorage.setItem(KEY(scope), JSON.stringify(next)).catch(() => null);
  };

  const summary = fastingSummary(state);

  return (
    <ToolScreen
      visible={visible}
      isArabic={isArabic}
      title={t("متابعة الصيام", "Fasting")}
      subtitle={t("سجّل اللي صمته، وشوف فاضل عليك كام يوم قضاء.", "Log the days you fasted and what is left to make up.")}
      onClose={onClose}
    >
      <View style={S.card}>
        <Text style={S.value}>{summary.remainingMakeup > 0 ? t(`${summary.remainingMakeup} يوم قضاء`, `${summary.remainingMakeup} days to make up`) : t("مفيش قضاء فاضل", "Nothing to make up")}</Text>
        <Text style={S.hint}>{fastingSummaryAr(summary)}</Text>
      </View>

      <View style={S.card}>
        <Text style={S.label}>{t("سجّل النهاردة", "Log today")}</Text>
        <View style={[S.row, { flexWrap: "wrap" }]}>
          {KINDS.map((kind) => (
            <Pressable key={kind} onPress={() => persist(addFastingDay(state, todayIso(), kind))} style={[S.chip, S.chipActive]}>
              <Text style={[S.chipText, S.chipTextActive]}>{isArabic ? fastingKindLabel(kind) : kind}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={S.hint}>{t("لو سجلت نفس اليوم تاني، النوع بيتحدّث بدل ما يتكرر.", "Logging the same day again updates its kind instead of duplicating it.")}</Text>
      </View>

      <View style={S.card}>
        <Text style={S.label}>{t("أيام فطرتها وعليك قضاؤها", "Days you missed")}</Text>
        <TextInput
          value={missedText}
          onChangeText={(value) => {
            setMissedText(value);
            const parsed = Number(value.replace(/[^\d]/g, ""));
            persist(setMissedFastingDays(state, Number.isFinite(parsed) ? parsed : 0));
          }}
          keyboardType="number-pad"
          placeholder="0"
          placeholderTextColor={D.mutedDeep}
          style={[S.input, { textAlign: isArabic ? "right" : "left" }]}
        />
      </View>

      <View style={S.card}>
        <Text style={S.label}>{t("آخر الأيام", "Recent days")}</Text>
        {state.days.length === 0 ? <Text style={S.hint}>{t("لسه مسجلتش أي يوم.", "No days logged yet.")}</Text> : null}
        {state.days.slice(0, 12).map((day) => (
          <View key={day.date} style={[S.row, { justifyContent: "space-between" }]}>
            <Text style={S.hint}>{day.date}</Text>
            <Text style={[S.chipText, { color: D.ink }]}>{isArabic ? fastingKindLabel(day.kind) : day.kind}</Text>
            <Pressable onPress={() => persist(removeFastingDay(state, day.date))} hitSlop={8}>
              <Text style={[S.chipText, { color: "#F08A8A" }]}>{t("مسح", "Remove")}</Text>
            </Pressable>
          </View>
        ))}
      </View>
    </ToolScreen>
  );
}
