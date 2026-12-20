import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useMemo, useState } from "react";
import { TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { ToolScreen, toolStyles as S } from "@/components/tool-screen";
import { calculateZakat, EMPTY_ZAKAT_INPUT, GOLD_NISAB_GRAMS, SILVER_NISAB_GRAMS, zakatSummaryAr, type ZakatInput } from "@/lib/zakat";
import { D } from "@/lib/design-tokens";

const KEY = (scope: string) => `omni-life:zakat:v1:${scope}`;

const money = (value: number) => `${value.toLocaleString("ar-EG-u-nu-latn", { maximumFractionDigits: 2 })} ج.م`;

type Field = { key: keyof ZakatInput; ar: string; hint?: string };

const FIELDS: Field[] = [
  { key: "cash", ar: "فلوس سائلة (كاش + بنك)" },
  { key: "goldGrams", ar: "ذهب بالجرام" },
  { key: "goldPricePerGram", ar: "سعر جرام الذهب النهاردة", hint: `النصاب ${GOLD_NISAB_GRAMS} جرام ذهب` },
  { key: "silverGrams", ar: "فضة بالجرام" },
  { key: "silverPricePerGram", ar: "سعر جرام الفضة النهاردة", hint: `النصاب ${SILVER_NISAB_GRAMS} جرام فضة` },
  { key: "investments", ar: "أسهم أو استثمارات" },
  { key: "debts", ar: "فلوس عليك (تتشال)" },
];

export function ZakatView({ visible, isArabic, scope, onClose }: { visible: boolean; isArabic: boolean; scope: string; onClose: () => void }) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [text, setText] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!visible) return;
    void AsyncStorage.getItem(KEY(scope)).then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as Record<string, number>;
        const next: Record<string, string> = {};
        for (const field of FIELDS) {
          const value = parsed[field.key];
          if (Number.isFinite(value) && (value as number) > 0) next[field.key] = String(value);
        }
        setText(next);
      } catch {
        // مدخلات قديمة بايظة: بنبدأ من جديد بدل ما الشاشة تقع.
      }
    });
  }, [scope, visible]);

  const input = useMemo<ZakatInput>(() => {
    const next: ZakatInput = { ...EMPTY_ZAKAT_INPUT };
    for (const field of FIELDS) {
      const parsed = Number((text[field.key] ?? "").replace(/[^\d.]/g, ""));
      next[field.key] = Number.isFinite(parsed) ? parsed : 0;
    }
    return next;
  }, [text]);

  const result = useMemo(() => calculateZakat(input), [input]);

  const update = (key: keyof ZakatInput, value: string) => {
    const next = { ...text, [key]: value };
    setText(next);
    const stored: Record<string, number> = {};
    for (const field of FIELDS) {
      const parsed = Number((next[field.key] ?? "").replace(/[^\d.]/g, ""));
      stored[field.key] = Number.isFinite(parsed) ? parsed : 0;
    }
    void AsyncStorage.setItem(KEY(scope), JSON.stringify(stored)).catch(() => null);
  };

  return (
    <ToolScreen
      visible={visible}
      isArabic={isArabic}
      title={t("حاسبة الزكاة", "Zakat calculator")}
      subtitle={t("احسب اللي عليك في خطوتين — 2.5٪ على صافي اللي معاك.", "Work out your zakat: 2.5% of net wealth above the nisab.")}
      onClose={onClose}
    >
      {FIELDS.map((field) => (
        <View key={field.key} style={S.card}>
          <Text style={S.label}>{t(field.ar, field.key)}</Text>
          <TextInput
            value={text[field.key] ?? ""}
            onChangeText={(value) => update(field.key, value)}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={D.mutedDeep}
            style={[S.input, { textAlign: isArabic ? "right" : "left" }]}
          />
          {field.hint ? <Text style={S.hint}>{t(field.hint, field.hint)}</Text> : null}
        </View>
      ))}

      <View style={[S.card, { borderColor: result.reachedNisab ? "rgba(45,212,191,0.45)" : "rgba(255,255,255,0.08)" }]}>
        <Text style={S.label}>{t("النتيجة", "Result")}</Text>
        <Text style={[S.value, { color: result.reachedNisab ? D.accent : D.ink }]}>{money(result.due)}</Text>
        <Text style={S.hint}>{zakatSummaryAr(result, money)}</Text>
        <Text style={S.hint}>
          {t(
            `صافي اللي معاك ${money(result.netWealth)} · النصاب ${money(result.nisabValue)}${result.nisabBasis === "silver" ? " (فضة)" : result.nisabBasis === "gold" ? " (ذهب)" : ""}`,
            `Net wealth ${money(result.netWealth)} · nisab ${money(result.nisabValue)}`,
          )}
        </Text>
        <Text style={S.hint}>
          {t("السعر اللي بتكتبه هو اللي بيتحسب — إحنا مش بنجيب أسعار من النت ولا بنبعت حاجة لأي حد.", "The prices you type are the ones used. Nothing is fetched or sent anywhere.")}
        </Text>
      </View>
    </ToolScreen>
  );
}
