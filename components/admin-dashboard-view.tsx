import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useEffect, useRef, useState } from "react";
import { Alert, Image, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { AdminAdvertisingPanel, type InAppAdvertisement } from "@/components/admin-advertising-panel";
import { AdminSupportLinksPanel } from "@/components/admin-support-links-panel";
import { AdminPromoCodesPanel, type PromoCodeListItem, type PromoRedemptionItem } from "@/components/admin-promo-codes-panel";
import { AdminSubscriptionGrantsPanel, type GrantListItem, type GrantManyResult, type MemberCandidate } from "@/components/admin-subscription-grants-panel";
import { getApiBaseUrl } from "@/constants/oauth";
import { AdminLocalInformationEditor, CampaignComposer } from "@/components/settings-view";
import { type InformationContent } from "@/lib/information-content";
import { SUBSCRIPTION_PLANS } from "@/shared/subscription-plans";
import { trpc } from "@/lib/trpc";

const colors = { canvas: "#08182B", card: "#0A1D32", cyan: "#2DD4BF", emerald: "#5EEAD4", ink: "#EAF7F8", muted: "#7E96A8", border: "#1C3B56", coral: "#EF5350", amber: "#F2C14E", purple: "#3F9C93" };

export type AdminRecentAddition = { id: string; type: "task" | "habit" | "idea" | "expense"; title: string; detail?: string; amountEgp?: number; category?: string; createdAt?: string };

type Section = "users" | "payments" | "plans" | "promo" | "grants" | "feedback" | "notifications" | "stats" | "content" | "audit" | "backups" | "errors";

type Props = { informationContent: InformationContent; onSaveInformationContent: (input: InformationContent) => void; onCreateCampaign: React.ComponentProps<typeof CampaignComposer>["onCreate"]; campaignBusy: boolean; isArabic: boolean; onToast: (message: string) => void; recentItems: AdminRecentAddition[]; onQuickEdit: (item: AdminRecentAddition) => void };

function campaignStatusLabel(status: string, isArabic: boolean) {
  const labels: Record<string, [string, string]> = {
    draft: ["مسودة", "Draft"],
    sending: ["جاري الإرسال", "Sending"],
    sent: ["تم الإرسال", "Sent"],
    failed: ["فشل", "Failed"],
    cancelled: ["ملغاة", "Cancelled"],
  };
  const found = labels[status];
  return found ? (isArabic ? found[0] : found[1]) : status;
}

/** Sizes for the backup panel: one decimal, the unit that actually reads. */
function formatBackupBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  const mb = bytes / 1_048_576;
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function AdminDashboardView({ isArabic, onToast, recentItems, onQuickEdit, informationContent, onSaveInformationContent, onCreateCampaign, campaignBusy }: Props) {
  const [editingItem, setEditingItem] = useState<AdminRecentAddition | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [editingDetail, setEditingDetail] = useState("");
  const [editingAmount, setEditingAmount] = useState("");
  const [editingCategory, setEditingCategory] = useState("");
  const [section, setSection] = useState<Section | null>(null);
  const [userSearch, setUserSearch] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<"all" | "pending" | "approved" | "rejected">("pending");
  const scroll = useRef<ScrollView>(null);
  const detailY = useRef(0);
  useEffect(() => { if (section) scroll.current?.scrollTo({ y: detailY.current, animated: true }); }, [section]);
  const metrics = trpc.admin.dashboard.metrics.useQuery();
  const users = trpc.admin.dashboard.users.useQuery({ limit: 250 }, { enabled: section === "users" });
  const feedback = trpc.admin.dashboard.feedback.useQuery(undefined, { enabled: section === "feedback" });
  const links = trpc.admin.dashboard.supportLinks.useQuery(undefined, { enabled: section === "content" });
  const subscriptions = trpc.admin.dashboard.subscriptions.useQuery(undefined, { enabled: section === "payments" });
  const campaigns = trpc.admin.campaigns.list.useQuery(undefined, { enabled: section === "notifications" });
  const ads = trpc.admin.advertisements.list.useQuery(undefined, { enabled: section === "content" });
  const audit = trpc.admin.audit.list.useQuery(undefined, { enabled: section === "audit" });
  const backupOverview = trpc.admin.dashboard.backupOverview.useQuery(undefined, { enabled: section === "backups" });
  const bugReports = trpc.admin.dashboard.bugReports.useQuery(undefined, { enabled: section === "errors" });
  const setBugReportStatus = trpc.admin.dashboard.setBugReportStatus.useMutation({ onSuccess: () => { void bugReports.refetch(); } });
  const status = trpc.admin.dashboard.setFeedbackStatus.useMutation({ onSuccess: () => { void feedback.refetch(); void metrics.refetch(); } });
  const addLink = trpc.admin.dashboard.addSupportLink.useMutation();
  const updateLink = trpc.admin.dashboard.updateSupportLink.useMutation();
  const deleteLink = trpc.admin.dashboard.deleteSupportLink.useMutation();
  const review = trpc.admin.dashboard.reviewSubscription.useMutation({ onSuccess: () => { void subscriptions.refetch(); void metrics.refetch(); } });
  const createAd = trpc.admin.advertisements.create.useMutation({ onSuccess: () => { void ads.refetch(); } });
  const setAdActive = trpc.admin.advertisements.setActive.useMutation({ onSuccess: () => { void ads.refetch(); } });
  const deleteAccounts = trpc.admin.dashboard.deleteAccounts.useMutation({ onSuccess: async (result) => { setSelectedEmails([]); await users.refetch(); onToast(t(`تم حذف ${result.deleted} حسابًا.`, `${result.deleted} account(s) deleted.`)); } });

  const promoCodes = trpc.admin.dashboard.promoCodes.list.useQuery(undefined, { enabled: section === "promo" });
  const promoRedemptions = trpc.admin.dashboard.promoCodes.redemptions.useQuery(undefined, { enabled: section === "promo" });
  const createPromoCode = trpc.admin.dashboard.promoCodes.create.useMutation();
  const setPromoCodeActive = trpc.admin.dashboard.promoCodes.setActive.useMutation({ onSuccess: () => { void promoCodes.refetch(); } });
  const grants = trpc.admin.dashboard.grants.list.useQuery(undefined, { enabled: section === "grants" });
  const grantCandidates = trpc.admin.dashboard.grants.candidates.useQuery(undefined, { enabled: section === "grants" });
  const createGrant = trpc.admin.dashboard.grants.createMany.useMutation();
  const revokeGrant = trpc.admin.dashboard.grants.revoke.useMutation({ onSuccess: () => { void grants.refetch(); } });
  const restrictions = trpc.admin.dashboard.accountRestrictions.useQuery(undefined, { enabled: section === "users" });
  const setBlocked = trpc.admin.dashboard.setAccountBlocked.useMutation({ onSuccess: async (result) => { await Promise.all([users.refetch(), restrictions.refetch()]); onToast(result.blocked ? t(`تم إيقاف حساب ${result.email}.`, `${result.email} was suspended.`) : t(`تم تفعيل حساب ${result.email} تاني.`, `${result.email} was restored.`)); } });
  const [selectedEmails, setSelectedEmails] = useState<string[]>([]);
  const t = (ar: string, en: string) => isArabic ? ar : en;
  const linkedCampaigns = (campaigns.data ?? []).filter((campaign) => Boolean(campaign.destinationUrl));
  const busy = status.isPending || addLink.isPending || updateLink.isPending || deleteLink.isPending || review.isPending || createAd.isPending || setAdActive.isPending || deleteAccounts.isPending || createPromoCode.isPending || setPromoCodeActive.isPending || createGrant.isPending || revokeGrant.isPending;
  const blockedEmails = new Set((restrictions.data ?? []).filter((row) => row.blocked).map((row) => row.email));
  const confirmToggleBlocked = (email: string, blocked: boolean) => {
    if (setBlocked.isPending) return;
    Alert.alert(
      blocked ? t("إيقاف الحساب مؤقتًا", "Suspend account") : t("تفعيل الحساب", "Restore account"),
      blocked
        ? t(`هيتقفل دخول ${email} لحد ما ترجّعه. البيانات بتفضل زي ما هي.`, `${email} will not be able to sign in until you restore it. Data stays untouched.`)
        : t(`${email} هيرجع يقدر يدخل التطبيق.`, `${email} will be able to sign in again.`),
      [
        { text: t("إلغاء", "Cancel"), style: "cancel" },
        { text: blocked ? t("إيقاف", "Suspend") : t("تفعيل", "Restore"), style: blocked ? "destructive" : "default", onPress: () => { void setBlocked.mutateAsync({ email, blocked }); } },
      ],
    );
  };
  const toggleAccount = (email: string) => setSelectedEmails((current) => current.includes(email) ? current.filter((item) => item !== email) : [...current, email]);
  const confirmDeleteAccounts = () => {
    if (!selectedEmails.length || deleteAccounts.isPending) return;
    Alert.alert(t("تأكيد حذف الحسابات", "Confirm account deletion"), t(`سيتم حذف ${selectedEmails.length} حسابًا نهائيًا.`, `${selectedEmails.length} account(s) will be permanently deleted.`), [{ text: t("إلغاء", "Cancel"), style: "cancel" }, { text: t("حذف نهائي", "Delete permanently"), style: "destructive", onPress: () => { void deleteAccounts.mutateAsync({ emails: selectedEmails }).catch((error) => onToast(error instanceof Error ? error.message : t("تعذر حذف الحسابات.", "Could not delete accounts."))); } }]);
  };
  const refreshAll = async () => {
    const activeQueries = section === "users" ? [users, restrictions] : section === "feedback" ? [feedback] : section === "content" ? [links, ads] : section === "payments" ? [subscriptions] : section === "promo" ? [promoCodes, promoRedemptions] : section === "grants" ? [grants, grantCandidates] : section === "notifications" ? [campaigns] : section === "audit" ? [audit] : [];
    const result = await Promise.all([metrics.refetch(), ...activeQueries.map((query) => query.refetch())]);
    onToast(result.some((item) => item.isError) ? t("تعذّر تحديث بعض البيانات.", "Some data couldn’t be refreshed.") : t("اتحدّثت بيانات مركز التحكم.", "App-control data refreshed."));
  };
  const updateFeedback = async (id: number, next: "read" | "resolved") => { try { await status.mutateAsync({ id, status: next }); onToast(t("تم تحديث حالة الرسالة.", "Feedback status updated.")); } catch { onToast(t("تعذر تحديث الرسالة.", "Could not update feedback.")); } };
  const submitLink = async (input: { label: string; url: string; type: "support" | "faq" }) => {
    if (addLink.isPending) return false;
    try {
      const saved = await addLink.mutateAsync(input);
      const refreshed = await links.refetch();
      if (!(refreshed.data ?? []).some((link) => link.id === saved.id && link.active)) throw new Error(t("تمت العملية لكن لم يتأكد ظهور الرابط بعد. حدّث القائمة وحاول مرة أخرى.", "The save did not appear in the refreshed list. Please retry."));
      onToast(t(`تم حفظ رابط ${input.type === "support" ? "الدعم" : "الأسئلة"} وظهر للمستخدمين.`, `${input.type === "support" ? "Support" : "FAQ"} link saved and visible to users.`));
      return true;
    } catch (error) {
      const message = error instanceof Error && error.message ? error.message : t("تعذر حفظ الرابط الآن.", "The link could not be saved now.");
      onToast(message);
      return false;
    }
  };
  const updateSupportLink = async (input: { id: number; label: string; url: string; type: "support" | "faq" }) => {
    if (updateLink.isPending) return false;
    try {
      const saved = await updateLink.mutateAsync(input);
      const refreshed = await links.refetch();
      if (!(refreshed.data ?? []).some((link) => link.id === saved.id && link.label === saved.label && link.url === saved.url)) throw new Error(t("لم يتأكد ظهور التعديلات بعد. حدّث القائمة وحاول مرة أخرى.", "The updated link did not appear after refresh. Please retry."));
      onToast(t("تم حفظ تعديلات الرابط وظهرت للمستخدمين.", "Link changes were saved and are visible to users."));
      return true;
    } catch (error) {
      onToast(error instanceof Error && error.message ? error.message : t("تعذر تعديل الرابط الآن.", "The link could not be updated now."));
      return false;
    }
  };
  const removeSupportLink = async (id: number) => {
    if (deleteLink.isPending) return false;
    try {
      await deleteLink.mutateAsync({ id });
      const refreshed = await links.refetch();
      if ((refreshed.data ?? []).some((link) => link.id === id)) throw new Error(t("لم يتأكد حذف الرابط بعد. حدّث القائمة وحاول مرة أخرى.", "The deleted link still appears after refresh. Please retry."));
      onToast(t("تم حذف الرابط من صفحة الدعم.", "The link was removed from support."));
      return true;
    } catch (error) {
      onToast(error instanceof Error && error.message ? error.message : t("تعذر حذف الرابط الآن.", "The link could not be deleted now."));
      return false;
    }
  };
  const reviewRequest = async (id: number, decision: "approved" | "rejected") => { try { await review.mutateAsync({ id, decision }); onToast(decision === "approved" ? t("تم اعتماد الاشتراك وإشعار المستخدم.", "Subscription approved and user notified.") : t("تم رفض الطلب.", "Request rejected.")); } catch { onToast(t("تعذر مراجعة الطلب.", "Could not review the request.")); } };
  const createInAppAd = async (input: { title: string; body: string; ctaLabel: string; placement: InAppAdvertisement["placement"]; destinationUrl?: string }) => { try { await createAd.mutateAsync(input); onToast(t("تم نشر الإعلان لحسابات Free.", "In-app ad published for Free accounts.")); } catch { onToast(t("تعذر نشر الإعلان.", "Could not publish the ad.")); } };
  const toggleAd = async (id: number, active: boolean) => { try { await setAdActive.mutateAsync({ id, active }); onToast(active ? t("تم تفعيل الإعلان.", "Advertisement activated.") : t("تم إيقاف الإعلان.", "Advertisement paused.")); } catch { onToast(t("تعذر تحديث الإعلان.", "Could not update the advertisement.")); } };
  const beginQuickEdit = (item: AdminRecentAddition) => { setEditingItem(item); setEditingTitle(item.title); setEditingDetail(item.detail ?? ""); setEditingAmount(item.amountEgp?.toString() ?? ""); setEditingCategory(item.category ?? ""); };
  const saveQuickEdit = () => {
    if (!editingItem || editingTitle.trim().length < 2) { onToast(t("اكتب عنوانًا واضحًا من حرفين على الأقل.", "Enter a clear title of at least two characters.")); return; }
    const amountEgp = editingItem.type === "expense" ? Number(editingAmount.replace(/,/g, "")) : undefined;
    if (editingItem.type === "expense" && (!Number.isFinite(amountEgp) || amountEgp! <= 0)) { onToast(t("أدخل مبلغًا صحيحًا أكبر من صفر.", "Enter a valid amount greater than zero.")); return; }
    onQuickEdit({ ...editingItem, title: editingTitle.trim(), detail: editingDetail.trim(), amountEgp, category: editingCategory.trim() || editingItem.category });
    setEditingItem(null);
    onToast(t("تم حفظ التعديل السريع.", "Quick edit saved."));
  };
  const open = (key: Section) => { if (key !== section) { setEditingItem(null); setSelectedEmails([]); setSection(key); } else scroll.current?.scrollTo({ y: detailY.current, animated: true }); };
  const submitPromoCode = async (input: { code: string; discountType: "percent" | "fixed"; discountValue: number; maxUses: number | null; expiresAt: string | null }) => {
    if (createPromoCode.isPending) return false;
    try {
      await createPromoCode.mutateAsync(input);
      const refreshed = await promoCodes.refetch();
      if (!(refreshed.data ?? []).some((item) => item.code === input.code)) throw new Error(t("تم الحفظ لكن الكود مش ظاهر في القائمة بعد. حدّث وحاول تاني.", "Saved, but the code is not in the refreshed list yet. Refresh and retry."));
      onToast(t(`اتحفظ الكود ${input.code}.`, `Code ${input.code} was saved.`));
      return true;
    } catch (error) {
      onToast(error instanceof Error && error.message ? error.message : t("تعذر حفظ الكود.", "Could not save the code."));
      return false;
    }
  };
  const togglePromoCode = async (id: number, active: boolean) => {
    try { await setPromoCodeActive.mutateAsync({ id, active }); onToast(active ? t("تم تفعيل الكود.", "Code enabled.") : t("تم إيقاف الكود.", "Code disabled.")); } catch { onToast(t("تعذر تحديث الكود.", "Could not update the code.")); }
  };
  const submitGrant = async (input: { emails: string[]; tier: "pro" | "elite"; durationDays: number | null; reason: string | null }): Promise<GrantManyResult | null> => {
    if (createGrant.isPending) return null;
    try {
      const outcome = await createGrant.mutateAsync({ emails: input.emails, tier: input.tier, durationDays: input.durationDays, reason: input.reason ?? undefined });
      const refreshed = await grants.refetch();
      const missing = input.emails.filter((email) => !(refreshed.data ?? []).some((item) => item.email === email && !item.revokedAt));
      const createdCount = outcome.created.length;
      if (createdCount && missing.length) throw new Error(t("تم المنح لكن مش ظاهر في القائمة بعد. حدّث وحاول تاني.", "Granted, but the list has not refreshed yet. Refresh and retry."));
      onToast(createdCount ? t(`تم منح ${createdCount} عضو اشتراك ${input.tier === "elite" ? "إيليت" : "برو"} وإرسال إشعار لكل واحد.`, `${createdCount} member(s) granted ${input.tier === "elite" ? "Elite" : "Pro"} and notified.`) : t("مفيش عضو اتاخدله منح. راجع الأسباب.", "No member was granted. Check the reasons."));
      return { created: createdCount, skipped: outcome.skipped };
    } catch (error) {
      onToast(error instanceof Error && error.message ? error.message : t("تعذر منح الاشتراك.", "Could not grant the subscription."));
      return null;
    }
  };
  const revokeGrantFor = async (id: number) => {
    try { await revokeGrant.mutateAsync({ id }); onToast(t("تم إلغاء الاشتراك الاستثنائي.", "Exceptional subscription revoked.")); } catch { onToast(t("تعذر إلغاء المنح.", "Could not revoke the grant.")); }
  };
  const cards: Array<{ key: Section; ar: string; en: string; hint: string; enHint: string }> = [
    { key: "users", ar: "المستخدمون", en: "Users", hint: "بحث · حالة الحساب", enHint: "Search · account status" },
    { key: "payments", ar: "المدفوعات والإيصالات", en: "Payments & receipts", hint: "طلبات · تفعيل أو رفض", enHint: "Requests · approve or reject" },
    { key: "plans", ar: "الخطط والاشتراكات", en: "Plans & subscriptions", hint: "الخطة والحالة", enHint: "Plan details and status" },
    { key: "promo", ar: "أكواد الخصم", en: "Discount codes", hint: "إنشاء · حالة · مين استخدم", enHint: "Create · status · usage" },
    { key: "grants", ar: "اشتراكات استثنائية", en: "Exceptional subscriptions", hint: "منح برو أو إيليت · إلغاء", enHint: "Grant Pro or Elite · revoke" },
    { key: "feedback", ar: "الرسائل والبلاغات", en: "Messages & feedback", hint: "الأسئلة والمقترحات", enHint: "Questions and suggestions" },
    { key: "notifications", ar: "الإشعارات", en: "Notifications", hint: "حملات · نتائج الإرسال", enHint: "Campaigns · send results" },
    { key: "stats", ar: "الإحصائيات", en: "Statistics", hint: "الاستخدام والتفاعل", enHint: "Usage and engagement" },
    { key: "content", ar: "المحتوى والدعم", en: "Content & support", hint: "إعلانات · روابط · صفحات", enHint: "Ads · links · pages" },
    { key: "audit", ar: "سجل الإدارة", en: "Admin log", hint: "القرارات والإجراءات", enHint: "Decisions and actions" },
    { key: "backups", ar: "النسخ الاحتياطية", en: "Backups", hint: "صحة النسخ · أرقام مجمّعة", enHint: "Backup health · aggregates" },
    { key: "errors", ar: "الأخطاء والبلاغات", en: "Bugs & reports", hint: "بلاغات المستخدمين", enHint: "Reports from users" },
  ];
  const visibleUsers = (users.data ?? []).filter((user) => `${user.fullName} ${user.email}`.toLowerCase().includes(userSearch.trim().toLowerCase()));
  const visiblePayments = (subscriptions.data ?? []).filter((item) => paymentStatus === "all" || item.status === paymentStatus);
  const activeCard = cards.find((item) => item.key === section);
  const rowDir = isArabic ? "row-reverse" : "row";
  const side = isArabic ? "right" : "left";
  const renderCards = (from: number, to?: number) => <View style={[styles.controlGrid, { flexDirection: rowDir }]}>{cards.slice(from, to).map((item) => <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected: section === item.key }} onPress={() => open(item.key)} style={[styles.controlCard, { flexDirection: rowDir }, (item.key === "backups" || item.key === "errors") && styles.controlProposed, section === item.key && styles.controlSelected]}><View style={{ flex: 1, minWidth: 0 }}><Text style={[styles.controlTitle, { textAlign: side }]}>{t(item.ar, item.en)}</Text><Text style={[styles.controlHint, { textAlign: side }]}>{t(item.hint, item.enHint)}</Text></View><MaterialIcons name={isArabic ? "chevron-left" : "chevron-right"} size={17} color={colors.cyan} /></Pressable>)}</View>;

  return <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
    <View style={[styles.controlHead, { flexDirection: rowDir }]}><Text style={styles.controlAccent}>{t("لوحة الإدارة", "Admin dashboard")}</Text><Text style={styles.controlBrand}>OMNI LIFE</Text></View>
    <View style={styles.controlHero}>
      <Text style={[styles.controlHeroTitle, { textAlign: side }]}>{t("مركز تحكم التطبيق", "App control center")}</Text>
      <Text style={[styles.controlSubtitle, { textAlign: side }]}>{t("شوف اللي محتاج قرار، وافتح أي قسم من نفس الشاشة.", "See what needs attention and open any section here.")}</Text>
    </View>
    <View style={[styles.controlGrid, { flexDirection: rowDir }]}>{([{ key: "payments", value: metrics.data?.pendingSubscriptions, label: t("طلبات اشتراك للمراجعة", "Subscription requests"), tint: colors.amber }, { key: "feedback", value: metrics.data?.pendingFeedback, label: t("رسائل جديدة", "New messages"), tint: colors.emerald }] as const).map((item) => <Pressable key={item.key} accessibilityRole="button" onPress={() => open(item.key)} style={styles.controlMetric}><Text style={[styles.controlMetricValue, { color: item.tint, textAlign: side }]}>{metrics.isError || item.value === undefined ? "–" : item.value.toLocaleString(isArabic ? "ar-EG" : "en")}</Text><Text style={[styles.controlHint, { textAlign: side }]}>{item.label}</Text></Pressable>)}</View>
    {metrics.isError && <Pressable accessibilityRole="button" onPress={() => { void metrics.refetch(); }}><Text style={styles.controlAccent}>{t("تعذّر تحميل الأرقام. حاول تاني", "Couldn’t load counts. Retry")}</Text></Pressable>}
    <Text accessibilityRole="header" style={[styles.controlSection, { textAlign: side }]}>{t("الحسابات والمدفوعات", "Accounts and payments")}</Text>
    {renderCards(0, 6)}
    <Text accessibilityRole="header" style={[styles.controlSection, { textAlign: side }]}>{t("متابعة التطبيق وإدارته", "Monitor and manage the app")}</Text>
    {renderCards(6)}
    <View onLayout={(event) => { detailY.current = event.nativeEvent.layout.y; }}>
      {activeCard && <View style={[styles.controlDetailHead, { flexDirection: rowDir }]}><Text style={styles.controlSection}>{t(activeCard.ar, activeCard.en)}</Text><Pressable accessibilityRole="button" onPress={() => { setSection(null); scroll.current?.scrollTo({ y: 0, animated: true }); }}><Text style={styles.controlAccent}>{t("كل الأقسام ↑", "All sections ↑")}</Text></Pressable></View>}
    {section === "users" && <Panel title={t("إدارة الحسابات", "Account management")}>
      <TextInput placeholder={t("ابحث باسم أو إيميل", "Search by name or email")} placeholderTextColor={colors.muted} value={userSearch} onChangeText={(next) => { setUserSearch(next); setSelectedEmails([]); }} style={[recentStyles.input, { textAlign: side }]} />
      <View style={accountStyles.toolbar}><Text style={styles.empty}>{t(`${selectedEmails.length} محدد`, `${selectedEmails.length} selected`)}</Text><Pressable disabled={busy || !visibleUsers.length || visibleUsers.length > 50 || users.isError || restrictions.isError} onPress={() => setSelectedEmails(selectedEmails.length === visibleUsers.length ? [] : visibleUsers.map((user) => user.email))} style={accountStyles.selectAll}><Text style={accountStyles.selectAllText}>{visibleUsers.length > 0 && selectedEmails.length === visibleUsers.length ? t("إلغاء تحديد الكل", "Clear all") : t("تحديد الكل", "Select all")}</Text></Pressable></View>
      {users.isLoading ? <Text style={styles.empty}>{t("جارٍ تحميل الحسابات…", "Loading accounts…")}</Text> : users.isError || restrictions.isError ? <Text style={styles.empty}>{t("تعذّر تحميل الحسابات أو حالتها.", "Could not load accounts or their status.")}</Text> : visibleUsers.length ? visibleUsers.map((user) => { const selected = selectedEmails.includes(user.email); return <Pressable key={user.email} onPress={() => { if (selected || selectedEmails.length < 50) toggleAccount(user.email); }} style={[accountStyles.row, selected && accountStyles.selected]}><View style={[accountStyles.check, selected && accountStyles.checked]}>{selected ? <MaterialIcons name="check" size={15} color={colors.canvas} /> : null}</View><View style={{ flex: 1 }}><Text style={accountStyles.name}>{user.fullName}</Text><Text style={accountStyles.email}>{user.email}</Text></View>{blockedEmails.has(user.email) ? <Text style={accountStyles.blockedBadge}>{t("موقوف", "Suspended")}</Text> : null}{user.isCompedFree ? <Text style={accountStyles.badge}>{t("مجاني", "Free")}</Text> : null}<Pressable disabled={setBlocked.isPending || restrictions.isError || restrictions.isLoading} onPress={() => confirmToggleBlocked(user.email, !blockedEmails.has(user.email))} style={({ pressed }) => [accountStyles.blockButton, blockedEmails.has(user.email) && accountStyles.blockButtonActive, (pressed || setBlocked.isPending) && styles.pressed]}><MaterialIcons name={blockedEmails.has(user.email) ? "lock-open" : "lock"} size={15} color={blockedEmails.has(user.email) ? colors.cyan : colors.amber} /></Pressable></Pressable>; }) : <Text style={styles.empty}>{userSearch.trim() ? t("مفيش حساب مطابق للبحث.", "No matching accounts.") : t("لا توجد حسابات يدوية قابلة للإدارة.", "No manual accounts are available.")}</Text>}
      <Pressable disabled={busy || !selectedEmails.length || users.isError || restrictions.isError} onPress={confirmDeleteAccounts} style={({ pressed }) => [accountStyles.deleteButton, (!selectedEmails.length || busy || pressed) && styles.pressed]}><MaterialIcons name="delete-forever" size={17} color={colors.ink} /><Text style={accountStyles.deleteText}>{deleteAccounts.isPending ? t("جارٍ الحذف…", "Deleting…") : t("حذف الحسابات المحددة", "Delete selected accounts")}</Text></Pressable>
      {deleteAccounts.data?.results?.length ? <View style={accountStyles.results}>{deleteAccounts.data.results.map((result) => <Text key={result.email} style={[accountStyles.result, { color: result.deleted ? colors.emerald : colors.coral }]}>{result.deleted ? "✓" : "!"} {result.email} · {result.deleted ? t("تم الحذف", "Deleted") : result.error}</Text>)}</View> : null}
    </Panel>}

    {section === "stats" && <><Panel title={t("تشغيل سريع", "Operational overview")}><View style={styles.operationGrid}><Operation icon="campaign" value={metrics.data?.manualUsers ?? "–"} label={t("سجلات الحسابات اليدوية", "Manual account records")} color={colors.cyan} onPress={() => open("users")} /><Operation icon="ads-click" value={metrics.data?.oauthUsers ?? "–"} label={t("سجلات المستخدمين", "User records")} color={colors.emerald} onPress={() => open("users")} /><Operation icon="support-agent" value={metrics.data?.pendingSubscriptions ?? "–"} label={t("طلبات اشتراك منتظرة", "Pending subscription requests")} color={colors.purple} onPress={() => open("payments")} /><Operation icon="mark-email-unread" value={metrics.data?.pendingFeedback ?? "–"} label={t("تحتاج متابعة", "Need attention")} color={colors.amber} onPress={() => open("feedback")} /></View><Pressable disabled={busy} onPress={() => { void refreshAll(); }} style={({ pressed }) => [styles.refreshAll, (pressed || busy) && styles.pressed]}><MaterialIcons name="sync" size={16} color={colors.canvas} /><Text style={styles.refreshAllText}>{busy ? t("جارٍ التحديث…", "Refreshing…") : t("تحديث بيانات التحكم", "Refresh operational data")}</Text></Pressable></Panel>

    <Panel title={t("الإضافات الحديثة على جهازك", "Recent additions on this device")}>
      {editingItem ? <View style={recentStyles.editor}><Text style={recentStyles.editorTitle}>{t("تعديل سريع", "Quick edit")} · {recentLabel(editingItem.type, isArabic)}</Text><TextInput value={editingTitle} onChangeText={setEditingTitle} placeholder={t("العنوان", "Title")} placeholderTextColor={colors.muted} style={recentStyles.input} textAlign={isArabic ? "right" : "left"} />{editingItem.type === "expense" ? <><TextInput value={editingAmount} onChangeText={setEditingAmount} placeholder={t("المبلغ بالجنيه", "Amount in EGP")} placeholderTextColor={colors.muted} keyboardType="decimal-pad" style={recentStyles.input} textAlign={isArabic ? "right" : "left"} /><TextInput value={editingCategory} onChangeText={setEditingCategory} placeholder={t("التصنيف", "Category")} placeholderTextColor={colors.muted} style={recentStyles.input} textAlign={isArabic ? "right" : "left"} /></> : <TextInput value={editingDetail} onChangeText={setEditingDetail} placeholder={t("تفاصيل اختيارية", "Optional details")} placeholderTextColor={colors.muted} multiline style={[recentStyles.input, recentStyles.details]} textAlign={isArabic ? "right" : "left"} textAlignVertical="top" />}<View style={recentStyles.actions}><Pressable onPress={() => setEditingItem(null)} style={recentStyles.cancel}><Text style={recentStyles.cancelText}>{t("إلغاء", "Cancel")}</Text></Pressable><Pressable onPress={saveQuickEdit} style={recentStyles.save}><Text style={recentStyles.saveText}>{t("حفظ", "Save")}</Text></Pressable></View></View> : null}
      {recentItems.length ? recentItems.slice(0, 8).map((item) => <View key={`${item.type}-${item.id}`} style={recentStyles.row}><View style={[recentStyles.typeIcon, { backgroundColor: recentTint(item.type) }]}><MaterialIcons name={recentIcon(item.type)} size={16} color={colors.ink} /></View><View style={{ flex: 1 }}><Text style={recentStyles.itemTitle}>{item.title}</Text><Text numberOfLines={1} style={recentStyles.itemMeta}>{item.type === "expense" ? `${item.amountEgp?.toLocaleString(isArabic ? "ar-EG" : "en-US")} ${t("ج.م", "EGP")} · ${item.category ?? ""}` : item.detail || recentLabel(item.type, isArabic)}</Text></View><Pressable onPress={() => beginQuickEdit(item)} style={recentStyles.edit}><MaterialIcons name="edit" size={15} color={colors.cyan} /><Text style={recentStyles.editText}>{t("تعديل", "Edit")}</Text></Pressable></View>) : <Text style={styles.empty}>{t("ستظهر هنا أحدث المهام والعادات والأفكار والمصروفات المضافة.", "The newest tasks, habits, ideas, and expenses will appear here.")}</Text>}
    </Panel></>}

    {section === "notifications" && <><CampaignComposer isArabic={isArabic} t={t} busy={campaignBusy} onCreate={onCreateCampaign} /><Panel title={t("حملات الإشعارات", "Notification campaigns")}>{campaigns.isError ? <Text style={styles.empty}>{t("تعذّر تحميل الحملات.", "Could not load campaigns.")}</Text> : campaigns.data?.map((item) => <Text key={item.id} style={styles.listText}>{`${item.title} · ${campaignStatusLabel(item.status, isArabic)}`}</Text>)}</Panel><Panel title={t("تفاعل روابط حملات الإشعارات", "Push campaign link engagement")}>{campaigns.isLoading ? <Text style={styles.empty}>{t("جارٍ تحميل إحصاءات الحملات…", "Loading campaign analytics…")}</Text> : linkedCampaigns.length ? linkedCampaigns.map((campaign) => { const rate = campaign.recipients > 0 ? Math.round((campaign.linkClicks / campaign.recipients) * 100) : 0; return <View key={campaign.id} style={styles.engagementCard}><View style={styles.engagementHead}><View style={{ flex: 1 }}><Text style={styles.requestTitle}>{campaign.title}</Text><Text numberOfLines={1} style={styles.meta}>{campaign.destinationUrl}</Text></View><View style={styles.engagementRate}><Text style={styles.engagementRateText}>{rate}%</Text><Text style={styles.engagementRateLabel}>{t("معدل النقر", "Click rate")}</Text></View></View><View style={styles.engagementGrid}><EngagementMetric icon="touch-app" value={campaign.linkClicks} label={t("نقرات فريدة", "Unique taps")} color={colors.cyan} /><EngagementMetric icon="send" value={campaign.recipients} label={t("تم الاستلام", "Delivered")} color={colors.emerald} /></View></View>; }) : <Text style={styles.empty}>{t("ستظهر إحصاءات النقر بعد إرسال حملة تحتوي على رابط.", "Link analytics appear after a campaign with a destination URL is sent.")}</Text>}</Panel></>}

    {section === "content" && <>{ads.isLoading || links.isLoading ? <Text style={styles.empty}>{t("جاري التحميل…", "Loading…")}</Text> : null}{ads.isError || links.isError ? <Pressable accessibilityRole="button" onPress={() => { void refreshAll(); }}><Text style={styles.controlAccent}>{t("تعذّر تحميل بعض بيانات المحتوى. حاول تاني", "Some content could not load. Retry")}</Text></Pressable> : null}{ads.isSuccess && <AdminAdvertisingPanel isArabic={isArabic} busy={busy} ads={(ads.data ?? []) as InAppAdvertisement[]} onCreate={(input) => { void createInAppAd(input); }} onSetActive={(id, active) => { void toggleAd(id, active); }} />}
    <Text style={styles.empty}>{t("تعديلات صفحات المساعدة هنا على الجهاز ده بس. روابط الدعم والإعلانات لها إعدادات منفصلة.", "Help page edits stay on this device. Support links and ads are managed separately.")}</Text>
    <AdminLocalInformationEditor isArabic={isArabic} informationContent={informationContent} onSaveInformationContent={onSaveInformationContent} />
    {links.isSuccess && <AdminSupportLinksPanel isArabic={isArabic} links={links.data ?? []} isSaving={addLink.isPending || updateLink.isPending} pendingLinkId={updateLink.isPending ? updateLink.variables?.id ?? null : deleteLink.isPending ? deleteLink.variables?.id ?? null : null} onAdd={submitLink} onUpdate={updateSupportLink} onDelete={removeSupportLink} />}</>}

    {section === "stats" && <Panel title={t("أكثر الميزات استخدامًا", "Most-used features")}>{metrics.data?.topFeatures?.length ? metrics.data.topFeatures.map((item) => <View key={item.feature} style={styles.listRow}><Text style={styles.count}>{item.total}</Text><Text style={styles.listText}>{item.feature}</Text></View>) : <Text style={styles.empty}>{t("ستظهر البيانات بعد استخدام الميزات.", "Usage data will appear after features are used.")}</Text>}</Panel>}

    {section === "payments" && <Panel title={t("طلبات الاشتراك", "Subscription requests")}><View style={[styles.controlFilters, { flexDirection: rowDir }]}>{(["pending", "approved", "rejected", "all"] as const).map((kind) => <Pressable accessibilityRole="button" accessibilityState={{ selected: paymentStatus === kind }} key={kind} onPress={() => setPaymentStatus(kind)} style={[styles.controlFilter, paymentStatus === kind && styles.controlSelected]}><Text style={styles.controlAccent}>{kind === "pending" ? t("منتظرة", "Pending") : kind === "approved" ? t("مقبولة", "Approved") : kind === "rejected" ? t("مرفوضة", "Rejected") : t("الكل", "All")}</Text></Pressable>)}</View>{subscriptions.isLoading ? <Text style={styles.empty}>{t("جاري تحميل الطلبات…", "Loading requests…")}</Text> : subscriptions.isError ? <Text style={styles.empty}>{t("تعذّر تحميل الطلبات.", "Could not load requests.")}</Text> : visiblePayments.length ? visiblePayments.map((request) => <View key={request.id} style={styles.request}><View style={styles.requestHead}><View style={{ flex: 1 }}><Text style={styles.requestTitle}>{request.userName} · {request.plan}</Text><Text style={styles.meta}>{request.amountEgp} EGP · {request.paymentMethod} · {request.senderPhone}</Text><Text style={styles.meta}>{request.status}</Text></View><Text style={[styles.status, request.status === "pending" ? { color: colors.amber } : request.status === "approved" ? { color: colors.emerald } : { color: colors.coral }]}>{request.status}</Text></View>{request.receiptUrl ? <Image source={{ uri: request.receiptUrl.startsWith("http") ? request.receiptUrl : `${getApiBaseUrl()}${request.receiptUrl}` }} style={styles.receipt} /> : null}{request.status === "pending" ? <View style={styles.actions}><Pressable onPress={() => { void reviewRequest(request.id, "rejected"); }} style={styles.reject}><Text style={styles.rejectText}>{t("رفض", "Reject")}</Text></Pressable><Pressable onPress={() => { void reviewRequest(request.id, "approved"); }} style={styles.approve}><Text style={styles.approveText}>{t("اعتماد", "Approve")}</Text></Pressable></View> : null}</View>) : <Text style={styles.empty}>{t("لا توجد طلبات اشتراك.", "No subscription requests.")}</Text>}</Panel>}

    {section === "feedback" && <Panel title={t("الأسئلة والمقترحات", "Questions & suggestions")}>{feedback.isLoading ? <Text style={styles.empty}>{t("جاري تحميل الرسائل…", "Loading messages…")}</Text> : feedback.isError ? <Text style={styles.empty}>{t("تعذّر تحميل الرسائل.", "Could not load messages.")}</Text> : feedback.data?.length ? feedback.data.map((item) => <View key={item.id} style={styles.feedback}><Text style={styles.requestTitle}>{item.userName} · {item.type}</Text><Text style={styles.message}>{item.message}</Text><View style={styles.actions}>{item.status !== "resolved" ? <Pressable onPress={() => { void updateFeedback(item.id, "resolved"); }} style={styles.resolve}><Text style={styles.resolveText}>{t("تم الحل", "Resolve")}</Text></Pressable> : null}{item.status === "new" ? <Pressable onPress={() => { void updateFeedback(item.id, "read"); }} style={styles.mark}><Text style={styles.markText}>{t("تمت القراءة", "Mark read")}</Text></Pressable> : null}</View></View>) : <Text style={styles.empty}>{t("لا توجد رسائل حتى الآن.", "No feedback yet.")}</Text>}</Panel>}

    {section === "plans" && <Panel title={t("الخطط الحالية", "Current plans")}>{Object.values(SUBSCRIPTION_PLANS).filter((plan) => plan.tier !== "comped").map((plan) => <View style={styles.listRow} key={plan.tier}><Text style={styles.listText}>{isArabic ? { free: "مجاني", pro_monthly: "برو شهري", pro_annual: "برو سنوي", lifetime: "مدى الحياة", comped: "برو مجاني" }[plan.tier] : plan.title}</Text><Text style={styles.count}>{plan.fullAccess ? t("وصول كامل", "Full access") : t("خطة أساسية", "Basic plan")}</Text></View>)}<Text style={styles.empty}>{t("إدارة الطلبات في كارت المدفوعات. تعديل الخطط مش متاح هنا.", "Review requests in Payments. Plans are not editable here.")}</Text></Panel>}
    {section === "promo" && <AdminPromoCodesPanel isArabic={isArabic} codes={(promoCodes.data ?? []) as PromoCodeListItem[]} redemptions={(promoRedemptions.data ?? []) as PromoRedemptionItem[]} isLoading={promoCodes.isLoading || promoRedemptions.isLoading} isError={promoCodes.isError || promoRedemptions.isError} isSaving={createPromoCode.isPending} pendingId={setPromoCodeActive.isPending ? setPromoCodeActive.variables?.id ?? null : null} onCreate={submitPromoCode} onSetActive={(id, active) => { void togglePromoCode(id, active); }} />}
    {section === "grants" && <AdminSubscriptionGrantsPanel isArabic={isArabic} grants={(grants.data ?? []) as GrantListItem[]} candidates={(grantCandidates.data ?? []) as MemberCandidate[]} isLoading={grants.isLoading || grantCandidates.isLoading} isError={grants.isError || grantCandidates.isError} isSaving={createGrant.isPending} pendingId={revokeGrant.isPending ? revokeGrant.variables?.id ?? null : null} onCreate={submitGrant} onRevoke={(id) => { void revokeGrantFor(id); }} />}
    {section === "audit" && <Panel title={t("سجل الإدارة", "Admin log")}>{audit.isLoading ? <Text style={styles.empty}>{t("جاري تحميل السجل…", "Loading the log…")}</Text> : audit.isError ? <Text style={styles.empty}>{t("تعذّر تحميل السجل.", "Could not load the log.")}</Text> : audit.data?.length ? audit.data.map((item) => <View style={styles.listRow} key={item.id}><Text style={styles.listText}>{item.action} · {item.targetType}</Text><Text style={styles.meta}>{new Date(item.createdAt).toLocaleString(isArabic ? "ar-EG" : "en")}</Text></View>) : <Text style={styles.empty}>{t("مفيش إجراءات مسجلة لسه.", "No recorded actions yet.")}</Text>}</Panel>}
    {section === "errors" && <Panel title={t("بلاغات المستخدمين", "User reports")}>
      {bugReports.isLoading ? <Text style={styles.empty}>{t("جاري التحميل…", "Loading…")}</Text> : bugReports.isError ? <Text style={styles.empty}>{t("تعذّر تحميل البلاغات.", "Could not load the reports.")}</Text> : (bugReports.data ?? []).length === 0 ? <Text style={styles.empty}>{t("مفيش بلاغات لسه.", "No reports yet.")}</Text> : (bugReports.data ?? []).map((report) => (
        <View key={report.id} style={{ gap: 6, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: "#17303F" }}>
          <View style={styles.listRow}>
            <Text style={styles.listText}>{report.kind === "bug" ? t("عطل", "Bug") : t("اقتراح", "Suggestion")} · {report.status}</Text>
            <Text style={styles.empty}>{new Date(report.createdAt).toLocaleDateString(isArabic ? "ar-EG" : "en-GB")}</Text>
          </View>
          <Text style={styles.listText}>{report.message}</Text>
          <Text style={styles.empty}>{[report.platform, report.deviceModel, report.appVersion && `v${report.appVersion}`, report.appBuild && `(${report.appBuild})`].filter(Boolean).join(" · ")}</Text>
          <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
            {(["new", "in_review", "fixed", "closed"] as const).map((status) => (
              <Pressable key={status} disabled={setBugReportStatus.isPending} onPress={() => setBugReportStatus.mutate({ id: report.id, status })} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: report.status === status ? colors.cyan : "#204057" }}>
                <Text style={[styles.listText, report.status === status && { color: colors.cyan }]}>{status === "new" ? t("جديد", "New") : status === "in_review" ? t("مراجعة", "In review") : status === "fixed" ? t("اتصلّح", "Fixed") : t("مقفول", "Closed")}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </Panel>}

    {section === "backups" && <Panel title={t("صحة النسخ الاحتياطية", "Backup health")}>
      <Text style={styles.empty}>{t("أرقام مجمّعة بس — مفيش إيميلات ولا محتوى نسخ.", "Aggregates only — no emails and no backup contents.")}</Text>
      {backupOverview.isLoading ? <Text style={styles.empty}>{t("جاري الحساب…", "Counting…")}</Text> : backupOverview.isError || !backupOverview.data?.available ? <Text style={styles.empty}>{t("تعذّر قراءة حالة النسخ دلوقتي.", "Could not read backup health right now.")}</Text> : (
        <View style={styles.listRow}>
          <Text style={styles.listText}>{t("حسابات عندها نسخة", "Accounts with a copy")}</Text>
          <Text style={styles.controlAccent}>{backupOverview.data.accounts}</Text>
        </View>
      )}
      {backupOverview.data?.available ? <>
        <View style={styles.listRow}><Text style={styles.listText}>{t("آخر نسخة اتحفظت", "Last backup")}</Text><Text style={styles.listText}>{backupOverview.data.lastBackupAt ? new Date(backupOverview.data.lastBackupAt).toLocaleString(isArabic ? "ar-EG" : "en-GB") : "—"}</Text></View>
        <View style={styles.listRow}><Text style={styles.listText}>{t("اتحدّثوا آخر ٧ أيام", "Updated in the last 7 days")}</Text><Text style={styles.listText}>{backupOverview.data.activeLastWeek}</Text></View>
        <View style={styles.listRow}><Text style={styles.listText}>{t("إجمالي الحجم", "Total size")}</Text><Text style={styles.listText}>{formatBackupBytes(backupOverview.data.totalBytes)}</Text></View>
        <View style={styles.listRow}><Text style={styles.listText}>{t("متوسط حجم النسخة", "Average size")}</Text><Text style={styles.listText}>{formatBackupBytes(backupOverview.data.averageBytes)}</Text></View>
        <View style={styles.listRow}><Text style={styles.listText}>{t("أكبر نسخة", "Largest copy")}</Text><Text style={styles.listText}>{formatBackupBytes(backupOverview.data.largestBytes)}</Text></View>
      </> : null}
    </Panel>}
    {section === "errors" && <Panel title={t("تقارير الأخطاء", "Error reports")}><Text style={styles.controlAccent}>{t("مش متاح في مركز التحكم حاليًا", "Not available in admin yet")}</Text><Text style={styles.empty}>{t("ما فيش خدمة تقارير أعطال مربوطة حاليًا. أسئلة الناس ومقترحاتهم موجودة في الرسائل.", "No crash reporting source is connected. User questions and suggestions are in Messages.")}</Text></Panel>}
    </View>
  </ScrollView>;
}

function Operation({ icon, value, label, color, onPress }: { icon: keyof typeof MaterialIcons.glyphMap; value: number | string; label: string; color: string; onPress: () => void }) { return <Pressable accessibilityRole="button" onPress={onPress} style={styles.operation}><MaterialIcons name={icon} size={17} color={color} /><Text style={[styles.operationValue, { color }]}>{value}</Text><Text style={styles.operationLabel}>{label}</Text></Pressable>; }
function EngagementMetric({ icon, value, label, color }: { icon: keyof typeof MaterialIcons.glyphMap; value: number; label: string; color: string }) { return <View style={styles.engagementMetric}><MaterialIcons name={icon} size={16} color={color} /><Text style={[styles.engagementValue, { color }]}>{value}</Text><Text style={styles.engagementLabel}>{label}</Text></View>; }
function Panel({ title, children }: { title: string; children: React.ReactNode }) { return <View style={styles.panel}><Text style={styles.panelTitle}>{title}</Text>{children}</View>; }

function recentLabel(type: AdminRecentAddition["type"], isArabic: boolean) { const labels = isArabic ? { task: "مهمة", habit: "عادة", idea: "فكرة", expense: "مصروف" } : { task: "Task", habit: "Habit", idea: "Idea", expense: "Expense" }; return labels[type]; }
function recentIcon(type: AdminRecentAddition["type"]): keyof typeof MaterialIcons.glyphMap { return type === "task" ? "task-alt" : type === "habit" ? "local-fire-department" : type === "idea" ? "lightbulb" : "receipt-long"; }
function recentTint(type: AdminRecentAddition["type"]) { return type === "task" ? "rgba(45,212,191,0.18)" : type === "habit" ? "rgba(242,193,78,0.18)" : type === "idea" ? "rgba(63,156,147,0.18)" : "rgba(94,234,212,0.18)"; }

const recentStyles = StyleSheet.create({
  row: { minHeight: 57, flexDirection: "row", alignItems: "center", gap: 8, padding: 8, borderRadius: 11, backgroundColor: "rgba(255,255,255,0.035)" }, typeIcon: { width: 31, height: 31, borderRadius: 10, alignItems: "center", justifyContent: "center" }, itemTitle: { color: colors.ink, fontSize: 10, fontWeight: "900", textAlign: "right" }, itemMeta: { color: colors.muted, fontSize: 8, marginTop: 3, textAlign: "right" }, edit: { minHeight: 30, paddingHorizontal: 8, borderRadius: 8, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3, backgroundColor: "rgba(45,212,191,0.10)", borderWidth: 1, borderColor: "rgba(45,212,191,0.24)" }, editText: { color: colors.cyan, fontSize: 8, fontWeight: "900" }, editor: { gap: 7, padding: 10, borderRadius: 12, backgroundColor: "rgba(45,212,191,0.06)", borderWidth: 1, borderColor: "rgba(45,212,191,0.24)" }, editorTitle: { color: colors.cyan, fontSize: 10, fontWeight: "900", textAlign: "right" }, input: { minHeight: 38, paddingHorizontal: 9, color: colors.ink, fontSize: 10, borderRadius: 9, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.canvas }, details: { minHeight: 62, paddingTop: 8 }, actions: { flexDirection: "row", justifyContent: "flex-end", gap: 7 }, cancel: { minHeight: 32, paddingHorizontal: 11, borderRadius: 8, justifyContent: "center", backgroundColor: "rgba(255,255,255,0.06)" }, cancelText: { color: colors.muted, fontSize: 9, fontWeight: "900" }, save: { minHeight: 32, paddingHorizontal: 14, borderRadius: 8, justifyContent: "center", backgroundColor: colors.emerald }, saveText: { color: colors.canvas, fontSize: 9, fontWeight: "900" },
  });

const accountStyles = StyleSheet.create({
  blockButton: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(242,193,78,0.12)", borderWidth: 1, borderColor: "rgba(242,193,78,0.34)", marginLeft: 6 }, blockButtonActive: { backgroundColor: "rgba(45,212,191,0.12)", borderColor: "rgba(45,212,191,0.34)" }, blockedBadge: { color: colors.coral, fontSize: 8, fontWeight: "900", paddingHorizontal: 6, paddingVertical: 3, borderRadius: 7, backgroundColor: "rgba(239,83,80,0.14)", marginLeft: 6 },
  toolbar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }, selectAll: { minHeight: 30, paddingHorizontal: 9, borderRadius: 8, justifyContent: "center", backgroundColor: "rgba(45,212,191,0.10)", borderWidth: 1, borderColor: "rgba(45,212,191,0.24)" }, selectAllText: { color: colors.cyan, fontSize: 9, fontWeight: "900" }, row: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 9, padding: 9, borderRadius: 11, backgroundColor: "rgba(255,255,255,0.035)", borderWidth: 1, borderColor: "transparent" }, selected: { borderColor: "rgba(45,212,191,0.52)", backgroundColor: "rgba(45,212,191,0.09)" }, check: { width: 23, height: 23, borderRadius: 7, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.muted }, checked: { borderColor: colors.cyan, backgroundColor: colors.cyan }, name: { color: colors.ink, fontSize: 10, fontWeight: "900", textAlign: "right" }, email: { color: colors.muted, fontSize: 8, marginTop: 2, textAlign: "right" }, badge: { color: colors.emerald, fontSize: 8, fontWeight: "900" }, deleteButton: { minHeight: 40, borderRadius: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: colors.coral }, deleteText: { color: colors.ink, fontSize: 10, fontWeight: "900" }, results: { gap: 4, padding: 8, borderRadius: 9, backgroundColor: "rgba(7,17,31,0.55)" }, result: { fontSize: 8, textAlign: "right" },
});

const styles = StyleSheet.create({
  controlHead: { alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderColor: "#20384D", paddingBottom: 10 },
  controlAccent: { color: colors.emerald, fontWeight: "800", fontSize: 12 }, controlBrand: { color: "#C6DCE8", fontWeight: "900", fontSize: 11, letterSpacing: 1 },
  controlHero: { gap: 4, paddingVertical: 5 }, controlHeroTitle: { color: colors.ink, fontSize: 25, fontWeight: "900" }, controlSubtitle: { color: "#AEC1D2", fontSize: 12, lineHeight: 21 },
  controlGrid: { flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 }, controlMetric: { width: "48.75%", borderWidth: 1, borderColor: "#204057", backgroundColor: "#0D2033", borderRadius: 14, padding: 10 }, controlMetricValue: { fontSize: 22, fontWeight: "900" },
  controlSection: { color: colors.ink, fontSize: 15, fontWeight: "900", marginTop: 6 },
  controlCard: { width: "48.75%", minHeight: 68, alignItems: "center", gap: 3, borderWidth: 1, borderColor: "#204057", backgroundColor: "#0D2033", borderRadius: 14, padding: 8 }, controlProposed: { borderColor: "#555849" }, controlSelected: { borderColor: colors.cyan, backgroundColor: "#102D40" },
  controlTitle: { color: colors.ink, fontSize: 12, fontWeight: "800", lineHeight: 18 }, controlHint: { color: "#9DB4C7", fontSize: 10, lineHeight: 16 },
  controlDetailHead: { alignItems: "center", justifyContent: "space-between", marginVertical: 10, gap: 10 }, controlFilters: { flexWrap: "wrap", gap: 5 }, controlFilter: { borderWidth: 1, borderColor: "#264359", borderRadius: 8, padding: 6 },
  content: { padding: 16, paddingBottom: 110, gap: 12 }, hero: { flexDirection: "row", alignItems: "center", gap: 10, padding: 15, borderRadius: 18, borderWidth: 1, borderColor: "rgba(45,212,191,0.32)", backgroundColor: colors.card }, heroIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.cyan }, title: { color: colors.ink, fontSize: 18, fontWeight: "900", textAlign: "right" }, subtitle: { color: colors.muted, fontSize: 10, marginTop: 3, textAlign: "right" }, refresh: { width: 36, height: 36, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.10)", borderWidth: 1, borderColor: "rgba(45,212,191,0.30)" }, metricGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, metric: { width: "48.5%", minHeight: 76, padding: 10, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: "rgba(255,255,255,0.06)" }, metricValue: { fontSize: 18, fontWeight: "900", marginTop: 5 }, metricLabel: { color: colors.muted, fontSize: 9, marginTop: 3, textAlign: "right" }, panel: { gap: 9, padding: 13, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: "rgba(255,255,255,0.06)" }, panelTitle: { color: colors.ink, fontSize: 13, fontWeight: "900", textAlign: "right" }, operationGrid: { flexDirection: "row", flexWrap: "wrap", gap: 7 }, operation: { width: "48.5%", minHeight: 70, borderRadius: 12, padding: 9, backgroundColor: "rgba(255,255,255,0.035)", borderWidth: 1, borderColor: "rgba(255,255,255,0.055)" }, operationValue: { fontSize: 17, fontWeight: "900", marginTop: 4 }, operationLabel: { color: colors.muted, fontSize: 8, fontWeight: "800", marginTop: 2, textAlign: "right" }, refreshAll: { minHeight: 40, borderRadius: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: colors.cyan }, refreshAllText: { color: colors.canvas, fontSize: 10, fontWeight: "900" }, engagementCard: { gap: 9, padding: 10, borderRadius: 12, backgroundColor: "rgba(45,212,191,0.055)", borderWidth: 1, borderColor: "rgba(45,212,191,0.19)" }, engagementHead: { flexDirection: "row", alignItems: "flex-start", gap: 8 }, engagementRate: { minWidth: 54, paddingVertical: 6, paddingHorizontal: 5, borderRadius: 9, alignItems: "center", backgroundColor: "rgba(94,234,212,0.12)" }, engagementRateText: { color: colors.emerald, fontSize: 14, fontWeight: "900" }, engagementRateLabel: { color: colors.muted, fontSize: 7, marginTop: 2 }, engagementGrid: { flexDirection: "row", gap: 7 }, engagementMetric: { flex: 1, minHeight: 52, padding: 8, borderRadius: 9, backgroundColor: "rgba(7,17,31,0.55)", alignItems: "center", justifyContent: "center" }, engagementValue: { fontSize: 14, fontWeight: "900", marginTop: 3 }, engagementLabel: { color: colors.muted, fontSize: 8, fontWeight: "800", marginTop: 2, textAlign: "center" }, listRow: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 34, paddingHorizontal: 8, borderRadius: 9, backgroundColor: "rgba(255,255,255,0.035)" }, listText: { flex: 1, color: colors.ink, fontSize: 10, fontWeight: "800", textAlign: "right" }, count: { color: colors.cyan, fontSize: 11, fontWeight: "900" }, empty: { color: colors.muted, fontSize: 10, textAlign: "right" }, request: { gap: 8, padding: 10, borderRadius: 11, backgroundColor: "rgba(255,255,255,0.035)" }, requestHead: { flexDirection: "row", gap: 8 }, requestTitle: { color: colors.ink, fontSize: 11, fontWeight: "900", textAlign: "right" }, meta: { color: colors.muted, fontSize: 9, marginTop: 2, textAlign: "right" }, status: { fontSize: 9, fontWeight: "900" }, receipt: { height: 170, width: "100%", borderRadius: 9, backgroundColor: "#071522" }, actions: { flexDirection: "row", justifyContent: "flex-end", gap: 7 }, approve: { minHeight: 32, paddingHorizontal: 12, borderRadius: 9, justifyContent: "center", backgroundColor: colors.emerald }, approveText: { color: "#062C3A", fontSize: 10, fontWeight: "900" }, reject: { minHeight: 32, paddingHorizontal: 12, borderRadius: 9, justifyContent: "center", backgroundColor: "rgba(239,83,80,0.14)", borderWidth: 1, borderColor: "rgba(239,83,80,0.35)" }, rejectText: { color: colors.coral, fontSize: 10, fontWeight: "900" }, feedback: { gap: 6, padding: 10, borderRadius: 11, backgroundColor: "rgba(255,255,255,0.035)" }, message: { color: colors.muted, fontSize: 10, lineHeight: 15, textAlign: "right" }, resolve: { minHeight: 30, paddingHorizontal: 10, borderRadius: 8, justifyContent: "center", backgroundColor: "rgba(94,234,212,0.13)" }, resolveText: { color: colors.emerald, fontSize: 9, fontWeight: "900" }, mark: { minHeight: 30, paddingHorizontal: 10, borderRadius: 8, justifyContent: "center", backgroundColor: "rgba(45,212,191,0.13)" }, markText: { color: colors.cyan, fontSize: 9, fontWeight: "900" }, typeRow: { flexDirection: "row", gap: 7 }, type: { minHeight: 32, paddingHorizontal: 10, borderRadius: 9, borderWidth: 1, borderColor: colors.border, justifyContent: "center" }, typeActive: { backgroundColor: "rgba(45,212,191,0.14)", borderColor: "rgba(45,212,191,0.65)" }, typeText: { color: colors.ink, fontSize: 10, fontWeight: "800" }, input: { minHeight: 42, paddingHorizontal: 10, color: colors.ink, fontSize: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: "#071522" }, add: { minHeight: 40, borderRadius: 10, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6, backgroundColor: colors.cyan }, addText: { color: colors.canvas, fontSize: 10, fontWeight: "900" }, pressed: { opacity: 0.7 },
});
