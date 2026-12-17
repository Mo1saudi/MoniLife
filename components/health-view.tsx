import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { FitnessView } from "@/components/fitness-view";
import type { FitnessState } from "@/lib/fitness";
import { appointmentLabel, minutesToClock, nextAppointment, nextDoseToday, upcomingAppointments, type HealthAppointment, type HealthState, type Medication } from "@/lib/health-store";

const palette = { canvas: "#08182B", card: "#0A1D32", raised: "#0D2033", cyan: "#2DD4BF", emerald: "#5EEAD4", ink: "#EAF7F8", muted: "#7E96A8", border: "#1C3B56", amber: "#F2C14E", coral: "#EF5350", purple: "#B7A6FF" };

type Section = "fitness" | "meds" | "appointments";

/**
 * «الصحة»: fitness, medications and appointments in one tab. The numbers on this screen come from
 * what the user logged or from Health Connect once it is wired; nothing is estimated.
 */
export function HealthView({ t, health, onHealthChange, fitness, onFitnessChange, onScheduleMedication, onScheduleAppointment }: {
  t: (ar: string, en: string) => string;
  health: HealthState;
  onHealthChange: (next: HealthState) => void;
  fitness: FitnessState;
  onFitnessChange: (next: FitnessState) => void;
  onScheduleMedication?: (medication: Medication) => void;
  onScheduleAppointment?: (appointment: HealthAppointment) => void;
}) {
  const [section, setSection] = useState<Section>("fitness");
  const [medName, setMedName] = useState("");
  const [medDose, setMedDose] = useState("");
  const [medTime, setMedTime] = useState("21:00");
  const [apptTitle, setApptTitle] = useState("");
  const [apptPlace, setApptPlace] = useState("");
  const [apptDate, setApptDate] = useState("");
  const [apptTime, setApptTime] = useState("11:00");

  const now = new Date();
  const next = useMemo(() => nextAppointment(health.appointments, now), [health.appointments]);

  const addMedication = () => {
    const name = medName.trim();
    if (!name) return;
    const medication: Medication = {
      id: `med-${Date.now()}`,
      name,
      dose: medDose.trim(),
      times: medTime.trim() ? [medTime.trim()] : [],
    };
    onHealthChange({ ...health, medications: [...health.medications, medication] });
    setMedName("");
    setMedDose("");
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
    <View style={styles.wrap}>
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
        <ScrollView contentContainerStyle={[styles.scroll, health.medications.length === 0 && styles.scrollCentered]} showsVerticalScrollIndicator={false}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t("الدواء الجاي", "Next dose")}</Text>
            {health.medications.length === 0 ? (
              <Text style={styles.muted}>{t("مفيش أدوية مسجلة. ضيف دواء ومواعيده وهنبّهك.", "No medications yet. Add one with its times and we will remind you.")}</Text>
            ) : (
              health.medications.map((medication) => {
                const upcoming = nextDoseToday(medication.times, now);
                return (
                  <View key={medication.id} style={styles.row}>
                    <View style={styles.rowMain}>
                      <Text style={styles.rowTitle}>{medication.name}</Text>
                      <Text style={styles.muted}>
                        {medication.dose ? `${medication.dose} · ` : ""}
                        {medication.times.length ? medication.times.join(" · ") : t("من غير وقت", "no time set")}
                        {upcoming !== null ? ` · ${t("الجاي", "next")} ${minutesToClock(upcoming)}` : ""}
                      </Text>
                    </View>
                    <Pressable onPress={() => removeMedication(medication.id)} accessibilityLabel={t("حذف الدواء", "Delete medication")} style={({ pressed }) => [styles.trash, pressed && styles.pressed]}>
                      <MaterialIcons name="delete-outline" size={17} color={palette.muted} />
                    </Pressable>
                  </View>
                );
              })
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t("ضيف دواء", "Add a medication")}</Text>
            <TextInput value={medName} onChangeText={setMedName} placeholder={t("اسم الدواء", "Medication name")} placeholderTextColor={palette.muted} style={styles.input} />
            <View style={styles.rowInputs}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>{t("الجرعة", "Dose")}</Text>
                <TextInput value={medDose} onChangeText={setMedDose} placeholder={t("قرص", "1 tablet")} placeholderTextColor={palette.muted} style={styles.input} />
              </View>
              <View style={{ width: 96 }}>
                <Text style={styles.fieldLabel}>{t("وقت التذكير", "Reminder time")}</Text>
                <TextInput value={medTime} onChangeText={setMedTime} placeholder="21:00" placeholderTextColor={palette.muted} style={[styles.input, { textAlign: "center" }]} />
              </View>
            </View>
            <Pressable onPress={addMedication} style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
              <MaterialIcons name="add" size={16} color={palette.canvas} />
              <Text style={styles.primaryText}>{t("حفظ الدواء", "Save medication")}</Text>
            </Pressable>
          </View>
        </ScrollView>
      ) : null}

      {section === "appointments" ? (
        <ScrollView contentContainerStyle={[styles.scroll, health.appointments.length === 0 && styles.scrollCentered]} showsVerticalScrollIndicator={false}>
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
              <Text style={styles.muted}>{t("مفيش مواعيد جاية. ضيف موعد أو تحليل وهنبّهك قبلها.", "No upcoming appointments. Add one and we will remind you.")}</Text>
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
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  segments: { flexDirection: "row-reverse", gap: 8, paddingHorizontal: 16, paddingTop: 12 },
  segment: { flex: 1, minHeight: 40, borderRadius: 12, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.card, alignItems: "center", justifyContent: "center", flexDirection: "row-reverse", gap: 6 },
  segmentOn: { backgroundColor: palette.cyan, borderColor: palette.cyan },
  segmentText: { color: palette.muted, fontSize: 11, fontWeight: "800" },
  segmentTextOn: { color: palette.canvas },
  scroll: { padding: 16, paddingBottom: 120, gap: 12 },
  card: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, borderRadius: 18, padding: 14, gap: 10 },
  cardTitle: { color: palette.ink, fontSize: 13.5, fontWeight: "900" },
  muted: { color: palette.muted, fontSize: 10.5, lineHeight: 17 },
  row: { flexDirection: "row-reverse", alignItems: "center", gap: 10, borderTopWidth: 1, borderColor: "rgba(255,255,255,0.06)", paddingTop: 9 },
  rowMain: { flex: 1 },
  rowTitle: { color: palette.ink, fontSize: 12.5, fontWeight: "800" },
  trash: { width: 30, height: 30, borderRadius: 9, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: palette.border },
  scrollCentered: { flexGrow: 1, justifyContent: "center", paddingBottom: 16 },
  fieldLabel: { color: palette.muted, fontSize: 10.5, fontWeight: "800", marginBottom: 4 },
  input: { minHeight: 38, borderRadius: 10, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.raised, color: palette.ink, paddingHorizontal: 10, fontSize: 12, textAlign: "right" },
  rowInputs: { flexDirection: "row-reverse", gap: 8 },
  primary: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 42, borderRadius: 12, backgroundColor: palette.cyan },
  primaryText: { color: palette.canvas, fontSize: 12.5, fontWeight: "900" },
  pressed: { opacity: 0.75 },
});
