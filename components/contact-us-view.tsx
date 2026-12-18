import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { trpc } from "@/lib/trpc";
import { currentVersionCode, currentVersionName } from "@/lib/app-updater";

const colors = { canvas: "#08182B", card: "#0A1D32", cyan: "#2DD4BF", ink: "#EAF7F8", muted: "#7E96A8", border: "#1C3B56", emerald: "#34D399", coral: "#EF5350" };

type MessageKind = "bug" | "suggestion" | "question";

type Props = {
  isArabic: boolean;
  userName: string;
  accountEmail?: string;
  onBack: () => void;
  onToast: (message: string) => void;
};

const KINDS: { key: MessageKind; ar: string; en: string; icon: "bug-report" | "lightbulb" | "help-outline" }[] = [
  { key: "bug", ar: "مشكلة", en: "Problem", icon: "bug-report" },
  { key: "suggestion", ar: "اقتراح", en: "Suggestion", icon: "lightbulb" },
  { key: "question", ar: "سؤال", en: "Question", icon: "help-outline" },
];

/**
 * «كلّمنا» جوه التطبيق: الرسالة بتوصل لصندوق الرسائل اللي الإدارة بتقراه من مركز التحكم
 * (نفس مسار reports.submit و feedback.submit)، مش إيميل خارجي. نسخة التطبيق والجهاز
 * بيتبعتوا مع الرسالة لوحدهم عشان محمد يقدر يصلّح من غير ما يسأل المستخدم حاجة تقنية.
 */
