import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { OmniText as OmniTextAlias } from "@/components/omni-text";
import { trpc } from "@/lib/trpc";
import { BUILD_VERSION_CODE, BUILD_VERSION_NAME } from "@/shared/build-info";
import { D } from "@/lib/design-tokens";

const C = {
  canvas: D.bgDeep, card: D.panel, raised: "#0A1A2C", cyan: D.accent,
  ink: D.ink, muted: D.muted, gold: D.gold, coral: "#F87171", border: "rgba(255,255,255,0.08)",
};

type Kind = "bug" | "suggestion";

const STATUS_LABELS: Record<string, { ar: string; en: string; color: string }> = {
  new: { ar: "واصلنا", en: "Received", color: C.cyan },
  in_review: { ar: "تحت المراجعة", en: "In review", color: C.gold },
  fixed: { ar: "اتصلّح", en: "Fixed", color: "#34D399" },
  closed: { ar: "مقفول", en: "Closed", color: C.muted },
};

/** ما بيتبعت تلقائي مع البلاغ: الجهاز والإصدار — عشان مايحتاجش يكتب حاجة تقنية. */
function deviceContext() {
  const model = Platform.OS === "android"
    ? String((Platform.constants as { Model?: string } | undefined)?.Model ?? "Android")
    : Platform.OS;
  return { platform: Platform.OS, deviceModel: model, appVersion: BUILD_VERSION_NAME, appBuild: String(BUILD_VERSION_CODE) };
}

export function ReportsView({ isArabic, screen, onBack }: { isArabic: boolean; screen?: string; onBack: () => void }) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [kind, setKind] = useState<Kind>("bug");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const mine = trpc.reports.mine.useQuery(undefined, { retry: false });
  const submit = trpc.reports.submit.useMutation({
    onSuccess: () => { setMessage(""); setSent(true); void mine.refetch(); },
  });

  const canSend = message.trim().length >= 10 && !submit.isPending;

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 110, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t("رجوع", "Back")} style={{ padding: 6 }}>
          <MaterialIcons name="arrow-forward" size={20} color={C.cyan} />
        </Pressable>
        <OmniTextAlias style={{ color: C.ink, fontSize: 22, fontWeight: "900", flex: 1 }}>{t("الأخطاء والبلاغات", "Bugs & reports")}</OmniTextAlias>
      </View>

      <View style={{ backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.border, padding: 14, gap: 10 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {(["bug", "suggestion"] as Kind[]).map((option) => {
            const active = kind === option;
            return (
              <Pressable
                key={option}
                onPress={() => setKind(option)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={{ flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: 12, backgroundColor: active ? "rgba(45,212,191,0.16)" : "rgba(255,255,255,0.04)", borderWidth: 1, borderColor: active ? "rgba(45,212,191,0.5)" : C.border }}
              >
                <OmniTextAlias align="center" style={{ color: active ? C.cyan : C.ink, fontSize: 12.5, fontWeight: "800" }}>{option === "bug" ? t("عطل", "Bug") : t("اقتراح", "Suggestion")}</OmniTextAlias>
              </Pressable>
            );
          })}
        </View>
        <TextInput
          value={message}
          onChangeText={(value) => { setMessage(value); setSent(false); }}
          multiline
          maxLength={2000}
          placeholder={kind === "bug" ? t("إيه اللي حصل؟ اكتب الخطوات اللي وصلتك للمشكلة.", "What happened? Write the steps that led to it.") : t("إيه اللي نفسك يتضاف أو يتحسّن؟", "What would you like added or improved?")}
          placeholderTextColor={C.muted}
          textAlign={isArabic ? "right" : "left"}
          style={{ minHeight: 110, color: C.ink, fontSize: 13, lineHeight: 21, textAlignVertical: "top", backgroundColor: C.raised, borderRadius: 12, borderWidth: 1, borderColor: C.border, padding: 12 }}
        />
        <OmniTextAlias style={{ color: C.muted, fontSize: 10.5 }}>
          {t("بيتبعت معاك تلقائي: نوع الجهاز وإصدار التطبيق — عشان نلاقي المشكلة أسرع.", "Sent automatically: your device model and app version, so we can find the problem faster.")}
        </OmniTextAlias>
        <Pressable
          disabled={!canSend}
          onPress={() => submit.mutate({ kind, message: message.trim(), screen, ...deviceContext() })}
          style={{ alignItems: "center", paddingVertical: 12, borderRadius: 12, backgroundColor: canSend ? C.cyan : "rgba(45,212,191,0.25)" }}
        >
          {submit.isPending ? <ActivityIndicator color={C.canvas} /> : <OmniTextAlias align="center" style={{ color: C.canvas, fontSize: 13, fontWeight: "900" }}>{t("ابعت البلاغ", "Send report")}</OmniTextAlias>}
        </Pressable>
        {sent ? <OmniTextAlias style={{ color: "#34D399", fontSize: 11.5 }}>{t("وصلنا بلاغك — هتشوف حالته تحت.", "We got your report — its status shows below.")}</OmniTextAlias> : null}
        {submit.isError ? <OmniTextAlias style={{ color: C.coral, fontSize: 11.5 }}>{t("البلاغ مابعتش. جرّب تاني.", "The report did not send. Try again.")}</OmniTextAlias> : null}
      </View>

      <OmniTextAlias style={{ color: C.ink, fontSize: 14, fontWeight: "800", marginTop: 4 }}>{t("بلاغاتي", "My reports")}</OmniTextAlias>
      {mine.isLoading ? <ActivityIndicator color={C.cyan} /> : null}
      {mine.isError ? <OmniTextAlias style={{ color: C.muted, fontSize: 11.5 }}>{t("مش قادرين نجيب بلاغاتك دلوقتي.", "We cannot load your reports right now.")}</OmniTextAlias> : null}
      {mine.data && mine.data.length === 0 ? <OmniTextAlias style={{ color: C.muted, fontSize: 11.5 }}>{t("مفيش بلاغات لسه.", "No reports yet.")}</OmniTextAlias> : null}
      {(mine.data ?? []).map((report) => {
        const status = STATUS_LABELS[report.status] ?? STATUS_LABELS.new;
        return (
          <View key={report.id} style={{ backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 12, gap: 6 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <OmniTextAlias style={{ color: C.ink, fontSize: 12.5, fontWeight: "800" }}>{report.kind === "bug" ? t("عطل", "Bug") : t("اقتراح", "Suggestion")}</OmniTextAlias>
              <OmniTextAlias style={{ color: status.color, fontSize: 11, fontWeight: "800" }}>{isArabic ? status.ar : status.en}</OmniTextAlias>
            </View>
            <OmniTextAlias style={{ color: C.ink, fontSize: 12, lineHeight: 19 }}>{report.message}</OmniTextAlias>
            <OmniTextAlias style={{ color: C.muted, fontSize: 10 }}>{new Date(report.createdAt).toLocaleString(isArabic ? "ar-EG-u-nu-latn" : "en-GB")}</OmniTextAlias>
          </View>
        );
      })}
    </ScrollView>
  );
}

export const reportsViewStyles = StyleSheet.create({});
