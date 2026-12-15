import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Modal, PanResponder, Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import {
  DEFAULT_PRAYER_WIDGET,
  WIDGET_PALETTE,
  WIDGET_PALETTE_NAMES,
  WIDGET_PRESETS,
  normalizePrayerWidget,
  loadPrayerWidgetConfig,
  pinPrayerWidget,
  pushPrayerWidgetConfig,
  syncPrayerWidgetFromSettings,
  type PrayerWidgetContent,
  type PrayerWidgetJson,
  WIDGET_BACKDROPS,
  WIDGET_DAY_NAME_SHAPES,
  WIDGET_PRAYER_ROW_SHAPES,
  WIDGET_TOP_LINE_OPTIONS,
  DEFAULT_WIDGET_LAYOUT,
} from "@/lib/prayer-widget";
import { MADHHABS, loadPrayerSettings, savePrayerSettings, type PrayerSettings } from "@/lib/prayer-settings";
import { PRAYER_LABELS, PRAYER_METHODS } from "@/lib/prayer-times";

/** هوية OMNI: أسود #050B18، تركواز #25E0C4. لا بنفسجي. */
const C = {
  bg: "#050B18",
  card: "#0A1D32",
  panel: "#0D2033",
  accent: "#25E0C4",
  ink: "#EAF7F8",
  muted: "#7E96A8",
  border: "rgba(37,224,196,0.22)",
  gold: "#F5B400",
};






type Props = {
  scope: string;
  isArabic?: boolean;
  /** المواقيت الحالية من شاشة الصلاة؛ لو مش موجودة بنعرض بيانات نموذجية. */
  content?: PrayerWidgetContent | null;
  onSaved?: (config: PrayerWidgetJson) => void;
};

const SAMPLE_CONTENT: PrayerWidgetContent = {
  now: "9:04 م",
  city: "مصر",
  hijri: "6 رجب 1448",
  weather: "21°",
  nextName: "العشاء",
  nextTime: "06:20",
  countdown: "04:22",
  countdownLabel: "باقي على العشاء",
  prayers: (["fajr", "dhuhr", "asr", "maghrib", "isha"] as const).map((key, index) => ({
    name: PRAYER_LABELS[key].ar,
    time: ["05:11", "06:43", "11:50", "02:39", "04:57", "06:20"][index],
    next: key === "isha",
  })),
  updatedAt: 0,
};

