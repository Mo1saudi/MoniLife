import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useMemo, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { ToolScreen, toolStyles as S } from "@/components/tool-screen";
import { buildKhatmaPlan, khatmaProgress, khatmaSummaryAr, TOTAL_QURAN_PAGES } from "@/lib/khatma-plan";
import { D } from "@/lib/design-tokens";

const KEY = (scope: string) => `omni-life:khatma:v1:${scope}`;
const DAILY_OPTIONS = [4, 8, 10, 20, 30];

type Stored = { startDate: string; dailyPages: number; readPages: number };

const todayIso = () => new Date().toISOString().slice(0, 10);

export function KhatmaView({ visible, isArabic, scope, onClose }: { visible: boolean; isArabic: boolean; scope: string; onClose: () => void }) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [stored, setStored] = useState<Stored>({ startDate: todayIso(), dailyPages: 20, readPages: 0 });
  const [readText, setReadText] = useState("");

  useEffect(() => {
    if (!visible) return;
    void AsyncStorage.getItem(KEY(scope)).then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as Stored;
        const next = {
          startDate: parsed.startDate || todayIso(),
          dailyPages: Number(parsed.dailyPages) > 0 ? Number(parsed.dailyPages) : 20,
          readPages: Number(parsed.readPages) > 0 ? Number(parsed.readPages) : 0,
        };
        setStored(next);
        setReadText(next.readPages ? String(next.readPages) : "");
      } catch {
        // تخزين بايظ: بنبدأ ختمة جديدة.
      }
    });
  }, [scope, visible]);

  const persist = (next: Stored) => {
    setStored(next);
    void AsyncStorage.setItem(KEY(scope), JSON.stringify(next)).catch(() => null);
  };

  const plan = useMemo(() => buildKhatmaPlan(stored.startDate, stored.dailyPages), [stored]);
  const progress = useMemo(() => khatmaProgress(plan, stored.readPages, todayIso()), [plan, stored.readPages]);

  return (
    <ToolScreen
      visible={visible}
      isArabic={isArabic}
      title={t("ختمة القرآن", "Quran khatma")}
      subtitle={t("حدد كل يوم كام صفحة، وسجّل اللي قرأته — وإحنا نحسب الباقي.", "Pick pages per day, log what you read, and the app tracks the rest.")}
      onClose={onClose}
    >
      <View style={S.card}>
        <Text style={S.label}>{t("صفحات في اليوم", "Pages per day")}</Text>
        <View style={[S.row, { flexWrap: "wrap" }]}>
          {DAILY_OPTIONS.map((option) => (
            <Pressable
              key={option}
              onPress={() => persist({ ...stored, dailyPages: option, startDate: stored.readPages > 0 ? stored.startDate : todayIso() })}
              style={[S.chip, stored.dailyPages === option && S.chipActive]}
            >
              <Text style={[S.chipText, stored.dailyPages === option && S.chipTextActive]}>{option}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={S.card}>
        <Text style={S.label}>{t("قرأت كام صفحة لحد دلوقتي", "Pages read so far")}</Text>
        <TextInput
          value={readText}
          onChangeText={(value) => {
            setReadText(value);
            const parsed = Number(value.replace(/[^\d]/g, ""));
            persist({ ...stored, readPages: Number.isFinite(parsed) ? Math.min(TOTAL_QURAN_PAGES, parsed) : 0 });
          }}
          keyboardType="number-pad"
          placeholder="0"
          placeholderTextColor={D.mutedDeep}
          style={[S.input, { textAlign: isArabic ? "right" : "left" }]}
        />
        <View style={{ height: 10, borderRadius: 999, backgroundColor: "#0A1A2C", overflow: "hidden" }}>
          <View style={{ width: `${Math.min(100, progress.percent)}%`, height: "100%", backgroundColor: D.accent }} />
        </View>
        <Text style={S.value}>{progress.percent}%</Text>
        <Text style={S.hint}>
          {t(`${progress.readPages} من ${TOTAL_QURAN_PAGES} صفحة · فاضل ${progress.remainingPages}`, `${progress.readPages} of ${TOTAL_QURAN_PAGES} · ${progress.remainingPages} left`)}
        </Text>
        <Text style={S.hint}>{khatmaSummaryAr(progress, stored.dailyPages)}</Text>
      </View>

      <View style={S.card}>
        <Text style={S.label}>{t("الهدف النهاردة", "Today's target")}</Text>
        <Text style={S.value}>{t(`${Math.min(stored.dailyPages, progress.remainingPages)} صفحة`, `${Math.min(stored.dailyPages, progress.remainingPages)} pages`)}</Text>
        <Text style={S.hint}>{t(`هتخلص في ${progress.daysNeeded} يوم.`, `Done in ${progress.daysNeeded} days.`)}</Text>
        <Pressable onPress={() => { setReadText(""); persist({ ...stored, readPages: 0, startDate: todayIso() }); }} style={S.ghost}>
          <Text style={S.ghostText}>{t("ابدأ ختمة جديدة من الأول", "Start a new khatma")}</Text>
        </Pressable>
      </View>
    </ToolScreen>
  );
}
