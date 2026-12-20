import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, AppState, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { hasBankNotificationAccess, listInstalledApps, openBankNotificationSettings, preselectPackages, readAllowlist, setBankNotificationCaptureEnabled, writeAllowlist, type InstalledApp } from "@/lib/bank-notifications";
import { isBankApp } from "@/lib/bank-sms-templates";
import { loadInbox, type InboxItem } from "@/lib/bank-notification-store";
import { D } from "@/lib/design-tokens";

const palette = { canvas: D.bg, card: D.panelAlt, raised: D.panel, cyan: D.accent, ink: D.ink, muted: D.muted, border: D.border, amber: D.gold, coral: D.danger };
const ENABLED_KEY = "omni-life:bank-notification-enabled:v1";
const SEEDED_KEY = "omni-life:bank-notification-seeded:v1";

/**
 * «إشعارات تطبيقات البنوك»: the user decides which apps OMNI LIFE may read. Access itself is
 * granted in the system screen; this card never asks for it on its own.
 */
export function BankNotificationsCard({ t }: { t: (ar: string, en: string) => string }) {
  const [access, setAccess] = useState<boolean | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [allowlist, setAllowlist] = useState<string[]>([]);
  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [inbox, setInbox] = useState<InboxItem[]>([]);

  const refresh = useCallback(async () => {
    const [granted, stored, list, items] = await Promise.all([hasBankNotificationAccess(), readAllowlist(), listInstalledApps(), loadInbox()]);
    setAccess(granted);
    setAllowlist(stored);
    setApps(list);
    setInbox(items);
    const flag = (await AsyncStorage.getItem(ENABLED_KEY).catch(() => null)) === "true";
    setEnabled(flag);
    const seeded = (await AsyncStorage.getItem(SEEDED_KEY).catch(() => null)) === "true";
    if (!seeded && list.length > 0) {
      const suggested = preselectPackages(list);
      if (suggested.length > 0 && stored.length === 0) {
        setAllowlist(suggested);
        await writeAllowlist(suggested);
      }
      await AsyncStorage.setItem(SEEDED_KEY, "true").catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  const toggleEnabled = async (value: boolean) => {
    setEnabled(value);
    await AsyncStorage.setItem(ENABLED_KEY, String(value)).catch(() => undefined);
    await setBankNotificationCaptureEnabled(value);
    if (value) await openBankNotificationSettings();
  };

  const toggleApp = async (packageName: string, value: boolean) => {
    const next = value ? [...new Set([...allowlist, packageName])] : allowlist.filter((item) => item !== packageName);
    setAllowlist(next);
    await writeAllowlist(next);
  };

  // Only banks, wallets and payment apps are offered: a notification from any other app is never
  // money, so there is nothing to turn on for it (Mohamed, Dec 17, 2026).
  const filtered = apps.filter((app) => {
    if (!isBankApp({ package: app.package, label: app.label })) return false;
    const query = search.trim().toLowerCase();
    if (!query) return true;
    return app.label.toLowerCase().includes(query) || app.package.toLowerCase().includes(query);
  });

  const pending = inbox.filter((item) => item.status === "pending").length;
  const recent = inbox.slice(0, 5);

  return (
    <View style={styles.card}>
      <Pressable onPress={() => setOpen((value) => !value)} style={({ pressed }) => [styles.head, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <View style={styles.headIcon}><MaterialIcons name="account-balance" size={20} color={palette.cyan} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{t("إشعارات تطبيقات البنوك", "Bank app notifications")}</Text>
          <Text style={styles.caption}>
            {access === null
              ? t("بنفحص الإذن…", "Checking access…")
              : access
                ? t(`الإذن مفعّل · ${allowlist.length} تطبيق مسموح${pending ? ` · ${pending} محتاج تأكيد` : ""}`, `Access granted · ${allowlist.length} apps allowed${pending ? ` · ${pending} need review` : ""}`)
                : t("الإذن مش مفعّل — التطبيق مش بيقرا أي إشعار دلوقتي.", "Access is off — the app reads no notifications.")}
          </Text>
        </View>
        <MaterialIcons name={open ? "keyboard-arrow-up" : "keyboard-arrow-down"} size={20} color={palette.muted} />
      </Pressable>

      {open ? (
        <View style={styles.body}>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{t("تشغيل قراءة الإشعارات", "Turn notification reading on")}</Text>
              <Text style={styles.rowCopy}>{t("لما تفعّله هنفتح شاشة النظام مرة واحدة لمنح الإذن.", "Turning it on opens the system screen once so you can grant access.")}</Text>
            </View>
            <Switch value={enabled} onValueChange={(value) => void toggleEnabled(value)} trackColor={{ true: palette.cyan, false: palette.border }} thumbColor={D.white} />
          </View>

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{t("حالة الإذن في النظام", "System access")}</Text>
              <Text style={styles.rowCopy}>{access ? t("ممنوح", "Granted") : t("غير ممنوح", "Not granted")}</Text>
            </View>
            <Pressable onPress={() => void openBankNotificationSettings()} style={({ pressed }) => [styles.smallButton, pressed && { opacity: 0.75 }]} accessibilityRole="button">
              <Text style={styles.smallButtonText}>{t("افتح الإعدادات", "Open settings")}</Text>
            </Pressable>
          </View>

          <Text style={styles.sectionLabel}>{t("التطبيقات المسموحة", "Allowed apps")}</Text>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t("ابحث عن تطبيق…", "Search an app…")}
            placeholderTextColor={palette.muted}
            style={styles.search}
            textAlign="right"
          />
          {apps.length === 0 ? (
            <Text style={styles.rowCopy}>{t("بنقرا قائمة التطبيقات…", "Reading installed apps…")}</Text>
          ) : (
            <ScrollView style={styles.appList} nestedScrollEnabled>
              {filtered.slice(0, 80).map((app) => {
                const checked = allowlist.includes(app.package);
                return (
                  <View key={app.package} style={styles.appRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.appLabel} numberOfLines={1}>{app.label}</Text>
                      <Text style={styles.appPackage} numberOfLines={1}>{app.package}</Text>
                    </View>
                    <Switch value={checked} onValueChange={(value) => void toggleApp(app.package, value)} trackColor={{ true: palette.cyan, false: palette.border }} thumbColor={D.white} />
                  </View>
                );
              })}
              {filtered.length === 0 ? <Text style={styles.rowCopy}>{t("مفيش تطبيق بالاسم ده.", "No app with that name.")}</Text> : null}
            </ScrollView>
          )}

          <Text style={styles.sectionLabel}>{t("آخر إشعارات اتقرت", "Recently captured")}</Text>
          {recent.length === 0 ? (
            <Text style={styles.rowCopy}>{t("لسه مفيش إشعارات. أول ما يوصل إشعار من تطبيق مسموح هيظهر هنا.", "Nothing captured yet. The first notification from an allowed app appears here.")}</Text>
          ) : (
            recent.map((item) => (
              <View key={item.id} style={styles.previewRow}>
                <Text style={styles.previewApp}>{item.appLabel || t("تطبيق", "App")}</Text>
                <Text style={styles.previewText} numberOfLines={2}>{item.rawText}</Text>
                <Text style={[styles.previewStatus, item.status === "pending" && { color: palette.amber }]}>
                  {item.status === "added" ? t("اتضافت", "Added") : item.status === "ignored" ? t("اتجاهلت", "Ignored") : t("محتاجة تأكيد", "Needs review")}
                </Text>
              </View>
            ))
          )}
          {busy ? <ActivityIndicator color={palette.cyan} /> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: palette.card, borderRadius: 18, borderWidth: 1, borderColor: palette.border, overflow: "hidden" },
  head: { flexDirection: "row-reverse", alignItems: "center", gap: 10, padding: 14 },
  headIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.12)" },
  title: { color: palette.ink, fontSize: 13.5, fontWeight: "900", textAlign: "right" },
  caption: { color: palette.muted, fontSize: 10.5, lineHeight: 15, marginTop: 2, textAlign: "right" },
  body: { paddingHorizontal: 14, paddingBottom: 14, gap: 10 },
  row: { flexDirection: "row-reverse", alignItems: "center", gap: 10, backgroundColor: palette.raised, borderRadius: 14, padding: 11 },
  rowTitle: { color: palette.ink, fontSize: 11.5, fontWeight: "800", textAlign: "right" },
  rowCopy: { color: palette.muted, fontSize: 10, lineHeight: 15, marginTop: 2, textAlign: "right" },
  smallButton: { minHeight: 34, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: "rgba(45,212,191,0.35)", alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.10)" },
  smallButtonText: { color: palette.cyan, fontSize: 10, fontWeight: "800" },
  sectionLabel: { color: palette.ink, fontSize: 12, fontWeight: "900", marginTop: 4, textAlign: "right" },
  search: { minHeight: 40, borderRadius: 12, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.raised, color: palette.ink, paddingHorizontal: 10, fontSize: 11.5 },
  appList: { maxHeight: 260 },
  appRow: { flexDirection: "row-reverse", alignItems: "center", gap: 8, paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "rgba(255,255,255,0.06)" },
  appLabel: { color: palette.ink, fontSize: 11.5, fontWeight: "700", textAlign: "right" },
  appPackage: { color: palette.muted, fontSize: 9, textAlign: "right" },
  previewRow: { backgroundColor: palette.raised, borderRadius: 12, padding: 10, gap: 3 },
  previewApp: { color: palette.cyan, fontSize: 10, fontWeight: "800", textAlign: "right" },
  previewText: { color: palette.ink, fontSize: 10.5, lineHeight: 15, textAlign: "right" },
  previewStatus: { color: palette.muted, fontSize: 9, fontWeight: "800", textAlign: "right" },
});
