import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, G, Line, Path } from "react-native-svg";

import { OmniText as Text } from "@/components/omni-text";
import { D } from "@/lib/design-tokens";
import {
  BEADS_PER_ROUND,
  DEFAULT_WIRD,
  ROUNDS_PER_SET,
  TASBEEH_DHIKR,
  beadIndex,
  completedRounds,
  emptyDay,
  localDateKey,
  roundIndex,
  type TasbeehDay,
  type TasbeehDhikr,
  wirdLeft,
  wirdProgress,
} from "@/lib/tasbeeh";

const STORAGE_KEY = "omni-life:tasbeeh:v1";

const C = {
  canvas: D.bgDeep,
  panel: D.panel,
  ink: D.ink,
  muted: D.muted,
  accent: D.accent,
  gold: D.gold,
  border: "rgba(255,255,255,0.08)",
};

type Props = { visible: boolean; isArabic: boolean; onClose: () => void };

/** مسبحة حقيقية: 33 حبة على خيط، الحبة اللي عليها الدور ذهبية، واللي خلصت بلون التركواز. */
function Misbaha({ count, size }: { count: number; size: number }) {
  const center = size / 2;
  const radius = size * 0.40;
  const current = beadIndex(count);
  const beads = useMemo(
    () =>
      Array.from({ length: BEADS_PER_ROUND }, (_, index) => {
        const angle = (index / BEADS_PER_ROUND) * Math.PI * 2 - Math.PI / 2;
        return { index, x: center + Math.cos(angle) * radius, y: center + Math.sin(angle) * radius };
      }),
    [center, radius],
  );

  return (
    <Svg width={size} height={size}>
      <Circle cx={center} cy={center} r={radius} stroke="rgba(255,255,255,0.10)" strokeWidth={1} fill="none" />
      {beads.map((bead) => {
        const done = bead.index < current;
        const isCurrent = bead.index === current;
        return (
          <G key={bead.index}>
            {isCurrent ? <Circle cx={bead.x} cy={bead.y} r={size * 0.038} fill="rgba(242,193,78,0.22)" /> : null}
            <Circle
              cx={bead.x}
              cy={bead.y}
              r={isCurrent ? size * 0.026 : size * 0.021}
              fill={isCurrent ? C.gold : done ? C.accent : "rgba(126,150,168,0.35)"}
              stroke={isCurrent ? "rgba(242,193,78,0.55)" : "transparent"}
              strokeWidth={1}
            />
          </G>
        );
      })}
      {/* حبة الإمام والخيط */}
      <Line x1={center} y1={center + radius} x2={center} y2={center + radius + size * 0.09} stroke="rgba(242,193,78,0.55)" strokeWidth={1.5} />
      <Circle cx={center} cy={center + radius + size * 0.115} r={size * 0.028} fill={C.gold} />
      <Path
        d={`M ${center} ${center + radius + size * 0.15} q ${size * 0.05} ${size * 0.05} 0 ${size * 0.10} q ${-size * 0.05} ${size * 0.05} 0 ${size * 0.10}`}
        stroke="rgba(242,193,78,0.45)"
        strokeWidth={1.5}
        fill="none"
      />
    </Svg>
  );
}