function hexToRgba(hex: string, opacity: number) {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(100, opacity)) / 100})`;
}

/** معاينة الويدجت بنفس نسب الشكل المعتمد. */
function WidgetPreview({ config, content }: { config: PrayerWidgetJson; content: PrayerWidgetContent }) {
  const radius = Math.max(0, Math.min(40, config.background.radius));
  const cardStyle = config.background.mode === "none"
    ? { backgroundColor: "transparent", borderWidth: 0 }
    : { backgroundColor: hexToRgba(config.background.color, config.background.opacity), borderWidth: 1, borderColor: "rgba(255,255,255,0.07)" };
  const countColor = config.elements.countdown?.color ?? C.gold;
  const textColor = config.elements.text?.color ?? C.ink;
  const nextColor = config.elements.next?.color ?? C.gold;
  const nameColor = config.elements.name?.color ?? "#FFFFFF";
  const nextIndex = content.prayers.findIndex((item) => item.next);
  const layout = config.layout ?? DEFAULT_WIDGET_LAYOUT;
  const topLineParts = layout.topLine === "hijri"
    ? [content.hijri]
    : layout.topLine === "hijri+city"
      ? [content.city, content.hijri]
      : [content.city, content.hijri, content.weather];
  const parts = topLineParts.filter(Boolean);
  const backdropColor = layout.backdrop === "black" ? "#050505" : layout.backdrop === "petrol" ? "#07222B" : null;

  return (
    <View style={[styles.previewCard, cardStyle, backdropColor ? { backgroundColor: backdropColor } : null, { borderRadius: radius }]}>
      <Text style={[styles.previewTop, { color: textColor }]} numberOfLines={1}>
        {parts.join("  •  ")}
      </Text>
      <View style={styles.previewMid}>
        <Text
          style={[styles.previewCount, { color: countColor }]}
          adjustsFontSizeToFit
          numberOfLines={1}
        >
          {content.countdown}
        </Text>
        <Text style={[styles.previewName, { color: nameColor }]} numberOfLines={1}>
          {content.nextName}
        </Text>
      </View>
      <View style={[styles.previewRow, layout.prayerRow === "columns" && { flexDirection: "row-reverse", alignItems: "stretch" }, layout.prayerRow === "twoRows" && { flexWrap: "wrap" }]}>
        {content.prayers.map((prayer, index) => (
          <View key={prayer.name} style={styles.previewCell}>
            <Text style={[styles.previewCellName, { color: textColor }]}>{prayer.name}</Text>
            <Text
              style={[
                styles.previewCellTime,
                { color: index === nextIndex ? "#0A1A16" : textColor },
                index === nextIndex && { backgroundColor: nextColor, borderRadius: 7, paddingHorizontal: 6 },
              ]}
            >
              {prayer.time}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function Section({ title }: { title: string }) {
  return <Text style={styles.sectionTitle}>{title}</Text>;
}

function Card({ children }: { children: React.ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

function Row({ label, children, note }: { label: string; children: React.ReactNode; note?: string }) {
  return (
    <View style={styles.rowWrap}>
      <View style={styles.row}>
        <Text style={styles.rowLabel}>{label}</Text>
        {children}
      </View>
      {note ? <Text style={styles.rowNote}>{note}</Text> : null}
    </View>
  );
}

function Picker<T extends string>({
  value,
  options,
  onChange,
  width = 168,
}: {
  value: T;
  options: readonly T[];
  onChange: (next: T) => void;
  width?: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable style={[styles.picker, { width }]} onPress={() => setOpen(true)}>
        <Text style={styles.pickerValue} numberOfLines={1}>{value}</Text>
        <MaterialIcons name="keyboard-arrow-down" size={16} color={C.accent} />
      </Pressable>
      <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setOpen(false)}>
          <View style={styles.modalCard}>
            {options.map((option) => (
              <Pressable
                key={option}
                style={styles.modalItem}
                onPress={() => {
                  onChange(option);
                  setOpen(false);
                }}
              >
                <Text style={[styles.modalItemText, option === value && { color: C.accent }]}>{option}</Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

function RadiusSlider({ value, onChange }: { value: number; onChange: (next: number) => void }) {
  const [width, setWidth] = useState(0);
  const widthRef = useRef(0);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (event) => {
          const usable = Math.max(1, widthRef.current);
          onChangeRef.current(Math.round(Math.max(0, Math.min(1, event.nativeEvent.locationX / usable)) * 40));
        },
        onPanResponderMove: (event, gesture) => {
          const usable = Math.max(1, widthRef.current);
          const x = event.nativeEvent.locationX + gesture.dx * 0;
          onChangeRef.current(Math.round(Math.max(0, Math.min(1, x / usable)) * 40));
        },
      }),
    [],
  );

  const ratio = Math.max(0, Math.min(1, value / 40));

  return (
    <View
      style={styles.sliderTrack}
      onLayout={(event) => {
        widthRef.current = event.nativeEvent.layout.width;
        setWidth(event.nativeEvent.layout.width);
      }}
      {...responder.panHandlers}
    >
      <View style={[styles.sliderFill, { width: `${ratio * 100}%` }]} />
      <View style={[styles.sliderKnob, { left: Math.max(0, ratio * Math.max(0, width) - 8) }]} />
    </View>
  );
}

export function PrayerWidgetSettings({ scope, isArabic = true, content, onSaved }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [config, setConfig] = useState<PrayerWidgetJson>(DEFAULT_PRAYER_WIDGET);
  const [prayerSettings, setPrayerSettings] = useState<PrayerSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    let alive = true;
    void loadPrayerWidgetConfig(scope).then((loaded) => {
      if (alive) setConfig(loaded);
    });
    void loadPrayerSettings(scope).then((loaded) => {
      if (alive) setPrayerSettings(loaded);
    });
    return () => {
      alive = false;
    };
  }, [scope]);

  const preview = content ?? SAMPLE_CONTENT;

  // أي اختيار بيتحفظ ويتبعت للويدجت فورًا — مش بعد ما المستخدم يدوس «حفظ».
  const applyConfig = useCallback((next: PrayerWidgetJson) => {
    setConfig(next);
    void pushPrayerWidgetConfig(scope, next)
      .then(() => syncPrayerWidgetFromSettings(scope))
      .catch(() => undefined);
  }, [scope]);

  const patchLayout = useCallback(<K extends keyof PrayerWidgetJson["layout"]>(key: K, value: PrayerWidgetJson["layout"][K]) => {
    applyConfig({ ...config, layout: { ...(config.layout ?? DEFAULT_WIDGET_LAYOUT), [key]: value } });
  }, [applyConfig, config]);

  const patchElement = useCallback((id: string, patch: { color?: string; size?: number }) => {
    setConfig((current) => ({
      ...current,
      elements: {
        ...current.elements,
        [id]: {
          ...(current.elements[id] ?? { color: "#FFFFFF", size: 12, font: "cairo" as const, bold: true }),
          ...patch,
        },
      },
    }));
  }, []);

  const save = useCallback(async () => {
    setBusy(true);
    try {
      await pushPrayerWidgetConfig(scope, config);
      await syncPrayerWidgetFromSettings(scope);
      setToast(t("اتحفظ واتطبق على الويدجت", "Saved and applied"));
      onSaved?.(config);
    } finally {
      setBusy(false);
      setTimeout(() => setToast(""), 2600);
    }
  }, [config, onSaved, scope, t]);

  const addWidget = useCallback(async () => {
    await pushPrayerWidgetConfig(scope, config);
    await syncPrayerWidgetFromSettings(scope);
    await pinPrayerWidget();
  }, [config, scope]);

  const updatePrayerSettings = useCallback(
    async (patch: Partial<PrayerSettings>) => {
      if (!prayerSettings) return;
      const next = { ...prayerSettings, ...patch };
      setPrayerSettings(next);
      await savePrayerSettings(scope, next);
    },
    [prayerSettings, scope],
  );

  const presetName = WIDGET_PRESETS.find((item) => item.id === config.preset)?.ar ?? "";

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>{t("إعدادات الويدجت", "Widget settings")}</Text>
        <WidgetPreview config={config} content={preview} />

        <Section title={t("خلفية المعاينة", "Preview backdrop")} />
        <Card>
          <Row label={t("خلفية المعاينة", "Preview backdrop")}>
            <Picker
              value={WIDGET_BACKDROPS.find((item) => item.id === (config.layout ?? DEFAULT_WIDGET_LAYOUT).backdrop)?.ar ?? WIDGET_BACKDROPS[0].ar}
              options={WIDGET_BACKDROPS.map((item) => item.ar)}
              onChange={(label) => {
                const option = WIDGET_BACKDROPS.find((item) => item.ar === label);
                if (option) patchLayout("backdrop", option.id);
              }}
              width={130}
            />
          </Row>
        </Card>

        <Section title={t("الشكل", "Layout")} />
        <Card>
          <Row label={t("شكل اسم اليوم", "Day name style")}>
            <Picker
              value={WIDGET_DAY_NAME_SHAPES.find((item) => item.id === (config.layout ?? DEFAULT_WIDGET_LAYOUT).dayName)?.ar ?? WIDGET_DAY_NAME_SHAPES[0].ar}
              options={WIDGET_DAY_NAME_SHAPES.map((item) => item.ar)}
              onChange={(label) => {
                const option = WIDGET_DAY_NAME_SHAPES.find((item) => item.ar === label);
                if (option) patchLayout("dayName", option.id);
              }}
              width={130}
            />
          </Row>
          <Row label={t("شكل مواقيت الصلاة", "Prayer times style")}>
            <Picker
              value={WIDGET_PRAYER_ROW_SHAPES.find((item) => item.id === (config.layout ?? DEFAULT_WIDGET_LAYOUT).prayerRow)?.ar ?? WIDGET_PRAYER_ROW_SHAPES[0].ar}
              options={WIDGET_PRAYER_ROW_SHAPES.map((item) => item.ar)}
              onChange={(label) => {
                const option = WIDGET_PRAYER_ROW_SHAPES.find((item) => item.ar === label);
                if (option) patchLayout("prayerRow", option.id);
              }}
              width={130}
            />
          </Row>
          <Row
            label={t("السطر فوق اسم اليوم", "Line above the day name")}
            note={t(
              "في الويدجت: اضغط على السطر ده عشان يتنقل لللي بعده.",
              "In the widget, tapping this line cycles it.",
            )}
          >
            <Picker
              value={WIDGET_TOP_LINE_OPTIONS.find((item) => item.id === (config.layout ?? DEFAULT_WIDGET_LAYOUT).topLine)?.ar ?? WIDGET_TOP_LINE_OPTIONS[0].ar}
              options={WIDGET_TOP_LINE_OPTIONS.map((item) => item.ar)}
              onChange={(label) => {
                const option = WIDGET_TOP_LINE_OPTIONS.find((item) => item.ar === label);
                if (option) patchLayout("topLine", option.id);
              }}
              width={168}
            />
          </Row>
          <Row label={t("الشكل العام", "Preset")}>
            <Picker
              value={presetName}
              options={WIDGET_PRESETS.map((item) => item.ar)}
              onChange={(label) => {
                const option = WIDGET_PRESETS.find((item) => item.ar === label);
                if (option) applyConfig(normalizePrayerWidget({ ...config, preset: option.id }));
              }}
              width={168}
            />
          </Row>
        </Card>

        <Section title={t("الألوان والكارت", "Colours and card")} />
        <Card>
          {[
            { id: "countdown", label: t("لون الساعة", "Clock colour") },
            { id: "text", label: t("لون النص", "Text colour") },
            { id: "next", label: t("لون الصلاة القادمة", "Next prayer colour") },
          ].map((item) => {
            const current = config.elements[item.id]?.color ?? C.ink;
            return (
              <Row key={item.id} label={item.label}>
                <View style={styles.swatches}>
                  {WIDGET_PALETTE.map((hex, index) => (
                    <Pressable
                      key={hex}
                      accessibilityLabel={WIDGET_PALETTE_NAMES[index]}
                      onPress={() => patchElement(item.id, { color: hex })}
                      style={[
                        styles.swatch,
                        { backgroundColor: hex },
                        current.toUpperCase() === hex && styles.swatchOn,
                      ]}
                    />
                  ))}
                </View>
              </Row>
            );
          })}
          <Row label={t("خلفية الكارت", "Card background")}>
            <Switch
              value={config.background.mode !== "none"}
              onValueChange={(on) =>
                setConfig((current) => ({
                  ...current,
                  background: { ...current.background, mode: on ? "color" : "none" },
                }))
              }
              trackColor={{ false: "#22303F", true: "rgba(37,224,196,0.55)" }}
              thumbColor={config.background.mode !== "none" ? C.accent : "#7E96A8"}
            />
          </Row>
          <Row label={t("استدارة الحواف", "Corner radius")}>
            <RadiusSlider
              value={config.background.radius}
              onChange={(radius) =>
                setConfig((current) => ({ ...current, background: { ...current.background, radius } }))
              }
            />
          </Row>
        </Card>

        <Section title={t("المواقيت", "Times")} />
        <Card>
          <Row label={t("الهيئة", "Calculation method")}>
            <Picker
              value={PRAYER_METHODS.find((item) => item.id === prayerSettings?.methodId)?.ar ?? PRAYER_METHODS[0].ar}
              options={PRAYER_METHODS.map((item) => item.ar)}
              onChange={(label) => {
                const method = PRAYER_METHODS.find((item) => item.ar === label);
                if (method) void updatePrayerSettings({ methodId: method.id });
              }}
              width={186}
            />
          </Row>
          <Row label={t("المذهب", "Madhhab")}>
            <Picker
              value={MADHHABS.find((item) => item.id === (prayerSettings?.madhhab ?? "shafi"))?.ar ?? MADHHABS[0].ar}
              options={MADHHABS.map((item) => item.ar)}
              onChange={(label) => {
                const madhhab = MADHHABS.find((item) => item.ar === label);
                if (madhhab) void updatePrayerSettings({ madhhab: madhhab.id });
              }}
              width={130}
            />
          </Row>
          <Row label={t("ضبط التاريخ الهجري", "Hijri adjustment")}>
            <View style={styles.stepper}>
              <Pressable
                style={styles.stepButton}
                onPress={() =>
                  void updatePrayerSettings({
                    hijriAdjustmentDays: Math.max(-2, (prayerSettings?.hijriAdjustmentDays ?? 0) - 1),
                  })
                }
              >
                <Text style={styles.stepText}>−</Text>
              </Pressable>
              <Text style={styles.stepValue}>{prayerSettings?.hijriAdjustmentDays ?? 0}</Text>
              <Pressable
                style={styles.stepButton}
                onPress={() =>
                  void updatePrayerSettings({
                    hijriAdjustmentDays: Math.min(2, (prayerSettings?.hijriAdjustmentDays ?? 0) + 1),
                  })
                }
              >
                <Text style={styles.stepText}>+</Text>
              </Pressable>
            </View>
          </Row>
          <Pressable
            style={styles.locateRow}
            onPress={() => void updatePrayerSettings({ preferGps: true })}
          >
            <Text style={styles.locateText}>{t("تحديد موقعي وتحديث البيانات", "Use my location and refresh")}</Text>
          </Pressable>
        </Card>

        {toast ? <Text style={styles.toast}>{toast}</Text> : null}
      </ScrollView>

      <View style={styles.bar}>
        <Pressable style={[styles.button, styles.buttonPrimary]} onPress={() => void addWidget()}>
          <Text style={[styles.buttonText, styles.buttonPrimaryText]}>{t("إضافة الويدجت للشاشة", "Add widget")}</Text>
        </Pressable>
        <Pressable
          style={[styles.button, styles.buttonOutline, busy && styles.buttonDisabled]}
          disabled={busy}
          onPress={() => void save()}
        >
          <Text style={[styles.buttonText, styles.buttonOutlineText]}>{t("حفظ وتطبيق", "Save and apply")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  scroll: { paddingHorizontal: 14, paddingTop: 8, paddingBottom: 96 },
  title: { color: C.ink, fontSize: 17, fontWeight: "800", textAlign: "right", marginBottom: 10 },
  previewCard: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    marginBottom: 6,
    alignSelf: "stretch",
  },
  previewTop: { fontSize: 11, fontWeight: "700", textAlign: "center" },
  previewMid: { height: 96, justifyContent: "center", alignItems: "center" },
  previewCount: { fontSize: 54, fontWeight: "800", letterSpacing: -2 },
  previewName: { fontSize: 26, fontWeight: "700", marginTop: -14, textAlign: "center" },
  previewRow: { flexDirection: "row-reverse", justifyContent: "space-between", marginTop: 4 },
  previewCell: { alignItems: "center", flex: 1 },
  previewCellName: { fontSize: 9.5, fontWeight: "700" },
  previewCellTime: { fontSize: 10, fontWeight: "800", marginTop: 3, overflow: "hidden" },
  sectionTitle: { color: C.accent, fontSize: 11.5, fontWeight: "800", textAlign: "right", marginTop: 16, marginBottom: 7 },
  card: { backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: "rgba(255,255,255,0.05)", overflow: "hidden" },
  rowWrap: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "rgba(255,255,255,0.06)" },
  row: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", paddingVertical: 12, paddingHorizontal: 14 },
  rowLabel: { color: C.ink, fontSize: 13.5, fontWeight: "800" },
  rowNote: { color: C.muted, fontSize: 10, fontWeight: "600", textAlign: "right", paddingHorizontal: 14, paddingBottom: 10, marginTop: -4, lineHeight: 16 },
  picker: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 12,
    paddingVertical: 7,
    paddingHorizontal: 11,
  },
  pickerValue: { color: C.accent, fontSize: 11.5, fontWeight: "800", textAlign: "right", flexShrink: 1 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(2,6,14,0.72)", justifyContent: "center", paddingHorizontal: 28 },
  modalCard: { backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.border, overflow: "hidden" },
  modalItem: { paddingVertical: 13, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "rgba(255,255,255,0.06)" },
  modalItemText: { color: C.ink, fontSize: 13.5, fontWeight: "700", textAlign: "right" },
  swatches: { flexDirection: "row-reverse", alignItems: "center", gap: 7 },
  swatch: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: "rgba(255,255,255,0.18)" },
  swatchOn: { borderWidth: 2, borderColor: C.accent },
  sliderTrack: { width: 168, height: 22, justifyContent: "center" },
  sliderFill: { position: "absolute", left: 0, height: 4, borderRadius: 3, backgroundColor: C.accent },
  sliderKnob: { position: "absolute", width: 16, height: 16, borderRadius: 8, backgroundColor: C.accent },
  stepper: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  stepButton: { width: 30, height: 30, borderRadius: 10, backgroundColor: C.panel, borderWidth: 1, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  stepText: { color: C.accent, fontSize: 16, fontWeight: "800" },
  stepValue: { color: C.ink, fontSize: 13, fontWeight: "800", minWidth: 18, textAlign: "center" },
  locateRow: { paddingVertical: 14, alignItems: "center", backgroundColor: "rgba(37,224,196,0.06)" },
  locateText: { color: C.accent, fontSize: 12.5, fontWeight: "800" },
  toast: { color: C.accent, fontSize: 12, fontWeight: "700", textAlign: "center", marginTop: 14 },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row-reverse", gap: 10, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 16, backgroundColor: "rgba(5,11,24,0.96)", borderTopWidth: 1, borderTopColor: "rgba(37,224,196,0.12)" },
  button: { flex: 1, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  buttonPrimary: { backgroundColor: C.accent, flex: 1.15 },
  buttonOutline: { borderWidth: 1, borderColor: "rgba(37,224,196,0.55)", backgroundColor: "rgba(37,224,196,0.07)" },
  buttonDisabled: { opacity: 0.55 },
  buttonText: { fontSize: 12.5, fontWeight: "800" },
  buttonPrimaryText: { color: "#04211D" },
  buttonOutlineText: { color: C.accent },
});
