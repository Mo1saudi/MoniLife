import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useEffect, useState } from "react";
import { AppState, Pressable, StyleSheet, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { cachedUpdate, checkForUpdate, currentVersionName, downloadAndInstall, isNewer, type UpdateManifest } from "@/lib/app-updater";

import { arabicUpdateNotes } from "@/lib/update-notes";
import { D } from "@/lib/design-tokens";

const colors = { card: D.panelAlt, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, border: "rgba(45,212,191,0.22)", amber: D.gold, coral: D.danger };

type Status = "idle" | "checking" | "current" | "available" | "downloading" | "failed";

/** Shows the installed version, checks the published manifest, and installs a newer APK in place. */
export function AppUpdateCard({ isArabic }: { isArabic: boolean }) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [status, setStatus] = useState<Status>("idle");
  const [manifest, setManifest] = useState<UpdateManifest | null>(null);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState("");

  const runCheck = async (force: boolean) => {
    setStatus("checking");
    setMessage("");
    const next = await checkForUpdate(force);
    setManifest(next);
    if (!next) {
      setStatus("failed");
      setMessage(t("تعذر الوصول لخادم التحديثات. جرّب تاني لما الإنترنت يرجع.", "Could not reach the update server. Try again when the connection is back."));
      return;
    }
    setStatus(isNewer(next) ? "available" : "current");
  };

  useEffect(() => {
    void runCheck(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // After the installer finishes the app comes back to the foreground with the new build, so the
  // banner has to clear itself instead of waiting for the user to force close the app.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => {
      if (next !== "active") return;
      const known = cachedUpdate();
      if (!known || isNewer(known)) return;
      setManifest(known);
      setStatus("current");
      setMessage("");
    });
    return () => subscription.remove();
  }, []);

  const install = async () => {
    if (!manifest) return;
    setStatus("downloading");
    setProgress(0);
    setMessage("");
    const outcome = await downloadAndInstall(manifest, setProgress);
    if (outcome === "failed") {
      setStatus("failed");
      setMessage(t("تعذر تنزيل التحديث. جرّب من جديد.", "The update could not be downloaded. Please try again."));
      return;
    }
    setStatus("available");
    setMessage(
      outcome === "installed"
        ? t("تم تنزيل النسخة الجديدة. كمّل التثبيت من الشاشة اللي فتحت.", "New version downloaded. Finish installing from the screen that opened.")
        : t("فتحنا رابط التنزيل في المتصفح. ثبّت الملف من هناك.", "We opened the download link in your browser. Install the file there."),
    );
  };

  const busy = status === "checking" || status === "downloading";
  const downloading = status === "downloading";
  const available = status === "available" && isNewer(manifest);
  const headline = available
    ? t(`تحديث جديد متاح: ${manifest?.versionName}`, `Update available: ${manifest?.versionName}`)
    : status === "failed"
      ? t("تعذر فحص التحديثات", "Could not check for updates")
      : status === "checking"
        ? t("بيفحص التحديثات…", "Checking for updates…")
        : t("التطبيق محدّث", "App is up to date");
  const featureNotes = available && manifest ? arabicUpdateNotes(manifest) : [];
  const caption = available
    ? t("نسخة أحدث جاهزة للتثبيت.", "A newer build is ready to install.")
    : t(`أنت على النسخة ${currentVersionName()}.`, `You are on version ${currentVersionName()}.`);

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.icon}>
          <MaterialIcons name="system-update" size={19} color={colors.cyan} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{headline}</Text>
          <Text style={styles.caption}>{caption}</Text>
        </View>
      </View>
      {featureNotes.length > 0 && <View accessibilityLanguage="ar" style={styles.notes}><Text accessibilityRole="header" style={styles.notesTitle}>الجديد في التحديث</Text>{featureNotes.map((line, index) => <Text key={index} style={styles.noteLine}>• {line}</Text>)}</View>}
      {status === "downloading" ? (
        <View style={styles.progressRow}>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} />
          </View>
          <Text style={styles.progressText}>{Math.round(progress * 100)}%</Text>
        </View>
      ) : null}
      {message ? <Text style={styles.message}>{message}</Text> : null}
      <View style={styles.actions}>
        <Pressable disabled={busy} onPress={() => void runCheck(true)} style={({ pressed }) => [styles.secondary, (pressed || busy) && styles.dim]}>
          <MaterialIcons name="refresh" size={15} color={colors.cyan} />
          <Text style={styles.secondaryText}>{status === "checking" ? t("بيفحص…", "Checking…") : t("فحص التحديثات", "Check for updates")}</Text>
        </Pressable>
        {available ? (
          <Pressable disabled={busy} onPress={() => void install()} style={({ pressed }) => [styles.primary, (pressed || busy) && styles.dim]}>
            <MaterialIcons name="download" size={16} color={D.bg} />
            <Text style={styles.primaryText}>{downloading ? t("بينزّل…", "Downloading…") : t("نزّل وثبّت", "Download & install")}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12, padding: 16, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  head: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.13)" },
  title: { color: colors.ink, fontSize: 12, fontWeight: "900", textAlign: "right" },
  caption: { color: colors.muted, fontSize: 10, lineHeight: 14, marginTop: 2, textAlign: "right" },
  notes: { gap: 4, borderTopWidth: 1, borderColor: colors.border, paddingTop: 8 },
  notesTitle: { color: colors.emerald, fontSize: 12, fontWeight: "900", textAlign: "right" },
  noteLine: { color: colors.ink, fontSize: 12, lineHeight: 19, textAlign: "right", writingDirection: "rtl" },
  progressRow: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  track: { flex: 1, height: 6, borderRadius: 4, overflow: "hidden", backgroundColor: "rgba(255,255,255,0.08)" },
  fill: { height: "100%", borderRadius: 4, backgroundColor: colors.cyan },
  progressText: { color: colors.emerald, fontSize: 10, fontWeight: "900" },
  message: { color: colors.amber, fontSize: 10, lineHeight: 14, textAlign: "right" },
  actions: { flexDirection: "row-reverse", gap: 8 },
  primary: { flex: 1, minHeight: 40, borderRadius: 11, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6, backgroundColor: colors.cyan },
  primaryText: { color: D.bg, fontSize: 10, fontWeight: "900" },
  secondary: { flex: 1, minHeight: 40, borderRadius: 11, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6, borderWidth: 1, borderColor: colors.border, backgroundColor: "rgba(45,212,191,0.07)" },
  secondaryText: { color: colors.cyan, fontSize: 10, fontWeight: "900" },
  dim: { opacity: 0.6 },
});
