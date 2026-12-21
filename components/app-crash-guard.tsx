import { Component, type ReactNode } from "react";
import { Pressable, ScrollView, Share, View } from "react-native";

import { OmniText as Text } from "@/components/omni-text";
import { D } from "@/lib/design-tokens";

/**
 * شبكة الأمان الأخيرة: أي خطأ في الجافاسكريبت (وقت الفتح أو بعد كده) بيتعرض على الشاشة
 * بدل ما التطبيق يقفل. الكارت بيقول الخطأ في سطر، وبيسمح بمشاركة التفاصيل على طول.
 */
type Props = { children: ReactNode };
type State = { message: string | null; detail: string };

let report: ((message: string, detail: string) => void) | null = null;

/** بيحوّل أي خطأ غير ملتقط لكارت على الشاشة، بدل ما العملية تموت. */
export function installGlobalErrorGuard(): void {
  const errorUtils = (globalThis as { ErrorUtils?: { setGlobalHandler?: (fn: (error: unknown, isFatal?: boolean) => void) => void; getGlobalHandler?: () => (error: unknown, isFatal?: boolean) => void; __omniGuarded?: boolean } }).ErrorUtils;
  if (!errorUtils?.setGlobalHandler || errorUtils.__omniGuarded) return;
  errorUtils.setGlobalHandler((error: unknown, isFatal?: boolean) => {
    try {
      const asError = error instanceof Error ? error : new Error(String(error));
      report?.(asError.message || "خطأ غير معروف", asError.stack ?? "");
      console.warn("[App] uncaught", isFatal ? "fatal" : "handled", asError.message);
    } catch {
      /* مفيش حاجة نقدر نعملها هنا. */
    }
  });
  errorUtils.__omniGuarded = true;
}

export class AppCrashGuard extends Component<Props, State> {
  state: State = { message: null, detail: "" };

  static getDerivedStateFromError(error: unknown): State {
    const asError = error instanceof Error ? error : new Error(String(error));
    return { message: asError.message || "خطأ غير معروف", detail: asError.stack ?? "" };
  }

  componentDidMount() {
    report = (message, detail) => this.setState({ message, detail });
  }

  componentWillUnmount() {
    report = null;
  }

  render() {
    if (!this.state.message) return this.props.children;
    const message = this.state.message;
    const detail = this.state.detail;
    return (
      <View style={{ flex: 1, backgroundColor: D.bgDeep, padding: 24, justifyContent: "center", gap: 12 }}>
        <Text style={{ color: D.ink, fontSize: 18, fontWeight: "900", textAlign: "right" }}>التطبيق واجه مشكلة</Text>
        <Text style={{ color: D.muted, fontSize: 12.5, lineHeight: 21, textAlign: "right" }}>
          بياناتك زي ما هي. اضغط «جرّب تاني»، ولو رجع نفس الخطأ ابعتلنا التفاصيل من زرار المشاركة.
        </Text>
        <ScrollView style={{ maxHeight: 220, backgroundColor: D.panel, borderWidth: 1, borderColor: D.border, borderRadius: 12, padding: 12 }}>
          <Text style={{ color: D.gold, fontSize: 11.5, fontWeight: "800", textAlign: "left" }}>{message}</Text>
          {detail ? <Text style={{ color: D.muted, fontSize: 9.5, marginTop: 8, textAlign: "left" }}>{detail.split("\n").slice(0, 12).join("\n")}</Text> : null}
        </ScrollView>
        <View style={{ flexDirection: "row-reverse", gap: 10, marginTop: 4 }}>
          <Pressable
            onPress={() => this.setState({ message: null, detail: "" })}
            style={({ pressed }) => [{ backgroundColor: "rgba(45,212,191,0.16)", borderWidth: 1, borderColor: "rgba(45,212,191,0.45)", borderRadius: 12, paddingHorizontal: 18, paddingVertical: 11 }, pressed && { opacity: 0.75 }]}
          >
            <Text style={{ color: D.accent, fontSize: 13, fontWeight: "900" }}>جرّب تاني</Text>
          </Pressable>
          <Pressable
            onPress={() => { void Share.share({ message: `OMNI LIFE — خطأ\n\n${message}\n\n${detail.split("\n").slice(0, 20).join("\n")}` }).catch(() => undefined); }}
            style={({ pressed }) => [{ backgroundColor: D.panel, borderWidth: 1, borderColor: D.border, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 11 }, pressed && { opacity: 0.75 }]}
          >
            <Text style={{ color: D.ink, fontSize: 13, fontWeight: "800" }}>ابعت التفاصيل</Text>
          </Pressable>
        </View>
      </View>
    );
  }
}
