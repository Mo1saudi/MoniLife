import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { renderPrayerWidgetPreview } from "@/modules/prayer-widget";
import {
  DEFAULT_PRAYER_WIDGET,
  WIDGET_DISPLAY_KEYS,
  WIDGET_FONTS,
  WIDGET_OPTION_DEFS,
  WIDGET_PALETTE,
  WIDGET_PALETTE_NAMES,
  buildWidgetContentFromSettings,
  loadPrayerWidgetConfig,
  normalizePrayerWidget,
  pinPrayerWidget,
  pushPrayerWidgetConfig,
  type PrayerWidgetContent,
  type PrayerWidgetJson,
} from "@/lib/prayer-widget";
import { PRAYER_PLACES, findPrayerPlace } from "@/lib/prayer-location";
import { PRAYER_LABELS, type PrayerKey } from "@/lib/prayer-times";
import { loadPrayerSettings, savePrayerSettings } from "@/lib/prayer-settings";

const C = {
  bg: "#050B18",
  card: "#0A1D32",
  panel: "#0D2033",
  accent: "#25E0C4",
  ink: "#EAF7F8",
  muted: "#7E96A8",
  border: "rgba(37,224,196,0.22)",
  gold: "#F2C14E",
};

type Props = {
  scope: string;
  isArabic?: boolean;
  onSaved?: (config: PrayerWidgetJson) => void;
};

/** The three preview shapes: a 4×2, a 4×3 and a 4×4 cell. The real size is set by dragging on the home screen. */
const SIZES = [
  { ar: "صغير", w: 280, h: 130 },
  { ar: "متوسط", w: 280, h: 196 },
  { ar: "كبير", w: 280, h: 262 },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <View style={styles.rowValue}>{children}</View>
    </View>
  );
}

