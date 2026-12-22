import { Component, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { D } from "@/lib/design-tokens";

/**
 * A screen that throws must not take the whole app down to a white page. This catches the error,
 * says what happened in one line, and offers the way back.
 */
type Props = { children: ReactNode; onBack: () => void; isArabic: boolean };
type State = { failed: boolean };

export class ScreenBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn("[Screen] render failed", error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const t = (ar: string, en: string) => (this.props.isArabic ? ar : en);
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 28, gap: 10 }}>
        <Text style={{ color: D.ink, fontSize: 16, fontWeight: "800", textAlign: "center" }}>{t("الشاشة دي مش فتحت على الجهاز ده", "This screen could not open on this device")}</Text>
        <Text style={{ color: D.muted, fontSize: 12, textAlign: "center", lineHeight: 20 }}>{t("حصل خطأ وإحنا بنفتحها. جرّب تاني، ولو اتكرر ابعتلنا المشكلة.", "Something failed while opening it. Try again, and tell us if it repeats.")}</Text>
        <Pressable onPress={() => { this.setState({ failed: false }); this.props.onBack(); }} style={({ pressed }) => [{ marginTop: 8, backgroundColor: "rgba(45,212,191,0.14)", borderWidth: 1, borderColor: "rgba(45,212,191,0.4)", borderRadius: 12, paddingHorizontal: 18, paddingVertical: 10 }, pressed && { opacity: 0.75 }]}>
          <Text style={{ color: D.accent, fontSize: 14, fontWeight: "800" }}>{t("رجوع", "Back")}</Text>
        </Pressable>
      </View>
    );
  }
}