export function TasbeehView({ visible, isArabic, onClose }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [day, setDay] = useState<TasbeehDay>(() => emptyDay());
  const [ready, setReady] = useState(false);
  const countPlayer = useRef<ReturnType<typeof createAudioPlayer> | null>(null);
  const roundPlayer = useRef<ReturnType<typeof createAudioPlayer> | null>(null);

  useEffect(() => {
    if (!visible) return;
    setReady(false);
    void AsyncStorage.getItem(STORAGE_KEY).then((raw) => {
      const today = localDateKey();
      if (!raw) {
        setDay(emptyDay());
        setReady(true);
        return;
      }
      try {
        const parsed = JSON.parse(raw) as TasbeehDay;
        setDay(parsed.date === today ? { ...emptyDay(), ...parsed } : { ...emptyDay(), wird: parsed.wird || DEFAULT_WIRD });
      } catch {
        setDay(emptyDay());
      }
      setReady(true);
    });
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const click = createAudioPlayer(require("@/assets/audio/tasbeeh_count.wav"));
    const round = createAudioPlayer(require("@/assets/audio/tasbeeh_round.wav"));
    countPlayer.current = click;
    roundPlayer.current = round;
    return () => {
      countPlayer.current = null;
      roundPlayer.current = null;
      try {
        click.remove();
        round.remove();
      } catch {
        // اللاعب اتقفل خلاص.
      }
    };
  }, [visible]);

  const play = useCallback((player: ReturnType<typeof createAudioPlayer> | null) => {
    if (!player) return;
    try {
      player.seekTo(0);
      player.play();
    } catch {
      // صوت مش متاح دلوقتي: العدّ بيكمل عادي.
    }
  }, []);

  const persist = useCallback((next: TasbeehDay) => {
    setDay(next);
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => null);
  }, []);

  const tap = useCallback(() => {
    setDay((current) => {
      const nextCount = current.count + 1;
      const finishedRound = nextCount % BEADS_PER_ROUND === 0;
      play(finishedRound ? roundPlayer.current : countPlayer.current);
      void Haptics.impactAsync(finishedRound ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => null);
      const next: TasbeehDay = { ...current, count: nextCount, startedAt: current.startedAt ?? Date.now() };
      void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => null);
      return next;
    });
  }, [play]);

  const reset = useCallback(() => {
    persist({ ...day, count: 0, startedAt: null });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => null);
  }, [day, persist]);

  const setDhikr = useCallback(
    (dhikr: TasbeehDhikr) => {
      persist({ ...day, dhikr });
      void Haptics.selectionAsync().catch(() => null);
    },
    [day, persist],
  );

  const current = beadIndex(day.count);
  const round = roundIndex(day.count);
  const rounds = completedRounds(day.count);
  const progress = wirdProgress(day.count, day.wird);
  const dhikr = TASBEEH_DHIKR.find((item) => item.id === day.dhikr) ?? TASBEEH_DHIKR[0];

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.page}>
        <View style={styles.header}>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("إغلاق", "Close")} hitSlop={8} style={styles.iconButton}>
            <Text style={{ color: C.ink, fontSize: 18, fontWeight: "800" }}>{isArabic ? "←" : "→"}</Text>
          </Pressable>
          <Text style={{ color: C.ink, fontSize: 17, fontWeight: "800", flex: 1, textAlign: "right" }}>{t("المسبحة", "Tasbeeh")}</Text>
          <Pressable onPress={reset} accessibilityRole="button" accessibilityLabel={t("تصفير", "Reset")} hitSlop={8} style={styles.iconButton}>
            <Text style={{ color: C.muted, fontSize: 12, fontWeight: "800" }}>{t("تصفير", "Reset")}</Text>
          </Pressable>
        </View>

        <View style={{ flexDirection: "row-reverse", gap: 8, paddingHorizontal: 16 }}>
          {TASBEEH_DHIKR.map((item) => {
            const active = item.id === day.dhikr;
            return (
              <Pressable
                key={item.id}
                onPress={() => setDhikr(item.id)}
                style={[styles.chip, { borderColor: active ? C.gold : C.border, backgroundColor: active ? "rgba(242,193,78,0.12)" : "transparent" }]}
              >
                <Text style={{ color: active ? C.gold : C.muted, fontSize: 12, fontWeight: "800" }}>{isArabic ? item.ar : item.en}</Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable style={styles.tapArea} onPress={tap} accessibilityRole="button" accessibilityLabel={t("عدّ تسبيحة", "Count a tasbeeh")}>
          <Text style={{ color: C.ink, fontSize: 24, fontWeight: "800", textAlign: "center" }}>{isArabic ? dhikr.ar : dhikr.en}</Text>
          <Misbaha count={day.count} size={300} />
          <Pressable
            onPress={tap}
            accessibilityRole="button"
            accessibilityLabel={t("الرقم — دوس عشان تعد", "The number — tap to count")}
            style={({ pressed }) => [styles.counterButton, pressed && styles.counterPressed]}
          >
            <Text style={{ color: C.ink, fontSize: 56, fontWeight: "800", lineHeight: 64 }}>{day.count}</Text>
          </Pressable>
          <Text style={{ color: C.muted, fontSize: 13, fontWeight: "700" }}>
            {t(`الدورة ${round + 1} من ${ROUNDS_PER_SET} · الحبة ${current + 1} من ${BEADS_PER_ROUND}`, `Round ${round + 1} of ${ROUNDS_PER_SET} · bead ${current + 1} of ${BEADS_PER_ROUND}`)}
          </Text>
          <Text style={{ color: "rgba(126,150,168,0.7)", fontSize: 12 }}>{t("دوس في أي حاجة على الشاشة عشان تعد", "Tap anywhere to count")}</Text>
        </Pressable>

        <View style={styles.footer}>
          <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ color: C.muted, fontSize: 12, fontWeight: "700" }}>{t(`الورد ${day.count} من ${day.wird}`, `Wird ${day.count} of ${day.wird}`)}</Text>
            <Text style={{ color: C.accent, fontSize: 12, fontWeight: "800" }}>
              {wirdLeft(day.count, day.wird) > 0
                ? t(`فاضل ${wirdLeft(day.count, day.wird)} على الورد · ${rounds} دورات كاملة`, `${wirdLeft(day.count, day.wird)} to go · ${rounds} full rounds`)
                : t("خلصت ورد النهاردة", "Today's wird is done")}
            </Text>
          </View>
          <View style={styles.barTrack}>
            <View style={[styles.barFill, { width: `${Math.round(progress * 100)}%` }]} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.canvas },
  header: { flexDirection: "row-reverse", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingTop: 54, paddingBottom: 10 },
  iconButton: { minWidth: 44, minHeight: 34, borderRadius: 12, borderWidth: 1, borderColor: C.border, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  chip: { flex: 1, borderRadius: 12, borderWidth: 1, paddingVertical: 9, alignItems: "center" },
  counterButton: { minWidth: 132, marginTop: 16, paddingHorizontal: 18, paddingVertical: 4, borderRadius: 20, borderWidth: 1, borderColor: "rgba(45,212,191,0.22)", backgroundColor: "rgba(45,212,191,0.06)", alignItems: "center" },
  counterPressed: { transform: [{ scale: 1.05 }], backgroundColor: "rgba(45,212,191,0.14)" },
  tapArea: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10 },
  footer: { paddingHorizontal: 16, paddingBottom: 34, gap: 10 },
  barTrack: { height: 8, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.08)", overflow: "hidden" },
  barFill: { height: 8, borderRadius: 999, backgroundColor: C.accent },
});