export function ContactUsView({ isArabic, userName, accountEmail, onBack, onToast }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [kind, setKind] = useState<MessageKind>("suggestion");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState(accountEmail ?? "");
  const [sent, setSent] = useState(false);

  const report = trpc.reports.submit.useMutation();
  const feedback = trpc.feedback.submit.useMutation();
  const busy = report.isPending || feedback.isPending;
  const ready = message.trim().length >= 10;

  const send = async () => {
    if (!ready || busy) return;
    const contact = email.trim();
    const body = contact && contact !== accountEmail ? `${message.trim()}\n\n${t("للتواصل", "Contact")}: ${contact}` : message.trim();
    try {
      if (kind === "question") {
        await feedback.mutateAsync({ userName: userName || t("مستخدم", "User"), type: "question", message: body });
      } else {
        await report.mutateAsync({
          kind,
          message: body,
          screen: "contact",
          appVersion: currentVersionName(),
          appBuild: String(currentVersionCode()),
          platform: Platform.OS,
        });
      }
      setSent(true);
      setMessage("");
      onToast(t("وصلت رسالتك لفريق OMNI LIFE.", "Your message reached the OMNI LIFE team."));
    } catch {
      onToast(t("تعذر إرسال الرسالة الآن. جرّب تاني.", "The message could not be sent. Try again."));
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Pressable onPress={onBack} style={({ pressed }) => [styles.back, pressed && styles.pressed]} accessibilityLabel={t("رجوع", "Back")}>
          <MaterialIcons name="arrow-forward" size={20} color={colors.ink} />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>{t("معلومات ومساعدة", "Information & help")}</Text>
          <Text style={styles.title}>{t("كلّمنا", "Contact us")}</Text>
        </View>
      </View>

      {sent ? (
        <View style={styles.card}>
          <View style={styles.doneIcon}><MaterialIcons name="mark-email-read" size={26} color={colors.emerald} /></View>
          <Text style={styles.cardTitle}>{t("وصلت رسالتك", "Message received")}</Text>
          <Text style={styles.paragraph}>{t("الرسالة دخلت صندوق الرسائل اللي الإدارة بتقراه، ومعاها نوع جهازك وإصدار التطبيق. لو محتاجين حاجة هنرد عليك.", "Your message is in the inbox the team reads, together with your device and app version. We will reply if we need anything.")}</Text>
          <Pressable onPress={() => setSent(false)} style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
            <MaterialIcons name="edit" size={17} color={colors.cyan} />
            <Text style={styles.secondaryText}>{t("أرسل رسالة تانية", "Send another message")}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t("إيه نوع رسالتك؟", "What is it about?")}</Text>
          <View style={styles.kinds}>
            {KINDS.map((item) => {
              const active = item.key === kind;
              return (
                <Pressable key={item.key} onPress={() => setKind(item.key)} style={({ pressed }) => [styles.kind, active && styles.kindActive, pressed && styles.pressed]}>
                  <MaterialIcons name={item.icon} size={18} color={active ? colors.cyan : colors.muted} />
                  <Text style={[styles.kindText, active && styles.kindTextActive]}>{isArabic ? item.ar : item.en}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>{t("اكتب رسالتك", "Your message")}</Text>
          <TextInput
            value={message}
            onChangeText={setMessage}
            multiline
            placeholder={kind === "bug" ? t("إيه اللي حصل؟ وإمتى؟", "What happened, and when?") : kind === "suggestion" ? t("إيه اللي نفسك يتغير أو يتضاف؟", "What would you like changed or added?") : t("اسأل اللي تحبه.", "Ask anything.")}
            placeholderTextColor={colors.muted}
            style={[styles.textArea, { textAlign: isArabic ? "right" : "left", writingDirection: isArabic ? "rtl" : "ltr" }]}
          />
          <Text style={styles.hint}>{ready ? t("جاهزة للإرسال.", "Ready to send.") : t("١٠ حروف على الأقل.", "At least 10 characters.")}</Text>

          <Text style={styles.label}>{t("إيميلك للتواصل (اختياري)", "Your email (optional)")}</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder={t("لو حابب نرد عليك", "If you want a reply")}
            placeholderTextColor={colors.muted}
            style={[styles.input, { textAlign: isArabic ? "right" : "left" }]}
          />

          <Pressable onPress={() => { void send(); }} disabled={!ready || busy} style={[styles.primary, (!ready || busy) && styles.disabled]}>
            <MaterialIcons name="send" size={17} color={colors.canvas} />
            <Text style={styles.primaryText}>{busy ? t("بيتبعت…", "Sending…") : t("إرسال", "Send")}</Text>
          </Pressable>
          <Text style={styles.footnote}>{t("بيتبعت مع الرسالة نوع جهازك وإصدار التطبيق عشان نساعد أسرع. مش بنبعت أي بيانات تانية.", "Your device type and app version go with the message so we can help faster. Nothing else is sent.")}</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48, gap: 18 },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  back: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  headerCopy: { flex: 1 },
  eyebrow: { color: colors.cyan, fontSize: 12, fontWeight: "800", textAlign: "right" },
  title: { color: colors.ink, fontSize: 25, fontWeight: "900", textAlign: "right", marginTop: 3 },
  card: { backgroundColor: colors.card, borderRadius: 24, borderWidth: 1, borderColor: colors.border, padding: 22, gap: 14 },
  cardTitle: { color: colors.ink, fontSize: 19, fontWeight: "900", textAlign: "right" },
  paragraph: { color: "#D0DCE8", fontSize: 15, lineHeight: 27, textAlign: "right" },
  kinds: { flexDirection: "row-reverse", gap: 9 },
  kind: { flex: 1, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: "rgba(8,24,43,0.6)" },
  kindActive: { borderColor: colors.cyan, backgroundColor: "rgba(45,212,191,0.14)" },
  kindText: { color: colors.muted, fontSize: 13, fontWeight: "800" },
  kindTextActive: { color: colors.cyan },
  label: { color: colors.ink, fontSize: 13.5, fontWeight: "800", textAlign: "right" },
  textArea: { minHeight: 132, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: "rgba(8,24,43,0.65)", color: colors.ink, padding: 14, fontSize: 15, lineHeight: 25, textAlignVertical: "top" },
  input: { borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: "rgba(8,24,43,0.65)", color: colors.ink, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14 },
  hint: { color: colors.muted, fontSize: 11.5, textAlign: "right" },
  primary: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: colors.cyan, borderRadius: 16, paddingVertical: 14 },
  primaryText: { color: colors.canvas, fontSize: 14.5, fontWeight: "900" },
  secondary: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 16, borderWidth: 1, borderColor: colors.border, paddingVertical: 13 },
  secondaryText: { color: colors.cyan, fontSize: 13.5, fontWeight: "800" },
  footnote: { color: colors.muted, fontSize: 11.5, lineHeight: 19, textAlign: "right" },
  doneIcon: { width: 52, height: 52, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(52,211,153,0.14)", alignSelf: "flex-end" },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.85 },
});
