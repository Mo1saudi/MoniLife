import { View } from "react-native";
import { Pressable } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { ToolScreen, toolStyles as S } from "@/components/tool-screen";
import { daysLeft, type TrashItem } from "@/lib/trash";
import { D } from "@/lib/design-tokens";

/**
 * «سلة المحذوفات»: أي مهمة أو عادة اتحذفت بتفضل ٣٠ يوم وتقدر ترجّعها.
 */

type Props = { visible: boolean; isArabic: boolean; onClose: () => void; items: TrashItem[]; onRestore: (item: TrashItem) => void };

export function TrashView({ visible, isArabic, onClose, items, onRestore }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  return (
    <ToolScreen visible={visible} isArabic={isArabic} title={t("سلة المحذوفات", "Recently deleted")} subtitle={t("بترجع لحد 30 يوم", "Restorable for 30 days")} onClose={onClose}>
      {items.length === 0 ? <Text style={S.hint}>{t("السلة فاضية — أي حاجة تحذفها هتظهر هنا.", "Nothing here yet — anything you delete shows up here.")}</Text> : null}
      {items.map((item) => (
        <View key={`${item.kind}-${item.id}`} style={[S.card, { flexDirection: "row-reverse", alignItems: "center", gap: 10 }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: D.ink, fontSize: 14, fontWeight: "900", textAlign: "right" }} numberOfLines={1}>{item.title}</Text>
            <Text style={S.hint}>{item.kind === "task" ? t("مهمة", "Task") : t("عادة", "Habit")} · {t(`فاضل ${daysLeft(item)} يوم`, `${daysLeft(item)} days left`)}</Text>
          </View>
          <Pressable onPress={() => onRestore(item)} accessibilityRole="button" accessibilityLabel={t("استرجاع", "Restore")} style={({ pressed }) => [S.ghost, { paddingHorizontal: 14 }, pressed && { opacity: 0.75 }]}>
            <Text style={S.ghostText}>{t("استرجاع", "Restore")}</Text>
          </Pressable>
        </View>
      ))}
    </ToolScreen>
  );
}
