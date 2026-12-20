import { useMemo, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { ToolScreen, toolStyles as S } from "@/components/tool-screen";
import { searchQuran } from "@/lib/quran-search";
import { D } from "@/lib/design-tokens";

/**
 * بحث في نص المصحف كله — محلي على الجهاز، مفيش أي إرسال. الضغط على نتيجة بيفتح السورة.
 */
export function QuranSearchView({ visible, isArabic, onClose, onOpenSurah }: { visible: boolean; isArabic: boolean; onClose: () => void; onOpenSurah: (surahId: number) => void }) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [query, setQuery] = useState("");
  const result = useMemo(() => searchQuran(query, 40), [query]);

  return (
    <ToolScreen
      visible={visible}
      isArabic={isArabic}
      title={t("بحث في المصحف", "Search the Quran")}
      subtitle={t("اكتب أي كلمة من الآية — التشكيل مش مهم.", "Type any word; diacritics do not matter.")}
      onClose={onClose}
    >
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={t("مثال: الرحمن", "e.g. الرحمن")}
        placeholderTextColor={D.mutedDeep}
        style={[S.input, { textAlign: isArabic ? "right" : "left" }]}
        autoFocus
      />

      {query.trim().length < 2 ? <Text style={S.hint}>{t("اكتب حرفين على الأقل.", "Type at least two letters.")}</Text> : null}
      {query.trim().length >= 2 && result.matches.length === 0 ? <Text style={S.hint}>{t("مفيش آية فيها الكلمة دي. جرّب كلمة أقصر.", "No ayah contains that word. Try a shorter one.")}</Text> : null}
      {result.matches.length > 0 ? (
        <Text style={S.hint}>{t(`${result.matches.length}${result.truncated ? "+" : ""} نتيجة`, `${result.matches.length}${result.truncated ? "+" : ""} results`)}</Text>
      ) : null}

      {result.matches.map((match) => (
        <Pressable key={`${match.surahId}-${match.ayahNumber}`} onPress={() => onOpenSurah(match.surahId)} style={S.card}>
          <Text style={[S.label, { color: D.accent }]}>
            {match.surahName} · {t(`آية ${match.ayahNumber}`, `Ayah ${match.ayahNumber}`)}
          </Text>
          <Text style={{ color: D.ink, fontSize: 16, lineHeight: 30, textAlign: "right", writingDirection: "rtl" }}>{match.text}</Text>
        </Pressable>
      ))}
    </ToolScreen>
  );
}