export function PrayerWidgetSettings({ scope, onSaved }: Props) {
  const [config, setConfig] = useState<PrayerWidgetJson>(DEFAULT_PRAYER_WIDGET);
  const [content, setContent] = useState<PrayerWidgetContent | null>(null);
  const [size, setSize] = useState(1);
  const [realSize, setRealSize] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [previewCountdown, setPreviewCountdown] = useState<{ x: number; baseline: number; sizePx: number; color: number; width: number; height: number; endAt: number } | null>(null);
  const [previewWidth, setPreviewWidth] = useState(0);
  const [nowTick, setNowTick] = useState(Date.now());
  const [cityLabel, setCityLabel] = useState("");
  const [cityOpen, setCityOpen] = useState(false);
  const [pinning, setPinning] = useState(false);
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const configRef = useRef(config);
  configRef.current = config;

  const reloadContent = useCallback(async () => {
    const built = await buildWidgetContentFromSettings(scope);
    if (built) {
      setContent(built.content);
      setCityLabel(built.cityLabel);
    }
  }, [scope]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const saved = await loadPrayerWidgetConfig(scope);
      if (!alive) return;
      setConfig(saved);
      await reloadContent();
    })();
    return () => {
      alive = false;
    };
  }, [scope, reloadContent]);

  // العدّاد في المعاينة بيتحرك كل ثانية بنفس الصيغة اللي Chronometer بيرسمها في الويدجت
  // (ساعات:دقايق:ثواني، والساعات من غير صفر على الشمال)، عشان الشكل اللي بيتشاف هو اللي هيظهر.
  useEffect(() => {
    if (!previewCountdown?.endAt) return;
    const timer = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [previewCountdown?.endAt]);

  const previewCountdownText = (() => {
    if (!previewCountdown?.endAt) return "";
    const remaining = Math.max(0, previewCountdown.endAt - nowTick);
    const total = Math.floor(remaining / 1000);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    const pad = (value: number) => String(value).padStart(2, "0");
    return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
  })();

  // The preview is the real renderer's bitmap, so it cannot drift from the home screen.
  useEffect(() => {
    let alive = true;
    const run = async () => {
      const shape = SIZES[size];
      const shot = await renderPrayerWidgetPreview({ ...config, content: content ?? config.content }, shape.w, shape.h);
      if (alive) {
        setPreview(shot?.uri ?? null);
        setPreviewCountdown(shot?.countdown ?? null);
      }
    };
    run();
    return () => {
      alive = false;
    };
  }, [config, content, size]);

  // Every change is saved and pushed to the widget right away, so the home screen follows along.
  const apply = useCallback((next: PrayerWidgetJson) => {
    const clean = normalizePrayerWidget(next);
    setConfig(clean);
    if (pushTimer.current) clearTimeout(pushTimer.current);
    pushTimer.current = setTimeout(() => {
      pushPrayerWidgetConfig(scope, { ...clean, content: content ?? clean.content }).then(() => onSaved?.(clean));
    }, 250);
  }, [scope, content, onSaved]);

  const patch = useCallback((updater: (draft: PrayerWidgetJson) => PrayerWidgetJson) => {
    apply(updater(configRef.current));
  }, [apply]);

  const setOption = (id: string, value: boolean) => {
    patch((draft) => ({ ...draft, options: { ...draft.options, [id]: value } }));
  };

  const setClockColor = (color: string) => {
    patch((draft) => ({
      ...draft,
      elements: {
        ...draft.elements,
        clock: { ...(draft.elements.clock ?? draft.elements.countdown), color },
        countdown: { ...(draft.elements.countdown ?? draft.elements.clock), color },
        next: { ...draft.elements.next, color },
      },
    }));
  };

  const countdownStyle = config.elements.countdown ?? config.elements.clock ?? { color: C.accent, size: 58, font: "cairo", bold: true };
  const setCountdownSize = (size: number) => {
    patch((draft) => ({ ...draft, elements: { ...draft.elements, countdown: { ...(draft.elements.countdown ?? draft.elements.clock), size } } }));
  };
  const setCountdownColor = (color: string) => {
    patch((draft) => ({ ...draft, elements: { ...draft.elements, countdown: { ...(draft.elements.countdown ?? draft.elements.clock), color } } }));
  };
  const setCountdownFont = (font: string) => {
    patch((draft) => ({ ...draft, elements: { ...draft.elements, countdown: { ...(draft.elements.countdown ?? draft.elements.clock), font: font as never } } }));
  };

  const setDaySize = (size: number) => {
    patch((draft) => ({ ...draft, elements: { ...draft.elements, name: { ...draft.elements.name, size } } }));
  };

  const setDayFont = (font: string) => {
    patch((draft) => ({ ...draft, elements: { ...draft.elements, name: { ...draft.elements.name, font: font as never } } }));
  };

  const order = (config.layout.prayerOrder ?? [...WIDGET_DISPLAY_KEYS]) as PrayerKey[];
  const togglePrayer = (key: PrayerKey) => {
    patch((draft) => {
      const current = (draft.layout.prayerOrder ?? [...WIDGET_DISPLAY_KEYS]) as PrayerKey[];
      const next = current.includes(key)
        ? current.filter((item) => item !== key)
        : [...WIDGET_DISPLAY_KEYS].filter((item) => current.includes(item) || item === key);
      return { ...draft, layout: { ...draft.layout, prayerOrder: next } };
    });
  };

  const pickCity = async (placeId: string) => {
    setCityOpen(false);
    const settings = await loadPrayerSettings(scope);
    await savePrayerSettings(scope, { ...settings, placeId, preferGps: false });
    const built = await buildWidgetContentFromSettings(scope);
    if (!built) return;
    setContent(built.content);
    setCityLabel(built.cityLabel);
    const next = { ...configRef.current, content: built.content };
    setConfig(next);
    await pushPrayerWidgetConfig(scope, next);
  };

  const addToHome = async () => {
    setPinning(true);
    try {
      await pinPrayerWidget();
    } finally {
      setPinning(false);
    }
  };

  const shape = SIZES[size];
  const clockColor = config.elements.clock?.color ?? config.elements.countdown?.color ?? C.gold;
  const dayFont = config.elements.name?.font ?? "cairo";
  const daySize = config.elements.name?.size ?? 50;
  const currentPlace = useMemo(() => findPrayerPlace(null), []);

  return (
    <View style={styles.screen}>
      {/* The preview sits outside the scroll view, so it keeps following every choice while the
          controls scroll under it. */}
      <View style={styles.previewCard}>
        <View style={styles.previewHead}>
          <Text style={styles.previewTitle}>معاينة حقيقية</Text>
          <Pressable onPress={() => setRealSize((on) => !on)} style={[styles.realSizeButton, realSize && styles.realSizeOn]}>
            <Text style={[styles.realSizeText, realSize && styles.realSizeTextOn]}>بالحجم الحقيقي</Text>
          </Pressable>
        </View>
        <View style={styles.previewBox} onLayout={(event) => setPreviewWidth(event.nativeEvent.layout.width)}>
          {preview ? (
            <>
            <Image
              source={{ uri: preview }}
              style={[styles.previewImage, { aspectRatio: shape.w / shape.h }, realSize && { width: shape.w, alignSelf: "center" }]}
              resizeMode="contain"
            />
            {previewCountdown && previewWidth > 0 ? (
              <Text
                pointerEvents="none"
                style={{
                  position: "absolute",
                  left: (previewCountdown.x / previewCountdown.width) * Math.min(previewWidth, realSize ? shape.w : previewWidth),
                  top: (previewCountdown.baseline / previewCountdown.height) * (Math.min(previewWidth, realSize ? shape.w : previewWidth) * (shape.h / shape.w)) - (previewCountdown.sizePx / previewCountdown.height) * (Math.min(previewWidth, realSize ? shape.w : previewWidth) * (shape.h / shape.w)),
                  fontSize: (previewCountdown.sizePx / previewCountdown.width) * Math.min(previewWidth, realSize ? shape.w : previewWidth),
                  color: `#${(previewCountdown.color & 0xffffff).toString(16).padStart(6, "0")}`,
                  fontWeight: "700",
                  includeFontPadding: false,
                }}
              >
                {previewCountdownText}
              </Text>
            ) : null}
            </>
          ) : (
            <View style={[styles.previewImage, { aspectRatio: shape.w / shape.h }, styles.previewEmpty]}>
              <ActivityIndicator color={C.accent} />
            </View>
          )}
        </View>
        <Text style={styles.previewHint}>كل تغيير بيظهر هنا فورًا وبيوصل للشاشة الرئيسية لوحده، مفيش حفظ</Text>
      </View>
      {/* من غير flex:1 القايمة بتاخد طول محتواها فبتخرج برا الشاشة ومبتتمررش — ده اللي كان بيمنع الوصول لآخر الإعدادات. */}
      <ScrollView style={styles.scrollArea} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

      <Section title="الحجم">
        <View style={styles.segment}>
          {SIZES.map((item, index) => (
            <Pressable key={item.ar} onPress={() => setSize(index)} style={[styles.segmentItem, index === size && styles.segmentOn]}>
              <Text style={[styles.segmentText, index === size && styles.segmentTextOn]}>{item.ar}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.hint}>الحجم النهائي بتحدده من الشاشة الرئيسية بالسحب</Text>
      </Section>

      <Section title="المظهر">
        <View style={styles.segment}>
          {[
            { id: "dark", ar: "غامق" },
            { id: "light", ar: "فاتح" },
          ].map((item) => (
            <Pressable
              key={item.id}
              onPress={() => patch((draft) => ({ ...draft, theme: item.id as never }))}
              style={[styles.segmentItem, config.theme === item.id && styles.segmentOn]}
            >
              <Text style={[styles.segmentText, config.theme === item.id && styles.segmentTextOn]}>{item.ar}</Text>
            </Pressable>
          ))}
        </View>
      </Section>

      <Section title="لون الساعة">
        <View style={styles.swatches}>
          {WIDGET_PALETTE.map((color, index) => (
            <Pressable key={color} onPress={() => setClockColor(color)} style={styles.swatchWrap}>
              <View style={[styles.swatch, { backgroundColor: color }, clockColor.toLowerCase() === color.toLowerCase() && styles.swatchOn]} />
              <Text style={styles.swatchName}>{WIDGET_PALETTE_NAMES[index]}</Text>
            </Pressable>
          ))}
        </View>
      </Section>

      <Section title="اسم اليوم: الخط والحجم">
        <View style={styles.chips}>
          {WIDGET_FONTS.map((font) => (
            <Pressable key={font.id} onPress={() => setDayFont(font.id)} style={[styles.chip, dayFont === font.id && styles.chipOn]}>
              <Text style={[styles.chipText, dayFont === font.id && styles.chipTextOn]}>{font.ar}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.hint}>حجم اسم اليوم</Text>
        <View style={styles.segment}>
          {[
            { ar: "صغير", value: 36 },
            { ar: "متوسط", value: 50 },
            { ar: "كبير", value: 64 },
          ].map((item) => (
            <Pressable key={item.ar} onPress={() => setDaySize(item.value)} style={[styles.segmentItem, daySize === item.value && styles.segmentOn]}>
              <Text style={[styles.segmentText, daySize === item.value && styles.segmentTextOn]}>{item.ar}</Text>
            </Pressable>
          ))}
        </View>
      </Section>

      <Section title="العدّاد">
        <Row label="عدّاد بالثواني (ساعة:دقيقة:ثانية)">
          <Switch
            value={config.options.showSeconds ?? false}
            onValueChange={(value) => setOption("showSeconds", value)}
            trackColor={{ false: "#1B2E44", true: "rgba(37,224,196,0.45)" }}
            thumbColor={config.options.showSeconds ? C.accent : "#6B7F94"}
          />
        </Row>
        <Text style={styles.rowLabelFull}>حجم العدّاد</Text>
        <View style={styles.segment}>
          {[{ ar: "صغير", value: 40 }, { ar: "متوسط", value: 58 }, { ar: "كبير", value: 76 }].map((item) => (
            <Pressable key={item.ar} onPress={() => setCountdownSize(item.value)} style={[styles.segmentItem, countdownStyle.size === item.value && styles.segmentOn]}>
              <Text style={[styles.segmentText, countdownStyle.size === item.value && styles.segmentTextOn]}>{item.ar}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.rowLabelFull}>لون العدّاد</Text>
        <View style={styles.swatches}>
          {WIDGET_PALETTE.map((color, index) => (
            <Pressable key={color} onPress={() => setCountdownColor(color)} style={styles.swatchWrap} accessibilityLabel={WIDGET_PALETTE_NAMES[index]}>
              <View style={[styles.swatch, { backgroundColor: color }, countdownStyle.color.toLowerCase() === color.toLowerCase() && styles.swatchOn]} />
            </Pressable>
          ))}
        </View>
        <Text style={styles.rowLabelFull}>خط العدّاد</Text>
        <View style={styles.segment}>
          {[{ ar: "كايرو", value: "cairo" }, { ar: "أميري", value: "amiri" }, { ar: "رقّاص", value: "rakkas" }].map((item) => (
            <Pressable key={item.value} onPress={() => setCountdownFont(item.value)} style={[styles.segmentItem, countdownStyle.font === item.value && styles.segmentOn]}>
              <Text style={[styles.segmentText, countdownStyle.font === item.value && styles.segmentTextOn]}>{item.ar}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.hint}>العدّاد بيعدّ بنفسه على الشاشة الرئيسية من غير ما التطبيق يفتح. لو التليفون مش بيعرضه متحرك، بيفضل ثابت على آخر وقت معروف.</Text>
      </Section>

      <Section title="عناصر الويدجت">
        {WIDGET_OPTION_DEFS.map((option) => (
          <Row key={option.id} label={option.ar}>
            <Switch
              value={config.options[option.id] ?? option.fallback}
              onValueChange={(value) => setOption(option.id, value)}
              trackColor={{ false: "#1B2E44", true: "rgba(37,224,196,0.45)" }}
              thumbColor={config.options[option.id] ?? option.fallback ? C.accent : "#6B7F94"}
            />
          </Row>
        ))}
      </Section>

      <Section title="الصلوات">
        {WIDGET_DISPLAY_KEYS.map((key) => {
          const shown = order.includes(key);
          return (
            <View key={key} style={styles.prayerRow}>
              <Switch
                value={shown}
                onValueChange={() => togglePrayer(key)}
                trackColor={{ false: "#1B2E44", true: "rgba(37,224,196,0.45)" }}
                thumbColor={shown ? C.accent : "#6B7F94"}
              />
              <Text style={styles.prayerName}>{PRAYER_LABELS[key].ar}</Text>
              <Text style={styles.prayerFixed}>{shown ? "ظاهر" : "مخفي"}</Text>
            </View>
          );
        })}
        <Text style={styles.hint}>الترتيب ثابت: الفجر ← الشروق ← الظهر ← العصر ← المغرب ← العشا، والجاي بيتظلل لوحده. الشروق بيتعرض زي الصلاة بس الويدجت مش بيعدّه صلاة جاية.</Text>
      </Section>

      <Section title="المدينة">
        <Pressable onPress={() => setCityOpen(true)} style={styles.cityBtn}>
          <MaterialIcons name="place" size={20} color={C.accent} />
          <Text style={styles.cityText}>{cityLabel || currentPlace?.ar || "اختار المدينة"}</Text>
          <MaterialIcons name="expand-more" size={22} color={C.muted} />
        </Pressable>
      </Section>

      <Pressable onPress={addToHome} style={styles.addButton} disabled={pinning}>
        <Text style={styles.addText}>{pinning ? "..." : "إضافة الويدجت للشاشة"}</Text>
      </Pressable>

      <Modal visible={cityOpen} transparent animationType="fade" onRequestClose={() => setCityOpen(false)}>
        <Pressable style={styles.modalBack} onPress={() => setCityOpen(false)}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>اختار المدينة</Text>
            <ScrollView style={styles.modalList}>
              {PRAYER_PLACES.map((place) => (
                <Pressable key={place.id} onPress={() => pickCity(place.id)} style={styles.modalRow}>
                  <Text style={[styles.modalRowText, place.ar === cityLabel && styles.modalRowOn]}>{place.ar}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  rowLabelFull: { color: C.ink, fontSize: 12.5, fontWeight: "800", textAlign: "right", marginTop: 6 },
  prayerFixed: { fontSize: 11, fontWeight: "800", color: "#7E96A8", minWidth: 44, textAlign: "left" },
  screen: { flex: 1, backgroundColor: C.bg },
  scrollArea: { flex: 1 },
  content: { padding: 20, paddingBottom: 48, gap: 16 },
  previewCard: { backgroundColor: C.card, borderRadius: 24, borderWidth: 1, borderColor: C.border, padding: 14, gap: 10, margin: 20, marginBottom: 0 },
  previewHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  previewTitle: { color: C.accent, fontSize: 15, fontWeight: "700" },
  previewNote: { color: C.muted, fontSize: 12 },
  previewBox: { borderRadius: 18, overflow: "hidden", backgroundColor: "#0B1B2B" },
  previewImage: { width: "100%" },
  realSizeButton: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: C.border },
  realSizeOn: { backgroundColor: C.accent, borderColor: C.accent },
  realSizeText: { color: C.muted, fontSize: 11, fontWeight: "700" },
  realSizeTextOn: { color: "#08182B" },
  previewHint: { color: C.muted, fontSize: 11, textAlign: "right" },
  previewEmpty: { alignItems: "center", justifyContent: "center" },
  section: { backgroundColor: C.panel, borderRadius: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.06)", padding: 14, gap: 10 },
  sectionTitle: { color: C.ink, fontSize: 15, fontWeight: "700", textAlign: "right" },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 4 },
  rowLabel: { color: C.ink, fontSize: 14 },
  rowValue: { flexDirection: "row", alignItems: "center" },
  segment: { flexDirection: "row", backgroundColor: "rgba(255,255,255,0.05)", borderRadius: 14, padding: 4, gap: 4 },
  segmentItem: { flex: 1, alignItems: "center", paddingVertical: 9, borderRadius: 11 },
  segmentOn: { backgroundColor: C.accent },
  segmentText: { color: C.muted, fontSize: 14, fontWeight: "600" },
  segmentTextOn: { color: "#05221F" },
  hint: { color: C.muted, fontSize: 12, textAlign: "right" },
  swatches: { flexDirection: "row", flexWrap: "wrap", gap: 14, justifyContent: "flex-end" },
  swatchWrap: { alignItems: "center", gap: 6 },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: "transparent" },
  swatchOn: { borderColor: C.accent },
  swatchName: { color: C.muted, fontSize: 11 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "flex-end" },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.06)" },
  chipOn: { backgroundColor: "rgba(37,224,196,0.18)", borderWidth: 1, borderColor: C.accent },
  chipText: { color: C.muted, fontSize: 13 },
  chipTextOn: { color: C.ink },
  prayerRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 2 },
  prayerName: { flex: 1, color: C.ink, fontSize: 14, textAlign: "right" },
  prayerArrows: { flexDirection: "row", gap: 2 },
  arrowBtn: { padding: 2 },
  cityBtn: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "rgba(255,255,255,0.05)", borderRadius: 14, paddingHorizontal: 12, paddingVertical: 12 },
  cityText: { flex: 1, color: C.ink, fontSize: 14, textAlign: "right" },
  addButton: { backgroundColor: C.accent, borderRadius: 18, paddingVertical: 15, alignItems: "center" },
  addText: { color: "#05221F", fontSize: 16, fontWeight: "800" },
  modalBack: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", padding: 24 },
  modalCard: { backgroundColor: C.panel, borderRadius: 20, padding: 16, maxHeight: "70%", gap: 10 },
  modalTitle: { color: C.ink, fontSize: 16, fontWeight: "700", textAlign: "right" },
  modalList: { maxHeight: 400 },
  modalRow: { paddingVertical: 12 },
  modalRowText: { color: C.ink, fontSize: 15, textAlign: "right" },
  modalRowOn: { color: C.accent, fontWeight: "700" },
});
