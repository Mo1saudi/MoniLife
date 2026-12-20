import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import {
  completedSetCount,
  FITNESS_TEMPLATES,
  finishSession,
  formatRest,
  lastWeightFor,
  recentSessions,
  sessionVolume,
  startSession,
  workoutLoggedToday,
  type FitnessSession,
  type FitnessState,
  type FitnessTemplate,
} from "@/lib/fitness";
import { D } from "@/lib/design-tokens";

const palette = { canvas: D.bg, card: D.panelAlt, raised: D.panel, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, border: D.border, amber: D.gold, coral: D.danger, purple: "#B7A6FF", track: "rgba(255,255,255,0.08)" };

const REST_SECONDS = 90;

/**
 * «اللياقة»: the workout log. Stage one is the manual side — saved exercises, sets, reps, weight,
 * a rest timer and the last weight used per exercise — with three ready plans (gym three days, gym
 * four days, home with no equipment). Health Connect comes next and reads into this same screen.
 */
export function FitnessView({ t, state, onChange }: { t: (ar: string, en: string) => string; state: FitnessState; onChange: (next: FitnessState) => void }) {
  const [restUntil, setRestUntil] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [newExercise, setNewExercise] = useState("");

  useEffect(() => {
    if (!restUntil) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [restUntil]);

  useEffect(() => {
    if (restUntil && now >= restUntil) setRestUntil(null);
  }, [now, restUntil]);

  const active = state.active;
  const recent = useMemo(() => recentSessions(state.sessions), [state.sessions]);
  const loggedToday = workoutLoggedToday(state.sessions);

  const patch = (next: FitnessSession | null) => onChange({ ...state, active: next });

  const begin = (template: FitnessTemplate | null, dayIndex = 0) => {
    patch(startSession(template, dayIndex, new Date()));
    setRestUntil(null);
  };

  const setField = (entryId: string, setIndex: number, field: "reps" | "weightKg", value: string) => {
    if (!active) return;
    const numeric = Number(value.replace(/[^0-9.]/g, "")) || 0;
    patch({
      ...active,
      entries: active.entries.map((entry) =>
        entry.id !== entryId
          ? entry
          : { ...entry, sets: entry.sets.map((set, index) => (index === setIndex ? { ...set, [field]: numeric } : set)) },
      ),
    });
  };

  const toggleSet = (entryId: string, setIndex: number) => {
    if (!active) return;
    const entry = active.entries.find((item) => item.id === entryId);
    const target = entry?.sets[setIndex];
    const willBeDone = !target?.done;
    patch({
      ...active,
      entries: active.entries.map((item) =>
        item.id !== entryId ? item : { ...item, sets: item.sets.map((set, index) => (index === setIndex ? { ...set, done: !set.done } : set)) },
      ),
    });
    if (willBeDone) {
      setNow(Date.now());
      setRestUntil(Date.now() + REST_SECONDS * 1000);
    }
  };

  const addSet = (entryId: string) => {
    if (!active) return;
    patch({
      ...active,
      entries: active.entries.map((entry) => {
        if (entry.id !== entryId) return entry;
        const last = entry.sets[entry.sets.length - 1];
        return { ...entry, sets: [...entry.sets, { reps: last?.reps ?? entry.plannedReps, weightKg: last?.weightKg ?? 0, done: false }] };
      }),
    });
  };

  const addExerciseToSession = (name: string) => {
    const clean = name.trim();
    if (!active || !clean) return;
    const weight = lastWeightFor(state.sessions, clean);
    onChange({
      ...state,
      active: { ...active, entries: [...active.entries, { id: `entry-${Date.now()}`, name: clean, plannedReps: 10, sets: [{ reps: 10, weightKg: weight, done: false }] }] },
      customExercises: state.customExercises.includes(clean) ? state.customExercises : [...state.customExercises, clean],
    });
    setNewExercise("");
  };

  const finish = () => {
    onChange(finishSession(state, new Date()));
    setRestUntil(null);
  };

  const restLeft = restUntil ? Math.ceil((restUntil - now) / 1000) : 0;
  const savedExercises = useMemo(() => {
    const fromSessions = state.sessions.flatMap((session) => session.entries.map((entry) => entry.name));
    return Array.from(new Set([...state.customExercises, ...fromSessions]));
  }, [state.sessions, state.customExercises]);

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <View>
        <Text style={styles.title}>{t("اللياقة", "Fitness")}</Text>
        <Text style={styles.subtitle}>
          {t("سجّل تمرينك، سِتات وتكرارات ووزن، ومؤقت راحة بين السِتات.", "Log your workout — sets, reps, weight and a rest timer between sets.")}
        </Text>
      </View>

      <View style={[styles.card, loggedToday && { borderColor: "rgba(94,234,212,0.45)" }]}>
        <View style={styles.cardHead}>
          <View style={[styles.icon, { backgroundColor: loggedToday ? "rgba(94,234,212,0.16)" : "rgba(45,212,191,0.12)" }]}>
            <MaterialIcons name="fitness-center" size={18} color={palette.emerald} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{t("تمرين النهاردة", "Today's workout")}</Text>
            <Text style={styles.cardCaption}>
              {loggedToday
                ? t("اتسجل تمرين النهاردة — كمل أو ابدأ واحد تاني.", "Logged for today. Add more or start another.")
                : active
                  ? t("التمرين مفتوح — كمّل سِتاتك.", "A session is open — keep going.")
                  : t("مفيش تمرين مسجل النهاردة.", "No workout logged today.")}
            </Text>
          </View>
        </View>
      </View>

      {active ? (
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <View style={[styles.icon, { backgroundColor: "rgba(242,193,78,0.14)" }]}>
              <MaterialIcons name="play-circle-outline" size={18} color={palette.amber} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>{active.title}</Text>
              <Text style={styles.cardCaption}>
                {t(`${active.entries.length} تمرين · ${completedSetCount(active)} سِت مكتمل`, `${active.entries.length} exercises · ${completedSetCount(active)} sets done`)}
              </Text>
            </View>
          </View>

          {restUntil ? (
            <View style={styles.restRow}>
              <MaterialIcons name="timer" size={16} color={palette.cyan} />
              <Text style={styles.restText}>{t(`راحة · ${formatRest(restLeft)}`, `Rest · ${formatRest(restLeft)}`)}</Text>
              <Pressable onPress={() => setRestUntil(null)} style={({ pressed }) => [styles.restSkip, pressed && styles.pressed]}>
                <Text style={styles.restSkipText}>{t("تخطي", "Skip")}</Text>
              </Pressable>
            </View>
          ) : null}

          {active.entries.map((entry) => (
            <View key={entry.id} style={styles.entry}>
              <View style={styles.entryHead}>
                <Text style={styles.entryName}>{entry.name}</Text>
                <Text style={styles.entryMeta}>
                  {lastWeightFor(state.sessions, entry.name) > 0
                    ? t(`آخر وزن ${lastWeightFor(state.sessions, entry.name)} كجم`, `last ${lastWeightFor(state.sessions, entry.name)} kg`)
                    : t("أول مرة", "first time")}
                </Text>
              </View>
              {entry.sets.map((set, index) => (
                <View key={`${entry.id}-${index}`} style={styles.setRow}>
                  <Text style={styles.setIndex}>{index + 1}</Text>
                  <TextInput
                    value={String(set.reps)}
                    onChangeText={(value) => setField(entry.id, index, "reps", value)}
                    keyboardType="number-pad"
                    style={styles.setInput}
                    textAlign="center"
                    placeholder="12"
                    placeholderTextColor={palette.muted}
                  />
                  <Text style={styles.setUnit}>{t("تكرار", "reps")}</Text>
                  <TextInput
                    value={String(set.weightKg)}
                    onChangeText={(value) => setField(entry.id, index, "weightKg", value)}
                    keyboardType="decimal-pad"
                    style={styles.setInput}
                    textAlign="center"
                    placeholder="0"
                    placeholderTextColor={palette.muted}
                  />
                  <Text style={styles.setUnit}>{t("كجم", "kg")}</Text>
                  <Pressable
                    onPress={() => toggleSet(entry.id, index)}
                    accessibilityRole="checkbox"
                    accessibilityLabel={set.done ? t("سِت مكتمل", "Set done") : t("تم", "Done")}
                    accessibilityState={{ checked: set.done }}
                    style={({ pressed }) => [styles.setCheck, set.done && styles.setCheckDone, pressed && styles.pressed]}
                  >
                    <MaterialIcons name={set.done ? "check" : "radio-button-unchecked"} size={18} color={set.done ? palette.canvas : palette.muted} />
                  </Pressable>
                </View>
              ))}
              <Pressable onPress={() => addSet(entry.id)} style={({ pressed }) => [styles.ghostButton, pressed && styles.pressed]}>
                <MaterialIcons name="add" size={15} color={palette.cyan} />
                <Text style={styles.ghostText}>{t("سِت زيادة", "Add a set")}</Text>
              </Pressable>
            </View>
          ))}

          <View style={styles.addRow}>
            <TextInput
              value={newExercise}
              onChangeText={setNewExercise}
              placeholder={t("اسم تمرين تضيفه", "Add an exercise")}
              placeholderTextColor={palette.muted}
              style={styles.addInput}
            />
            <Pressable onPress={() => addExerciseToSession(newExercise)} style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}>
              <MaterialIcons name="add" size={16} color={palette.canvas} />
            </Pressable>
          </View>

          <Pressable onPress={finish} style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
            <MaterialIcons name="check-circle" size={16} color={palette.canvas} />
            <Text style={styles.primaryText}>{t("خلّص التمرين واحفظه", "Finish and save")}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t("ابدأ تمرين", "Start a workout")}</Text>
          <Text style={styles.cardCaption}>{t("اختار قالب جاهز، أو ابدأ تمرين فاضي وتضيف التمارين بنفسك.", "Pick a ready plan, or start empty and add your own exercises.")}</Text>
          <View style={styles.templateGrid}>
            {FITNESS_TEMPLATES.map((template) => (
              <Pressable key={template.id} onPress={() => begin(template, 0)} style={({ pressed }) => [styles.templateCard, pressed && styles.pressed]}>
                <MaterialIcons name={template.id === "home" ? "home" : "fitness-center"} size={17} color={palette.emerald} />
                <Text style={styles.templateTitle}>{t(template.titleAr, template.titleEn)}</Text>
                <Text style={styles.templateMeta}>{t(template.subtitleAr, template.subtitleEn)}</Text>
                <Text style={styles.templateDays}>{t(`${template.days.length} أيام`, `${template.days.length} days`)}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable onPress={() => begin(null)} style={({ pressed }) => [styles.ghostButton, pressed && styles.pressed]}>
            <MaterialIcons name="add" size={15} color={palette.cyan} />
            <Text style={styles.ghostText}>{t("تمرين فاضي", "Empty workout")}</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t("القوالب الجاهزة", "Ready plans")}</Text>
        {FITNESS_TEMPLATES.map((template) => (
          <View key={template.id} style={styles.planRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.planTitle}>{t(template.titleAr, template.titleEn)}</Text>
              {template.days.map((exercises, index) => (
                <Text key={index} style={styles.planDay}>
                  {t(`يوم ${index + 1}: `, `Day ${index + 1}: `)}
                  {exercises.map((exercise) => `${exercise.name} ${exercise.sets}×${exercise.reps}`).join(" · ")}
                </Text>
              ))}
            </View>
            <Pressable onPress={() => begin(template, 0)} style={({ pressed }) => [styles.planStart, pressed && styles.pressed]}>
              <MaterialIcons name="play-arrow" size={16} color={palette.canvas} />
            </Pressable>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t("آخر التمرينات", "Recent workouts")}</Text>
        {recent.length === 0 ? (
          <Text style={styles.empty}>{t("لسه مفيش تمرين مسجل. أول تمرين تسجله هيظهر هنا.", "No workouts yet. Your first logged session shows up here.")}</Text>
        ) : (
          recent.map((session) => (
            <View key={session.id} style={styles.historyRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.historyTitle}>{session.title}</Text>
                <Text style={styles.historyMeta}>
                  {new Date(session.finishedAt ?? session.startedAt).toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "long" })}
                  {" · "}
                  {t(`${completedSetCount(session)} سِت`, `${completedSetCount(session)} sets`)}
                  {sessionVolume(session) > 0 ? ` · ${sessionVolume(session)} ${t("كجم", "kg")}` : ""}
                </Text>
              </View>
            </View>
          ))
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t("تمارينك المحفوظة", "Your exercises")}</Text>
        {savedExercises.length === 0 ? (
          <Text style={styles.empty}>{t("أول ما تسجل تمرين، تمارينه هتتحفظ هنا مع آخر وزن استخدمته.", "Once you log a workout, its exercises are saved here with the last weight you used.")}</Text>
        ) : (
          savedExercises.map((name) => (
            <View key={name} style={styles.savedRow}>
              <Text style={styles.savedName}>{name}</Text>
              <Text style={styles.savedWeight}>
                {lastWeightFor(state.sessions, name) > 0 ? `${lastWeightFor(state.sessions, name)} ${t("كجم", "kg")}` : "—"}
              </Text>
            </View>
          ))
        )}
      </View>

      <Text style={styles.footNote}>{t("كل حاجة هنا محفوظة على الموبايل بس. مفيش رفع لأي سيرفر.", "Everything here is stored on the phone only. Nothing is uploaded.")}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 18, paddingBottom: 120, gap: 14 },
  title: { color: palette.ink, fontSize: 22, lineHeight: 31, fontWeight: "900" },
  subtitle: { color: palette.muted, fontSize: 11.5, marginTop: 5, lineHeight: 18 },
  card: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, borderRadius: 18, padding: 14, gap: 12 },
  cardHead: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  cardTitle: { color: palette.ink, fontSize: 14, fontWeight: "900" },
  cardCaption: { color: palette.muted, fontSize: 10.5, lineHeight: 17, marginTop: 3 },
  sectionTitle: { color: palette.ink, fontSize: 14, fontWeight: "900" },
  restRow: { flexDirection: "row-reverse", alignItems: "center", gap: 8, backgroundColor: "rgba(45,212,191,0.10)", borderRadius: 12, paddingHorizontal: 11, paddingVertical: 9 },
  restText: { flex: 1, color: palette.emerald, fontSize: 12, fontWeight: "800" },
  restSkip: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: "rgba(45,212,191,0.35)" },
  restSkipText: { color: palette.cyan, fontSize: 10, fontWeight: "800" },
  entry: { gap: 8, borderTopWidth: 1, borderColor: "rgba(255,255,255,0.06)", paddingTop: 10 },
  entryHead: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" },
  entryName: { color: palette.ink, fontSize: 13, fontWeight: "800" },
  entryMeta: { color: palette.muted, fontSize: 10 },
  setRow: { flexDirection: "row-reverse", alignItems: "center", gap: 6 },
  setIndex: { width: 16, color: palette.muted, fontSize: 11, fontWeight: "800", textAlign: "center" },
  setInput: { width: 54, height: 34, borderRadius: 9, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.raised, color: palette.ink, fontSize: 13, fontWeight: "800" },
  setUnit: { color: palette.muted, fontSize: 9.5 },
  setCheck: { width: 32, height: 32, borderRadius: 10, borderWidth: 1, borderColor: palette.border, alignItems: "center", justifyContent: "center" },
  setCheckDone: { backgroundColor: palette.emerald, borderColor: palette.emerald },
  ghostButton: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 34, borderRadius: 10, borderWidth: 1, borderColor: "rgba(45,212,191,0.32)" },
  ghostText: { color: palette.cyan, fontSize: 11, fontWeight: "800" },
  addRow: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  addInput: { flex: 1, minHeight: 38, borderRadius: 10, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.raised, color: palette.ink, paddingHorizontal: 10, fontSize: 12, textAlign: "right" },
  addButton: { width: 38, height: 38, borderRadius: 10, backgroundColor: palette.cyan, alignItems: "center", justifyContent: "center" },
  primary: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 44, borderRadius: 12, backgroundColor: palette.cyan },
  primaryText: { color: palette.canvas, fontSize: 12.5, fontWeight: "900" },
  templateGrid: { flexDirection: "row-reverse", gap: 8 },
  templateCard: { flex: 1, borderRadius: 14, borderWidth: 1, borderColor: "rgba(45,212,191,0.25)", backgroundColor: palette.raised, padding: 10, gap: 4, alignItems: "center" },
  templateTitle: { color: palette.ink, fontSize: 11, fontWeight: "900", textAlign: "center" },
  templateMeta: { color: palette.muted, fontSize: 9, textAlign: "center" },
  templateDays: { color: palette.emerald, fontSize: 9, fontWeight: "800" },
  planRow: { flexDirection: "row-reverse", alignItems: "center", gap: 10, borderTopWidth: 1, borderColor: "rgba(255,255,255,0.06)", paddingTop: 10 },
  planTitle: { color: palette.ink, fontSize: 12.5, fontWeight: "900" },
  planDay: { color: palette.muted, fontSize: 9.5, lineHeight: 16, marginTop: 2 },
  planStart: { width: 34, height: 34, borderRadius: 10, backgroundColor: palette.cyan, alignItems: "center", justifyContent: "center" },
  historyRow: { flexDirection: "row-reverse", alignItems: "center", borderTopWidth: 1, borderColor: "rgba(255,255,255,0.06)", paddingTop: 9 },
  historyTitle: { color: palette.ink, fontSize: 12, fontWeight: "800" },
  historyMeta: { color: palette.muted, fontSize: 9.5, marginTop: 3 },
  savedRow: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderColor: "rgba(255,255,255,0.06)", paddingTop: 8 },
  savedName: { color: palette.ink, fontSize: 12, fontWeight: "700" },
  savedWeight: { color: palette.emerald, fontSize: 11, fontWeight: "800" },
  empty: { color: palette.muted, fontSize: 11, lineHeight: 18 },
  footNote: { color: palette.muted, fontSize: 9.5, textAlign: "center", marginTop: 2 },
  pressed: { opacity: 0.75 },
});
