import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { FitnessView } from "@/components/fitness-view";
import { HealthMetricsPanel } from "@/components/health-metrics-panel";
import type { FitnessState } from "@/lib/fitness";
import { appointmentLabel, courseDaysLeft, minutesToClock, nextAppointment, nextDose, todaysDoses, upcomingAppointments, type HealthAppointment, type HealthState, type Medication } from "@/lib/health-store";
import { D } from "@/lib/design-tokens";
import { ScreenHead } from "@/components/organized-layout";
import { EmptyState } from "@/components/ui/empty-state";

const palette = { canvas: D.bg, card: D.panelAlt, raised: D.panel, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, border: D.border, amber: D.gold, coral: D.danger, purple: "#B7A6FF" };

type Section = "fitness" | "meds" | "appointments";

/**
 * «الصحة»: fitness, medications and appointments in one tab. The numbers on this screen come from
 * what the user logged or from Health Connect once it is wired; nothing is estimated.
 */
export function HealthView({ t, scope, health, onHealthChange, fitness, onFitnessChange, onScheduleMedication, onScheduleAppointment, onOpenWatchGuide }: {
  scope: string;
  t: (ar: string, en: string) => string;
  health: HealthState;
  onHealthChange: (next: HealthState) => void;
  fitness: FitnessState;
  onFitnessChange: (next: FitnessState) => void;
  onScheduleMedication?: (medication: Medication) => void;
  onScheduleAppointment?: (appointment: HealthAppointment) => void;
  onOpenWatchGuide?: () => void;
}) {
  const [section, setSection] = useState<Section>("fitness");
  const [medName, setMedName] = useState("");
  const [medTimes, setMedTimes] = useState<string[]>(["21:00"]);
  const [medCourseDays, setMedCourseDays] = useState<number | null>(null);
  const [apptTitle, setApptTitle] = useState("");
  const [apptPlace, setApptPlace] = useState("");
  const [apptDate, setApptDate] = useState("");
  const [apptTime, setApptTime] = useState("11:00");
  // تعديل دواء موجود: بنحمّل قيمه في نفس الفورم بدل ما نضيف واحد جديد.
  const [editingMedicationId, setEditingMedicationId] = useState<string | null>(null);

  const now = new Date();
  const next = useMemo(() => nextAppointment(health.appointments, now), [health.appointments]);
  const doses = useMemo(() => todaysDoses(health.medications, now), [health.medications]);
  const nextMed = useMemo(() => nextDose(health.medications, now), [health.medications]);

  // «عدد المرات» decides how many clock fields appear, and each one keeps its own reminder.
  const setMedCount = (count: number) => {
    const defaults = ["08:00", "14:00", "20:00", "23:00"];
    setMedTimes((current) => Array.from({ length: count }, (_, index) => current[index] ?? defaults[index] ?? "21:00"));
  };

  const startEditingMedication = (medication: Medication) => {
    setEditingMedicationId(medication.id);
    setMedName(medication.name);
    setMedTimes(medication.times.length ? medication.times : ["21:00"]);
    const end = medication.endDate ? new Date(`${medication.endDate}T00:00:00`).getTime() : null;
    setMedCourseDays(end === null ? null : Math.max(0, Math.round((end - Date.now()) / 86_400_000)));
  };

  const cancelEditingMedication = () => {
    setEditingMedicationId(null);
    setMedName("");
    setMedTimes(["21:00"]);
    setMedCourseDays(null);
  };

  const addMedication = () => {
    const name = medName.trim();
    if (!name) return;
    const endDate = medCourseDays === null ? undefined : new Date(Date.now() + medCourseDays * 86_400_000).toISOString().slice(0, 10);
    const medication: Medication = {
      id: `med-${Date.now()}`,
      name,
      dose: "",
      times: medTimes.map((time) => time.trim()).filter(Boolean),
      startDate: new Date().toISOString().slice(0, 10),
      endDate,
    };
    if (editingMedicationId) {
      const updated: Medication = { ...medication, id: editingMedicationId, startDate: health.medications.find((item) => item.id === editingMedicationId)?.startDate ?? medication.startDate };
      onHealthChange({ ...health, medications: health.medications.map((item) => item.id === editingMedicationId ? updated : item) });
      setEditingMedicationId(null);
      setMedName("");
      setMedTimes(["21:00"]);
      setMedCourseDays(null);
      onScheduleMedication?.(updated);
      return;
    }
    onHealthChange({ ...health, medications: [...health.medications, medication] });
    setMedName("");
    setMedTimes(["21:00"]);
    setMedCourseDays(null);
    onScheduleMedication?.(medication);
  };

  const removeMedication = (id: string) => {
    onHealthChange({ ...health, medications: health.medications.filter((item) => item.id !== id) });
  };

  const addAppointment = () => {
    const title = apptTitle.trim();
    if (!title || !apptDate.trim()) return;
    const iso = new Date(`${apptDate.trim()}T${apptTime.trim() || "09:00"}:00`);
    if (Number.isNaN(iso.getTime())) return;
    const appointment: HealthAppointment = { id: `appt-${Date.now()}`, title, place: apptPlace.trim(), at: iso.toISOString() };
    onHealthChange({ ...health, appointments: [...health.appointments, appointment] });
    setApptTitle("");
    setApptPlace("");
    setApptDate("");
    onScheduleAppointment?.(appointment);
  };

  const removeAppointment = (id: string) => {
    onHealthChange({ ...health, appointments: health.appointments.filter((item) => item.id !== id) });
  };

  const segments: { key: Section; label: string; icon: keyof typeof MaterialIcons.glyphMap }[] = [
    { key: "fitness", label: t("اللياقة", "Fitness"), icon: "fitness-center" },
    { key: "meds", label: t("الأدوية", "Medications"), icon: "medication" },
    { key: "appointments", label: t("المواعيد", "Appointments"), icon: "event" },
  ];

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.page} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <View style={styles.headWrap}>
        <ScreenHead title={t("الصحة", "Health")} subtitle={t("نومك ومياهك ودواك في مكان واحد", "Your sleep, water and medication in one place")} isArabic={t("ar", "en") === "ar"} />
      </View>
      {/* القرايات أول التاب، وبعدها الأقسام التلاتة — كله في تمرير واحد. */}
      <View style={styles.panelWrap}>
        <HealthMetricsPanel t={t} scope={scope} onOpenWatchGuide={onOpenWatchGuide} />
      </View>
      <View style={styles.segments}>
        {segments.map((item) => (
          <Pressable key={item.key} onPress={() => setSection(item.key)} style={({ pressed }) => [styles.segment, section === item.key && styles.segmentOn, pressed && styles.pressed]}>
            <MaterialIcons name={item.icon} size={15} color={section === item.key ? palette.canvas : palette.muted} />
            <Text style={[styles.segmentText, section === item.key && styles.segmentTextOn]}>{item.label}</Text>
          </Pressable>
        ))}
      </View>

      {section === "fitness" ? <FitnessView t={t} state={fitness} onChange={onFitnessChange} /> : null}

      {section === "meds" ? (
        <View style={styles.scroll}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t("الدوا الجاي", "Next dose")}</Text>
            {nextMed ? (
              <View style={styles.row}>
                <View style={styles.rowMain}>
                  <Text style={styles.rowTitle}>{nextMed.name}</Text>
                  <Text style={styles.muted}>{`${minutesToClock(nextMed.at.getHours() * 60 + nextMed.at.getMinutes())}${nextMed.dose ? ` · ${nextMed.dose}` : ""}`}</Text>
                </View>
                <View style={styles.badge}><Text style={styles.badgeText}>{t("الجاي", "next")}</Text></View>
              </View>
            ) : (
              <Text style={styles.muted}>{t("مفيش جرعة جاية النهاردة.", "No dose left today.")}</Text>
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t("جرعات النهاردة", "Today’s doses")}</Text>
            {doses.length === 0 ? (
              <EmptyState isArabic={t("ar", "en") === "ar"} icon="medication" title={t("مفيش أدوية مسجلة", "No medications yet")} hint={t("ضيف دوا وعدد مراته في اليوم وهنبّهك في وقته.", "Add one with how many times a day and we will remind you.")} />
            ) : (
              doses.map((dose) => (
                <View key={`${dose.medicationId}-${dose.time}`} style={styles.row}>
                  <View style={styles.rowMain}>
                    <Text style={styles.rowTitle}>{dose.name}</Text>
                    <Text style={[styles.muted, dose.late && { color: palette.coral }]}>
                      {minutesToClock(dose.at.getHours() * 60 + dose.at.getMinutes())}
                      {dose.late ? ` · ${t("متأخرة", "late")}` : ""}
                    </Text>
                  </View>
                  {dose.late ? <View style={[styles.badge, { backgroundColor: "rgba(239,83,80,0.18)" }]}><Text style={[styles.badgeText, { color: palette.coral }]}>{t("متأخرة", "late")}</Text></View> : null}
                </View>
              ))
            )}
          </View>

          {health.medications.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t("أدويتك", "Your medications")}</Text>
              {health.medications.map((medication) => {
                const left = courseDaysLeft(medication);
                return (
                  <View key={medication.id} style={styles.row}>
                    <View style={styles.rowMain}>
                      <Text style={styles.rowTitle}>{medication.name}</Text>
                      <Text style={styles.muted}>
                        {t(`${medication.times.length} مرات في اليوم`, `${medication.times.length} times a day`)}
                        {medication.times.length ? ` · ${medication.times.join(" · ")}` : ""}
                        {left === null ? ` · ${t("مستمر", "continuous")}` : ` · ${t(`فاضل ${left} يوم`, `${left} days left`)}`}
                      </Text>
                    </View>
                    <Pressable onPress={() => startEditingMedication(medication)} accessibilityLabel={t("تعديل الدواء", "Edit medication")} style={({ pressed }) => [styles.trash, pressed && styles.pressed]}>
                      <MaterialIcons name="edit" size={17} color={palette.cyan} />
                    </Pressable>
                    <Pressable onPress={() => removeMedication(medication.id)} accessibilityLabel={t("حذف الدواء", "Delete medication")} style={({ pressed }) => [styles.trash, pressed && styles.pressed]}>
                      <MaterialIcons name="delete-outline" size={17} color={palette.muted} />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ) : null}

          <View style={styles.card}>
            <Text style={styles.cardTitle}>{editingMedicationId ? t("تعديل الدوا", "Edit the medication") : t("ضيف دوا", "Add a medication")}</Text>
            <TextInput value={medName} onChangeText={setMedName} placeholder={t("اسم الدواء", "Medication name")} placeholderTextColor={palette.muted} style={styles.input} />
            <Text style={styles.fieldLabel}>{t("عدد المرات في اليوم", "Times a day")}</Text>
            <View style={styles.chips}>
              {[1, 2, 3, 4].map((count) => (
                <Pressable key={count} onPress={() => setMedCount(count)} style={({ pressed }) => [styles.chip, medTimes.length === count && styles.chipOn, pressed && styles.pressed]}>
                  <Text style={[styles.chipText, medTimes.length === count && styles.chipTextOn]}>{count}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.rowInputs}>
              {medTimes.map((time, index) => (
                <View key={index} style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t(`المرة ${index + 1}`, `Dose ${index + 1}`)}</Text>
                  <TextInput
                    value={time}
                    onChangeText={(value) => setMedTimes((current) => current.map((item, position) => (position === index ? value : item)))}
                    placeholder="08:00"
                    placeholderTextColor={palette.muted}
                    style={[styles.input, { textAlign: "center" }]}
                  />
                </View>
              ))}
            </View>
            <Text style={styles.fieldLabel}>{t("مدة العلاج", "Course length")}</Text>
            <View style={styles.chips}>
              {[{ label: t("مستمر", "Continuous"), value: null }, { label: t("7 أيام", "7 days"), value: 7 }, { label: t("14 يوم", "14 days"), value: 14 }, { label: t("30 يوم", "30 days"), value: 30 }].map((option) => (
                <Pressable key={String(option.value)} onPress={() => setMedCourseDays(option.value)} style={({ pressed }) => [styles.chip, medCourseDays === option.value && styles.chipOn, pressed && styles.pressed]}>
                  <Text style={[styles.chipText, medCourseDays === option.value && styles.chipTextOn]}>{option.label}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable onPress={addMedication} style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
              <MaterialIcons name="add" size={16} color={palette.canvas} />
              <Text style={styles.primaryText}>{editingMedicationId ? t("حفظ التعديلات", "Save changes") : t("حفظ الدواء", "Save medication")}</Text>
            </Pressable>
            {editingMedicationId ? <Pressable onPress={cancelEditingMedication} style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}><Text style={styles.secondaryText}>{t("إلغاء التعديل", "Cancel edit")}</Text></Pressable> : null}
          </View>
        </View>
      ) : null}

      {section === "appointments" ? (
        <View style={styles.scroll}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t("الموعد الجاي", "Next appointment")}</Text>
            {next ? (
              <View style={styles.row}>
                <View style={styles.rowMain}>
                  <Text style={styles.rowTitle}>{next.title}</Text>
                  <Text style={styles.muted}>{appointmentLabel(next.at, now)}{next.place ? ` · ${next.place}` : ""}</Text>
                </View>
                <Pressable onPress={() => removeAppointment(next.id)} accessibilityLabel={t("حذف الموعد", "Delete appointment")} style={({ pressed }) => [styles.trash, pressed && styles.pressed]}>
                  <MaterialIcons name="delete-outline" size={17} color={palette.muted} />
                </Pressable>
              </View>
            ) : (
              <EmptyState isArabic={t("ar", "en") === "ar"} icon="event-available" title={t("مفيش مواعيد جاية", "No upcoming appointments")} hint={t("ضيف موعد أو تحليل وهنبّهك قبلها.", "Add one and we will remind you before it.")} />
            )}
            {upcomingAppointments(health.appointments, now).slice(1).map((appointment) => (
              <View key={appointment.id} style={styles.row}>
                <View style={styles.rowMain}>
                  <Text style={styles.rowTitle}>{appointment.title}</Text>
                  <Text style={styles.muted}>{appointmentLabel(appointment.at, now)}{appointment.place ? ` · ${appointment.place}` : ""}</Text>
                </View>
                <Pressable onPress={() => removeAppointment(appointment.id)} accessibilityLabel={t("حذف الموعد", "Delete appointment")} style={({ pressed }) => [styles.trash, pressed && styles.pressed]}>
                  <MaterialIcons name="delete-outline" size={17} color={palette.muted} />
                </Pressable>
              </View>
            ))}
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t("ضيف موعد", "Add an appointment")}</Text>
            <TextInput value={apptTitle} onChangeText={setApptTitle} placeholder={t("اسم الموعد (تحليل دم مثلًا)", "Appointment name")} placeholderTextColor={palette.muted} style={styles.input} />
            <TextInput value={apptPlace} onChangeText={setApptPlace} placeholder={t("المكان (اختياري)", "Place (optional)")} placeholderTextColor={palette.muted} style={styles.input} />
            <View style={styles.rowInputs}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>{t("التاريخ (سنة-شهر-يوم)", "Date (year-month-day)")}</Text>
                <TextInput value={apptDate} onChangeText={setApptDate} placeholder="2026-12-20" placeholderTextColor={palette.muted} style={[styles.input, { textAlign: "center" }]} />
              </View>
              <View style={{ width: 96 }}>
                <Text style={styles.fieldLabel}>{t("الوقت", "Time")}</Text>
                <TextInput value={apptTime} onChangeText={setApptTime} placeholder="11:00" placeholderTextColor={palette.muted} style={[styles.input, { textAlign: "center" }]} />
              </View>
            </View>
            <Pressable onPress={addAppointment} style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
              <MaterialIcons name="add" size={16} color={palette.canvas} />
              <Text style={styles.primaryText}>{t("حفظ الموعد", "Save appointment")}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  page: { paddingBottom: 28 },
  headWrap: { paddingHorizontal: 16, paddingTop: 6 },
  panelWrap: { paddingHorizontal: 16, paddingTop: 12 },
  segments: { flexDirection: "row-reverse", gap: 8, paddingHorizontal: 16, paddingTop: 12 },
  segment: { flex: 1, minHeight: 40, borderRadius: 12, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.card, alignItems: "center", justifyContent: "center", flexDirection: "row-reverse", gap: 6 },
  segmentOn: { backgroundColor: palette.cyan, borderColor: palette.cyan },
  segmentText: { color: palette.muted, fontSize: 12, fontWeight: "800" },
  segmentTextOn: { color: palette.canvas },
  scroll: { padding: 16, paddingBottom: 120, gap: 12 },
  card: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, borderRadius: 18, padding: 16, gap: 12 },
  cardTitle: { color: palette.ink, fontSize: 14, fontWeight: "900" },
  muted: { color: palette.muted, fontSize: 10, lineHeight: 17 },
  row: { flexDirection: "row-reverse", alignItems: "center", gap: 10, borderTopWidth: 1, borderColor: "rgba(255,255,255,0.06)", paddingTop: 9 },
  rowMain: { flex: 1 },
  rowTitle: { color: palette.ink, fontSize: 12, fontWeight: "800" },
  trash: { width: 30, height: 30, borderRadius: 9, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: palette.border },
  scrollCentered: { flexGrow: 1, justifyContent: "center", paddingBottom: 16 },
  chips: { flexDirection: "row-reverse", gap: 8, marginTop: 2 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.raised },
  chipOn: { backgroundColor: palette.cyan, borderColor: palette.cyan },
  chipText: { color: palette.muted, fontSize: 12, fontWeight: "800" },
  chipTextOn: { color: palette.canvas },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: "rgba(45,212,191,0.16)" },
  badgeText: { color: palette.cyan, fontSize: 10, fontWeight: "900" },
  fieldLabel: { color: palette.muted, fontSize: 10, fontWeight: "800", marginBottom: 4 },
  input: { minHeight: 38, borderRadius: 10, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.raised, color: palette.ink, paddingHorizontal: 10, fontSize: 12, textAlign: "right" },
  rowInputs: { flexDirection: "row-reverse", gap: 8 },
  primary: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 42, borderRadius: 12, backgroundColor: palette.cyan },
  primaryText: { color: palette.canvas, fontSize: 12, fontWeight: "900" },
  secondary: { minHeight: 40, marginTop: 6, borderRadius: 12, borderWidth: 1, borderColor: palette.border, alignItems: "center", justifyContent: "center" },
  secondaryText: { color: palette.muted, fontSize: 11, fontWeight: "900" },
  pressed: { opacity: 0.75 },
});
