import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { trpc } from "@/lib/trpc";
import { D } from "@/lib/design-tokens";

export type InAppAdPlacement = "home" | "tasks" | "habits" | "finance";

const PLACEHOLDER_TEXT = /^(test|testing|تجريبي|تجريبى|placeholder|asdf|foo|bar)$/i;

/** A banner with no link, no copy, or placeholder copy is not something a user should ever see. */
function isPlaceholderAd(value: string | null | undefined) {
  const text = (value ?? "").trim();
  return text.length === 0 || PLACEHOLDER_TEXT.test(text) || /تجريبي|placeholder|lorem ipsum/i.test(text);
}

export function InAppAdSlot({ placement, isArabic }: { placement: InAppAdPlacement; isArabic: boolean }) {
  const ads = trpc.advertisements.active.useQuery({ placement }, { staleTime: 60_000 });
  const ad = (ads.data ?? []).find((item) => Boolean(item.destinationUrl) && !isPlaceholderAd(item.title) && !isPlaceholderAd(item.body));
  if (!ad) return null;

  const open = async () => {
    if (!ad.destinationUrl) return;
    try {
      await Linking.openURL(ad.destinationUrl);
    } catch {
      // The banner remains visible and does not interrupt the user's primary workflow when a link cannot open.
    }
  };

  return <View style={styles.card} accessibilityRole="summary">
    <View style={styles.head}><View style={styles.mark}><MaterialIcons name="campaign" size={15} color={D.accent} /></View><Text style={styles.sponsored}>{isArabic ? "محتوى ترويجي" : "Sponsored"}</Text></View>
    <Text style={styles.title}>{ad.title}</Text>
    <Text style={styles.body}>{ad.body}</Text>
    {ad.destinationUrl ? <Pressable onPress={() => { void open(); }} style={({ pressed }) => [styles.cta, pressed && styles.pressed]}><Text style={styles.ctaText}>{ad.ctaLabel}</Text><MaterialIcons name={isArabic ? "arrow-back" : "arrow-forward"} size={15} color={D.bg} /></Pressable> : null}
  </View>;
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, marginTop: 10, padding: 16, borderRadius: 16, backgroundColor: "#102A31", borderWidth: 1, borderColor: "rgba(94,234,212,0.32)", gap: 5 },
  head: { flexDirection: "row", alignItems: "center", gap: 6 }, mark: { width: 25, height: 25, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.12)" },
  sponsored: { color: D.muted, fontSize: 10, fontWeight: "900" }, title: { color: D.ink, fontSize: 12, fontWeight: "900" }, body: { color: "#B7CBD5", fontSize: 10, lineHeight: 15 },
  cta: { alignSelf: "flex-start", minHeight: 30, marginTop: 2, paddingHorizontal: 9, borderRadius: 9, backgroundColor: D.accentSoft, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 }, ctaText: { color: D.bg, fontSize: 10, fontWeight: "900" }, pressed: { opacity: 0.75 },
});
