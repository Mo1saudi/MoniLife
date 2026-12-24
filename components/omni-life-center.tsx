import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import * as Haptics from "expo-haptics";
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Alert, AppState, ActivityIndicator, Image, Modal, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Switch, TextInput, View, Platform, Linking, Share, useWindowDimensions } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScreenContainer } from "@/components/screen-container";
import { FixedBackControl } from "@/components/fixed-back-control";
import { compactShellStyles } from "@/components/compact-shell-styles";
import { frictionLoadingStyles } from "@/components/friction-loading-styles";
import { NativeDateTimePicker } from "@/components/native-date-time-picker";
import { InAppAdSlot } from "@/components/in-app-ad-slot";
import { ContactReminderEditor, type ContactReminderDraft } from "@/components/contact-reminder-editor";
import { RecurringFinanceEditor, type RecurringFinanceDraft, type RecurringFinanceKind } from "@/components/recurring-finance-editor";
import { TaskHabitEditor, type HabitDraftInput, type PlannerMode, type TaskDraftInput } from "@/components/task-habit-editor";
import { FocusedDashboard } from "@/components/home/focused-dashboard";
import { HintsTour } from "@/components/hints-tour";
import { loadHintsSeen, markHintsSeen } from "@/lib/hints";
import { HABIT_TEMPLATE_GROUPS, firstReminderTime, templatesForGroup, type HabitTemplate, type HabitTemplateGroup } from "@/lib/habit-templates";
import { CommunityView } from "@/components/community-view";
import { AdminDashboardView, type AdminRecentAddition } from "@/components/admin-dashboard-view";
import { SubscriptionPaywall } from "@/components/premium/subscription-paywall";
import { ManualAccessGate } from "@/components/manual-access-gate";
import { consumeAndroidTaskWidgetAction, consumeAppShortcutRoute, refreshAndroidTaskWidget, updateAndroidTaskWidget } from "@/lib/task-widget";
import { BulkCaptureReview } from "@/components/bulk-capture-review";
import { parseBulkCapture, type BulkCaptureDraft } from "@/lib/bulk-capture";
import { parseQuickAdd } from "@/lib/quick-add-intent";
import { saveManualMetric } from "@/lib/health-metrics";
import { TASK_PRIORITY_META, isHighPriority, legacyServerPriority, normalizeTaskPriority, sortTasksByPriority, type TaskPriority } from "@/lib/task-priority";
import { describeTaskRepeat, nextTaskOccurrence, type TaskRepeat } from "@/lib/task-recurrence";
import { isCashWithdrawal } from "@/lib/cash-withdrawal";
import { addTaskToDeviceCalendar, loadTodayEvents, requestCalendarAccess, type CalendarAccess, type DeviceCalendarEvent } from "@/lib/device-calendar";
import { runSpendGuardian } from "@/lib/spend-guardian";
import { loadOmniLifeData, parseOmniLifeDataSnapshot, saveOmniLifeData, replaceCleanLocalSnapshot, rememberRestoreUndo, readRestoreUndo, readCloudRevision, saveCloudRevision, preserveLocalBeforeRestore, enqueueLifeSnapshot, readPendingLifeSnapshots, acknowledgeLifeSnapshot, type OmniLifeDataSnapshot } from "@/lib/life-data-storage";
import { parseVoiceExpense } from "@/lib/voice-expense";
import { mergeImportRows, readImportRows, type ImportRows } from "@/lib/backup-import";
import { exportTasksHabitsCsv, exportTransactionsCsv } from "@/lib/account-data-export";
import { fetchServerSnapshot, uploadCloudSnapshot, listCloudBackups, restoreCloudBackup, CloudSyncError, type CloudSyncIssue, type CloudBackup } from "@/lib/user-data-sync";
import { geminiTranscribe } from "@/lib/gemini";
import { SpendGuardianCard } from "@/components/spend-guardian-card";
import { NotificationControlPanel } from "@/components/notification-control-panel";
import { HabitPsychologyCard } from "@/components/habit-psychology-card";
import { OmniNotificationRoutingBridge } from "@/components/omni-notification-routing-bridge";
import { promotionInboxStyles } from "@/components/promotion-inbox-styles";
import { SettingsView } from "@/components/settings-view";
import { FinanceQaView } from "@/components/finance-qa-view";
import { WealthView } from "@/components/wealth-view";
import { computeWealth, debtsFromCommitments, upsertSnapshot, type WealthAccount, type WealthSnapshot } from "@/lib/wealth";
import { addContribution, goalsNeedingNudge, type SavingsGoal } from "@/lib/savings-goals";
import { PendingBankNotificationsCard, type PendingResolution } from "@/components/pending-bank-notifications-card";
import { FitnessView } from "@/components/fitness-view";
import { MeHubView } from "@/components/me-hub-view";
import { InstallmentsView } from "@/components/installments-view";
import { MonthCompareView } from "@/components/month-compare-view";
import { WeeklyReviewTextView } from "@/components/weekly-review-text-view";
import { CalendarSyncView } from "@/components/calendar-sync-view";
import { TaskCalendarView } from "@/components/task-calendar-view";
import { HabitHeatmapCard } from "@/components/habit-heatmap-card";
import { buildHabitWidgetItems, readHabitWidgetToggles, syncHabitWidget } from "@/lib/habit-widget";
import { readTasksWidgetToggles, syncDateWidget, syncFocusWidget, syncTasksWidget } from "@/lib/extra-widgets";
import { hijriDate } from "@/lib/prayer-times";
import { addTrackedSeconds, elapsedSeconds, formatTrackedTime } from "@/lib/time-tracking";
import { addTrashItem, purgeExpired, restoreTrashItem, type TrashItem } from "@/lib/trash";
import { loadTrash, saveTrash } from "@/lib/trash-store";
import { addCustomCategory, availableCategories, removeCustomCategory } from "@/lib/expense-categories";
import { addHabitNote, notesForHabit, type HabitNote } from "@/lib/habit-notes";
import { TrashView } from "@/components/trash-view";
import { monthEntries } from "@/lib/month-compare";
import { shareIdentityFor } from "@/lib/share-identity";
import { isPlanFinished, loadInstallments, nextDueDate } from "@/lib/installments";
import { HealthView } from "@/components/health-view";
import { EMPTY_FITNESS, type FitnessState } from "@/lib/fitness";
import { loadFitness, saveFitness } from "@/lib/fitness-store";
import { EXERCISES_VISIBLE_KEY, parseExercisesVisible, serializeExercisesVisible } from "@/lib/fitness-prefs";
import { sortProjects } from "@/lib/projects-store";
import { EMPTY_HEALTH, loadHealth, saveHealth, todaysDoses, type HealthAppointment, type HealthState, type Medication } from "@/lib/health-store";
import { loadProjects, saveProjects, type Project } from "@/lib/projects-store";
import { addStep as addProjectStep, makeGoal, toggleStep as toggleProjectStep } from "@/lib/projects-store";
import { GoalsView } from "@/components/goals-view";
import { GoalDetailView } from "@/components/goal-detail-view";
import { GoalEditorSheet, type GoalDraft } from "@/components/goal-editor-sheet";
import { ProgressRing } from "@/components/progress-ring";
import { YearView } from "@/components/year-view";
import { useGoalCoachAvailability, type GoalCoachAction } from "@/lib/goal-coach";
import { lastSevenDays, yearSummary } from "@/lib/goal-year";
import { ProjectsView } from "@/components/projects-view";
import { scheduleHabitReminderNotification } from "@/lib/omni-notifications";
import { consumeBankNotifications, isDuplicateOfExisting } from "@/lib/bank-notifications";
import { loadInbox, mergeDrafts, saveInbox, type InboxItem } from "@/lib/bank-notification-store";
import { InformationPagesView } from "@/components/information-pages-view";
import { ContactUsView } from "@/components/contact-us-view";
import { ConnectWatchView } from "@/components/connect-watch-view";
import type { AdminBulkAction, AdminHabitAction, AdminTaskAction } from "@/components/settings-view";
import { TunnelVisionScreen } from "@/components/tunnel-vision-screen";
import { EveningBrainDumpModal } from "@/components/evening-brain-dump-modal";
import { EnergyImpactFeedback } from "@/components/energy-impact-feedback";
import { ZeroGuiltRecoveryModal } from "@/components/zero-guilt-recovery-modal";
import { useAuth } from "@/hooks/use-auth";
import { isAuthorizedOmniAdmin } from "@/lib/admin-access";
import { clearManualProfile, loadManualProfile, loadWelcomeCompletedAt, loadWelcomeSeen, markWelcomeSeen, saveManualProfile, type ManualProfileSession } from "@/lib/manual-session";
import { dismissReligionStep, isReligionStepDismissed, loadReligionChoice, religionLabel, saveReligionChoice, showsReligiousFeatures, type ReligionChoice } from "@/lib/religion-preference";
import { ReligionStep } from "@/components/religion-step";
import { PrayerView } from "@/components/prayer-view";
import { AdhkarView } from "@/components/adhkar-view";
import { AutoCapturedView } from "@/components/auto-captured-view";
import { BankTrackingSettingsView } from "@/components/bank-tracking-settings-view";
import { CompactRow, TileGrid } from "@/components/organized-layout";
import { learnCategoryCorrection } from "@/lib/bank-category-learning";
import { notifyCapturedTransaction, parseBankTransactionResponse } from "@/lib/bank-transaction-notification";
import { sourceSummaryLine, summarizeSources } from "@/lib/finance-source-summary";
import type { BankSmsCategory } from "@/lib/bank-sms-parser";
import { AssistantFab } from "@/components/assistant-fab";
import { AssistantProfileQuestions } from "@/components/assistant-profile-questions";
import { ReligionHub } from "@/components/religion-hub";
import { ScreenBoundary } from "@/components/screen-boundary";
import { PrayerWidgetSettings } from "@/components/prayer-widget-settings";
import { WidgetsView } from "@/components/widgets-view";
import { consumePrayerWidgetLaunchRoute } from "@/modules/prayer-widget";
import { ReportsView } from "@/components/reports-view";
import { AdhanLibraryView } from "@/components/adhan-library-view";
import { MushafView } from "@/components/mushaf-view";
import { exportAccountData } from "@/lib/account-data-export";
import { markBackupTaken, readLastBackupAt, shouldRunWeeklyBackup } from "@/lib/backup-schedule";
import { buildCloudSnapshotPayload } from "@/lib/life-data-storage";
import { useOmniConnectivity } from "@/lib/connectivity";
import { scheduleMorningBriefing } from "@/lib/morning-briefing";
import { scheduleWeeklyReviewReminder } from "@/lib/weekly-review-reminder";
import { buildImprovements, buildReportHtml, buildReportSections } from "@/lib/health-report";
import { loadManualMetrics, mergeMetrics } from "@/lib/health-metrics";
import { readTodayMetrics } from "@/lib/health-connect";
import { loadPrayerLog } from "@/lib/prayer-log";
import { exportReportPdf } from "@/lib/pdf-report";
import { exportFinancePdf } from "@/lib/finance-report";
import { monthForecast, monthForecastAr } from "@/lib/month-forecast";
import { selectTaskForPomodoro } from "@/lib/account-reset-focus-guards";
import { buildFrictionSteps, filterLifeTasks } from "@/lib/omni-life-center-utils";
import { cancelEveningBrainDumpReminder, cancelScheduledOmniNotification, configureOmniNotificationChannel, scheduleAutomaticOmniRoutineNotifications, scheduleEveningBrainDumpReminder, sendInstantHighPriorityNotification } from "@/lib/omni-notifications";
import { registerOmniRemotePushDevice } from "@/lib/omni-remote-push";
import { importSingleDeviceContact } from "@/lib/contact-import";
import { cancelContactRelationshipReminder, scheduleContactRelationshipReminder } from "@/lib/contact-reminder-service";
import { type ContactRelationshipReminder } from "@/lib/contact-reminder-rules";
import { prioritizeTasksForToday, type DailyEnergyLevel, type DailyMood } from "@/lib/daily-home-guidance";
import { canAddRecurringFinanceEntry, FREE_RECURRING_FINANCE_LIMIT, type RecurringFinanceReminderFrequency } from "@/lib/recurring-finance-rules";
import { canAddDailyManualTransaction, FREE_DAILY_TRANSACTION_LIMIT, isRecordedOnDate, parsePositiveEgpAmount } from "@/lib/daily-expense-rules";
import { cancelRecurringFinanceReminders, scheduleRecurringFinanceReminder } from "@/lib/recurring-finance-reminders";
import { consumeLiveBankSms, scanRecentBankSms, setLiveSmsReceiverEnabled, type BankSmsTransaction } from "@/lib/bank-sms-tracker";
import { addIgnored, applyCorrection, loadCorrections, loadIgnored, saveCorrection } from "@/lib/bank-corrections";
import { bankAccountsAsWealth, collectBankAccounts, type BankAccount } from "@/lib/bank-accounts";
import { DEFAULT_BIG_SPEND_THRESHOLD, getBigSpendThreshold, setBigSpendThreshold } from "@/lib/bank-alerts";
import { isAlreadyRecorded, isSameTransaction, sumSpending } from "@/lib/bank-transaction-merge";
import { getBankSmsCategoryLabel } from "@/lib/bank-sms-parser";
import { isSmallPhoneViewport } from "@/lib/responsive-layout";
import { assessOverspending, DEFAULT_DAILY_SPENDING_LIMIT_EGP } from "@/lib/overspending-rules";
import { buildMonthlyCategoryReport } from "@/lib/finance-category-report";
import { buildWeeklyReport, type WeeklyPersona } from "@/lib/weekly-analytics";
import { awardGamification, XP_PER_LEVEL, type GamificationAction, type GamificationState } from "@/lib/gamification";
import { buildCategoryBudgetAlertKey, buildCategoryBudgetStatuses } from "@/lib/finance-category-budgets";
import { captureCurrentTaskLocation, registerTaskGeofences, type TaskLocation } from "@/lib/task-geofencing";
import { buildEnergyMatrix, chooseTunnelTask, createMicroGoalTitle, getMissedTaskIds, tomorrowAt, type EnergyImpact, type IfThenPlan } from "@/lib/behavioral-recovery";
import { isRecoveryHandled, loadRecoveryHandled, saveRecoveryHandled, type RecoveryHandledMap } from "@/lib/recovery-handled";
import { DEFAULT_SOUND_PREFERENCES, loadSoundPreferences, previewNotificationSound, saveSoundPreferences, type NotificationSoundSection, type SoundPreferences } from "@/lib/notification-sound-service";
import { DEFAULT_POMODORO_DURATIONS, normalizePomodoroDurations, type PomodoroDurations } from "@/lib/pomodoro-engine";
import { requestFocusDndAccess, setFocusDoNotDisturb } from "@/lib/focus-do-not-disturb";
import { getAndroidBackgroundReliabilityStatus, openAndroidBatteryOptimizationSettings, openAndroidExactAlarmSettings } from "@/lib/android-background-reliability";
import { canAccessPremiumFeature, hasPremiumAccess } from "@/lib/subscription-guard";
import { habitDailyTarget, scheduleHabitReminderTimes, scheduleTaskReminderOffsets, TASK_REMINDER_OPTIONS, type HabitFrequency, type ReminderTier, type TaskReminderOffset } from "@/lib/task-habit-planning";
import { habitDayKey, habitDayStamp } from "@/lib/task-habit-rules";
import { scheduleAdhanFromSettings } from "@/lib/adhan-alarms";
import { DirectionProvider, setDirectionLanguage, TextScaleProvider } from "@/components/omni-text";
import { loadTextScale, saveTextScale, type TextScale } from "@/lib/text-scale";
import { SharingView } from "@/components/sharing-view";
import { shareService } from "@/lib/share-service-client";
import * as ImagePicker from "expo-image-picker";
import { loadPrivacyPreferences, savePrivacyPreferences, DEFAULT_PRIVACY_PREFERENCES, type PrivacyPreferences } from "@/lib/privacy-guard";
import { loadFocusMode, saveFocusMode } from "@/lib/focus-mode";
import { syncPrayerWidgetFromSettings, syncPrayerWidgetIfPlaceChanged } from "@/lib/prayer-widget";
import type { CampaignCard, CampaignLinkClick, OmniNotificationTarget } from "@/lib/notification-routing";
import { loadMutedSections } from "@/lib/notification-sections";
import { isSectionDeliverable, notificationSectionLabel, notificationSectionScreen, type NotificationSection } from "../shared/notification-sections";
import { isNotificationScreen } from "../shared/notification-screens";
import { formatPromotionReceivedAt, markPromotionInboxRead, mergePromotionInbox, removePromotionInboxItem, type PromotionInboxItem } from "@/lib/promotion-inbox";
import { weeklyReviewButtonStyles } from "@/components/weekly-review-button-styles";
import { startOAuthLogin } from "@/constants/oauth";
import { DEFAULT_INFORMATION_CONTENT, loadInformationContent, saveInformationContent, type InformationContent, type InformationPageKey } from "@/lib/information-content";
import { createHomeGuidanceProgress, dismissHomeGuidanceTip, getActiveHomeGuidanceTip, loadHomeGuidanceProgress, restartHomeGuidance, saveHomeGuidanceProgress, setHomeGuidanceEnabled, type HomeGuidanceProgress, type HomeGuidanceTarget } from "@/lib/home-guidance";
import { getQueryKey } from "@trpc/react-query";
import { useQueryClient } from "@tanstack/react-query";
import { trpc } from "@/lib/trpc";
import { D } from "@/lib/design-tokens";
import { suggestTaskTime } from "@/lib/task-time-suggestion";
import { todayPrayerBusySlots } from "@/lib/prayer-busy-slots";
import { formatMoney } from "@/lib/money-format";

type Screen = "year" | "goalDetail" | "projects" | "dashboard" | "tasks" | "habits" | "fitness" | "health" | "me" | "prayer" | "prayerDetail" | "finance" | "ideas" | "relationships" | "advisor" | "community" | "settings" | "notifications" | "admin" | "weeklyReport" | "tunnel" | "information" | "search" | "monthlyReport" | "askMoney" | "wealth" | "widgets" | "widgetSettings" | "adhanLibrary" | "mushaf" | "reports" | "contact" | "connectWatch";
type Energy = "high" | "medium" | "low";
type ComposerType = "task" | "habit" | "idea" | "contact" | "expense" | "category" | null;

type Task = {
  id: string;
  title: string;
  detail: string;
  energy: Energy;
  priority: TaskPriority;
  done: boolean;
  reschedules: number;
  scheduledAt?: string;
  reminderOffsets?: TaskReminderOffset[];
  reminderNotificationIds?: string[];
  location?: TaskLocation;
  ifThenPlan?: IfThenPlan;
  energyImpact?: EnergyImpact;
  isMicroGoal?: boolean;
  estimatedPomodoros?: number;
  completedPomodoros?: number;
  repeat?: TaskRepeat;
  project?: string;
  tags?: string[];
  steps?: { id: string; title: string; done: boolean }[];
  /** الوقت الفعلي اللي اتسجل على المهمة بالثواني. */
  timeSpentSeconds?: number;
  createdAt?: string;
  /** المهمة الكبيرة اللي المهمة دي تحتها (مستوى واحد بس). */
  parentId?: string | null;
  /** المهمة الكبيرة مقفولة ولا مفتوحة في القايمة. */
  collapsed?: boolean;
  /** المهمة المتكررة اللي اتولّدت النسخة دي منها — عشان تتشال لو رجّعنا الأصل. */
  generatedFrom?: string | null;
};

type Habit = { id: string; title: string; category: string; detail: string; frequency: HabitFrequency; reminderTimes: string[]; reminderNotificationIds?: string[]; streak: number; emergency: boolean; ifThenPlan?: IfThenPlan; isMicroGoal?: boolean; lastCompletedAt?: string; createdAt?: string };
type Idea = { id: string; title: string; detail: string; old: boolean; archived: boolean; createdAt?: string };
type Subscription = { id: string; title: string; amount: number; receiptUri?: string; category: string; wasteful: boolean; kind?: "installment" | "savings_circle" | "subscription" | "daily_expense"; recordedAt?: string; reminderFrequency?: RecurringFinanceReminderFrequency; reminderAt?: string; reminderNotificationIds?: string[]; reminderEnabled?: boolean; endsAt?: string; earlyReminderMinutes?: number; source?: "manual" | "sms" | "notification"; smsFingerprint?: string; transactionDirection?: "expense" | "income"; installmentMonths?: number; bank?: string; accountLast4?: string; accountKind?: string; balance?: number; flow?: string };
type Contact = { id: string; name: string; phone: string; relation: string; note: string; reminder?: ContactRelationshipReminder };
type ChatMessage = { id: string; from: "ai" | "user"; text: string };

const CATEGORY_BUDGETS_STORAGE_KEY = "omni-life:category-budgets:v1";
const CATEGORY_BUDGET_ALERTS_STORAGE_KEY = "omni-life:category-budget-alerts:v1";
const GAMIFICATION_STORAGE_KEY = "omni-life:gamification:v1";
const EVENING_CLOSURE_STORAGE_KEY = "omni-life:evening-closure:v1";
const POMODORO_DURATIONS_STORAGE_KEY = "omni-life:pomodoro-durations:v1";
const OMNI_PREFS_STORAGE_KEY = "omni-life:prefs:v1";
const FOCUS_DND_STORAGE_KEY = "omni-life:focus-dnd:v1";
const AI_ROUTINE_COPY_STORAGE_PREFIX = "omni-life:ai-routine-copy:v1";

const palette = {
  canvas: D.bg,
  card: D.panelAlt,
  raised: "#0E2740",
  cyan: D.accent,
  emerald: D.accentSoft,
  amber: D.gold,
  coral: D.danger,
  purple: "#3F9C93",
  ink: D.ink,
  muted: D.muted,
  border: "rgba(45,212,191,0.22)",
  track: "#123049",
};

const initialTasks: Task[] = [
  { id: "t1", title: "مراجعة خطة الربع القادم", detail: "ساعة تركيز بلا اجتماعات", energy: "high", priority: "high", done: false, reschedules: 0, reminderOffsets: ["at_time"] },
  { id: "t2", title: "ترتيب مكتب العمل", detail: "تهيئة بيئة هادئة لجلسة Zen", energy: "low", priority: "medium", done: false, reschedules: 1, reminderOffsets: ["at_time", "15m"] },
  { id: "t3", title: "إرسال متابعة إلى فريق التصميم", detail: "تلخيص ثلاث نقاط فقط", energy: "medium", priority: "high", done: true, reschedules: 0, reminderOffsets: ["at_time"] },
];

const initialHabits: Habit[] = [
  { id: "h1", title: "مشي الصباح", category: "صحة وحركة", detail: "20 دقيقة قبل بدء اليوم", frequency: "daily", reminderTimes: [], streak: 14, emergency: false },
  { id: "h2", title: "قراءة 20 دقيقة", category: "تطور شخصي", detail: "صفحات قليلة بثبات", frequency: "daily", reminderTimes: [], streak: 9, emergency: false },
  { id: "h3", title: "إيقاف الشاشات قبل النوم", category: "تعافٍ ونوم", detail: "قبل موعد النوم بساعة", frequency: "daily", reminderTimes: [], streak: 6, emergency: true },
];

const initialIdeas: Idea[] = [
  { id: "i1", title: "نشرة أسبوعية لرحلة التعافي", detail: "محتوى قصير يُبنى من طقوس المساء", old: false, archived: false },
  { id: "i2", title: "مشروع دورة تنظيم الطاقة", detail: "فكرة قديمة تستحق قرارًا: تنفيذ أو أرشفة.", old: true, archived: false },
];

const initialSubs: Subscription[] = [
  { id: "s1", title: "منصة تدريب", amount: 29, category: "تطوير", wasteful: false, kind: "subscription" },
  { id: "s2", title: "خدمة بث غير مستخدمة", amount: 14, category: "ترفيه", wasteful: true, kind: "subscription" },
];

const initialContacts: Contact[] = [
  { id: "c1", name: "سارة أحمد", phone: "+20 10 1234 5678", relation: "صديقة", note: "متابعة رحلة الدراسة يوم الخميس" },
  { id: "c2", name: "كريم منصور", phone: "+20 11 4455 8800", relation: "عمل", note: "إرسال ملخص المشروع" },
];

const seedNotifications = [
  { id: "n1", title: "نافذة تركيز عالية", body: "طاقتك اليوم مثالية للمهمة الاستراتيجية. ابدأ بمدة 25 دقيقة.", read: false, icon: "bolt" },
  { id: "n2", title: "تذكير بالترطيب", body: "بقي 900 مل للوصول إلى هدف الماء اليومي.", read: false, icon: "water-drop" },
  { id: "n3", title: "سلسلة القراءة", body: "أنهيت 9 أيام متتالية. لا تدع الزخم يتوقف.", read: true, icon: "local-fire-department" },
];

function Icon({ name, size = 20, color = palette.ink }: { name: any; size?: number; color?: string }) {
  return <MaterialIcons name={name} size={size} color={color} />;
}

function ProgressBar({ value, color = palette.cyan }: { value: number; color?: string }) {
  return (
    <View style={styles.progressTrack}>
      <View style={[styles.progressFill, { width: `${Math.max(4, Math.min(100, value))}%`, backgroundColor: color }]} />
    </View>
  );
}

function Tag({ label, color = palette.cyan }: { label: string; color?: string }) {
  return (
    <View style={[styles.tag, { borderColor: `${color}66`, backgroundColor: `${color}20` }]}>
      <Text style={[styles.tagText, { color }]}>{label}</Text>
    </View>
  );
}

function ActionButton({ label, icon, onPress, tone = "cyan", compact = false, disabled = false }: { label: string; icon: any; onPress: () => void; tone?: "cyan" | "emerald" | "coral" | "ghost"; compact?: boolean; disabled?: boolean }) {
  const colors = tone === "emerald" ? [palette.emerald, "#062D26"] : tone === "coral" ? [palette.coral, "#401E2A"] : tone === "ghost" ? [palette.muted, palette.raised] : [palette.cyan, "#062C3A"];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.actionButton, disabled && { opacity: 0.6 }, compact && styles.actionButtonCompact, { backgroundColor: colors[1], borderColor: `${colors[0]}AA` }, pressed && styles.pressed]}>
      <Icon name={icon} size={compact ? 16 : 18} color={colors[0]} />
      <Text style={[styles.actionLabel, compact && styles.actionLabelCompact, { color: colors[0] }]}>{label}</Text>
    </Pressable>
  );
}

function MetricCard({ icon, value, label, color, progress }: { icon: any; value: string; label: string; color: string; progress: number }) {
  return (
    <View style={styles.metricCard}>
      <View style={styles.metricHeader}>
        <View style={[styles.metricIcon, { backgroundColor: `${color}20` }]}><Icon name={icon} size={17} color={color} /></View>
        <Text style={[styles.metricPercent, { color }]}>{progress}%</Text>
      </View>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
      <ProgressBar value={progress} color={color} />
    </View>
  );
}

function ScreenTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <View style={styles.titleRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.screenTitle}>{title}</Text>
        {subtitle ? <Text style={styles.screenSubtitle}>{subtitle}</Text> : null}
      </View>
      {action}
    </View>
  );
}

export function OmniLifeCenter() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWebDesktop = Platform.OS === "web" && width >= 960;
  const isSmallPhone = isSmallPhoneViewport(width);
  const { user, isAuthenticated, logout, loading: authLoading } = useAuth();
  const [manualProfile, setManualProfile] = useState<ManualProfileSession | null>(null);
  const [hintsOpen, setHintsOpen] = useState(false);
  const [hintsSeen, setHintsSeen] = useState(true);
  const [manualReady, setManualReady] = useState(false);
  const [welcomeSeen, setWelcomeSeen] = useState(false);
  const [religionChoice, setReligionChoice] = useState<ReligionChoice | null>(null);
  const [religionReady, setReligionReady] = useState(false);
  const [religionStepOpen, setReligionStepOpen] = useState(false);
  const [assistantProfileOpen, setAssistantProfileOpen] = useState(false);
  const [subtaskParentId, setSubtaskParentId] = useState<string | null>(null);
  // تعديل عنصر موجود: نفس الفورم بيشتغل على القيمة اللي جواه بدل ما يعمل جديد.
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [adhkarOpen, setAdhkarOpen] = useState(false);
  const [autoCapturedOpen, setAutoCapturedOpen] = useState(false);
  const [bankSettingsOpen, setBankSettingsOpen] = useState(false);
  const [religionSaving, setReligionSaving] = useState(false);
  const [welcomeCompletedAt, setWelcomeCompletedAt] = useState<string | null>(null);
  const [homeGuidanceProgress, setHomeGuidanceProgress] = useState<HomeGuidanceProgress | null>(null);
  const religionScope = (manualProfile?.email ?? user?.email ?? "").trim().toLowerCase();

  useEffect(() => {
    if (!religionScope) {
      setReligionReady(true);
      return;
    }
    let alive = true;
    void Promise.all([loadReligionChoice(religionScope), isReligionStepDismissed(religionScope)]).then(([choice, dismissed]) => {
      if (!alive) return;
      setReligionChoice(choice);
      setReligionStepOpen(!choice && !dismissed);
      setReligionReady(true);
    });
    return () => { alive = false; };
  }, [religionScope]);

  const [screen, setScreen] = useState<Screen>("dashboard");
  const [fitness, setFitness] = useState<FitnessState>(EMPTY_FITNESS);
  const [exercisesVisible, setExercisesVisible] = useState(true);
  useEffect(() => {
    void AsyncStorage.getItem(EXERCISES_VISIBLE_KEY).then((raw) => setExercisesVisible(parseExercisesVisible(raw))).catch(() => undefined);
  }, []);
  const toggleExercises = () => {
    setExercisesVisible((current) => {
      const next = !current;
      void AsyncStorage.setItem(EXERCISES_VISIBLE_KEY, serializeExercisesVisible(next));
      setToast(next ? t("رجعت التمارين.", "Exercises are back.") : t("التمارين اتخفت — بياناتك زي ما هي.", "Exercises hidden. Your data stays."));
      return next;
    });
  };

  useEffect(() => {
    void loadFitness().then(setFitness);
  }, []);
  const updateFitness = (next: FitnessState) => {
    setFitness(next);
    void saveFitness(next);
  };
  const [health, setHealth] = useState<HealthState>(EMPTY_HEALTH);
  useEffect(() => {
    void loadHealth().then(setHealth);
  }, []);
  const updateHealth = (next: HealthState) => {
    setHealth(next);
    void saveHealth(next);
  };
  const [projects, setProjects] = useState<Project[]>([]);
  useEffect(() => {
    void loadProjects().then(setProjects);
  }, []);
  const updateProjects = (next: Project[]) => {
    setProjects(next);
    void saveProjects(next);
  };
  // A medication rings every day at its own time; an appointment rings once, an hour before.
  const scheduleMedicationReminder = (medication: Medication) => {
    for (const time of medication.times) {
      const [hours, minutes] = time.split(":").map((value) => Number.parseInt(value, 10) || 0);
      const at = new Date();
      at.setHours(hours, minutes, 0, 0);
      if (at.getTime() <= Date.now()) at.setDate(at.getDate() + 1);
      void scheduleHabitReminderNotification({ title: t("وقت الدواء", "Medication time"), body: `${medication.name}${medication.dose ? ` · ${medication.dose}` : ""}`, target: { kind: "health", id: medication.id }, section: "tasks" }, at, "daily").catch(() => null);
    }
  };
  const scheduleAppointmentReminder = (appointment: HealthAppointment) => {
    const at = new Date(new Date(appointment.at).getTime() - 60 * 60 * 1000);
    if (at.getTime() <= Date.now()) return;
    void scheduleHabitReminderNotification({ title: t("موعد قريب", "Appointment soon"), body: appointment.title, target: { kind: "health", id: appointment.id }, section: "tasks" }, at, "once").catch(() => null);
  };
  const [ayahTafsirRequest, setAyahTafsirRequest] = useState(false);
  const [mushafReaderRequest, setMushafReaderRequest] = useState(false);

  // Opening the app from the home-screen widget's settings shortcut lands straight on that screen.
  useEffect(() => {
    let alive = true;
    void consumePrayerWidgetLaunchRoute().then((route) => {
      if (!alive || !route) return;
      if (route === "widgetSettings") setScreen("widgetSettings");
      else if (route === "mushaf") setScreen("mushaf");
      else if (route === "mushaf-page") {
        setMushafReaderRequest(true);
        setScreen("mushaf");
      }
      else if (route === "ayah-tafsir") {
        setAyahTafsirRequest(true);
        setScreen("prayer");
      } else setScreen("prayer");
    });
    return () => {
      alive = false;
    };
  }, []);
  const [informationPage, setInformationPage] = useState<InformationPageKey>("privacy");
  const [informationContent, setInformationContent] = useState<InformationContent>(DEFAULT_INFORMATION_CONTENT);
  const [informationHydrated, setInformationHydrated] = useState(false);
  const [isArabic, setIsArabic] = useState(true);
  const [hapticsEnabled, setHapticsEnabled] = useState(true);
  const [dailyBriefingEnabled, setDailyBriefingEnabled] = useState(true);
  const connectivity = useOmniConnectivity();
  const [todayHealth, setTodayHealth] = useState<{ steps: number | null; sleepMinutes: number | null; waterLiters: number | null } | null>(null);
  const briefingScheduledFor = useRef<string | null>(null);
  const weeklyReminderScheduled = useRef(false);
  const [prefsHydrated, setPrefsHydrated] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const editingTask = editingTaskId ? tasks.find((item) => item.id === editingTaskId) ?? null : null;
  const editingHabit = editingHabitId ? habits.find((item) => item.id === editingHabitId) ?? null : null;
  const openTaskEditor = (id: string) => { setEditingHabitId(null); setEditingTaskId(id); setSubtaskParentId(null); setPlannerMode("task"); };
  const openHabitEditor = (id: string) => { setEditingTaskId(null); setEditingHabitId(id); setPlannerMode("habit"); };

  const [dailyEnergy, setDailyEnergy] = useState<DailyEnergyLevel>("high");
  const [dailyMood, setDailyMood] = useState<DailyMood>("good");
  const [habitCompletionCounts, setHabitCompletionCounts] = useState<Record<string, number>>({});
  // أهداف السنة: نفس المشاريع، بس اللي مربوطة بالسنة الحالية هي أهداف السنة.
  const [goalId, setGoalId] = useState<string | null>(null);
  const [goalSheetOpen, setGoalSheetOpen] = useState(false);
  const [goalEditingId, setGoalEditingId] = useState<string | null>(null);
  const [goalCoachMode, setGoalCoachMode] = useState<GoalCoachAction | null>(null);
  const goalCoachAvailability = useGoalCoachAvailability();
  const activeGoal = useMemo(() => projects.find((project) => project.id === goalId) ?? null, [projects, goalId]);
  const currentGoalYear = new Date().getFullYear();
  const yearPlan = useMemo(() => yearSummary({ goals: projects, habitDayKeys: Object.keys(habitCompletionCounts) }), [projects, habitCompletionCounts]);
  const habitWeek = useMemo(() => {
    const doneDays = new Set(Object.keys(habitCompletionCounts).filter((key) => (habitCompletionCounts[key] ?? 0) > 0).map((key) => key.split(":").pop() ?? "").filter(Boolean));
    return lastSevenDays(doneDays);
  }, [habitCompletionCounts]);
  const habitCountsRef = useRef<Record<string, number>>({});
  const [habitDay, setHabitDay] = useState(() => habitDayStamp());
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [bankInbox, setBankInbox] = useState<InboxItem[]>([]);
  // المرايا دي بتخلّي قراءة الإشعارات تحسب الإضافة الجديدة قبل ما تحدّث الحالة، عشان يطلع إشعار واحد بس لكل عملية.
  const subsRef = useRef<Subscription[]>([]);
  const bankInboxRef = useRef<InboxItem[]>([]);
  useEffect(() => { subsRef.current = subs; }, [subs]);
  useEffect(() => { bankInboxRef.current = bankInbox; }, [bankInbox]);
  const [wealthAccounts, setWealthAccounts] = useState<WealthAccount[]>([]);
  const [wealthSnapshots, setWealthSnapshots] = useState<WealthSnapshot[]>([]);
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [contactReminderEditorId, setContactReminderEditorId] = useState<string | null>(null);

  // A snapshot belongs to exactly one signed-in account. Wait until identity is known.
  // توريال التلميحات: أول مرة بس، وبعد ما الحساب يبقى جاهز — مش فوق شاشة الدخول.
  useEffect(() => {
    let cancelled = false;
    void loadHintsSeen().then((seen) => {
      if (cancelled) return;
      setHintsSeen(seen);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (hintsSeen || hintsOpen) return;
    if (!manualReady || !manualProfile) return;
    setHintsOpen(true);
  }, [hintsSeen, hintsOpen, manualReady, manualProfile]);

  const closeHints = useCallback(() => {
    setHintsOpen(false);
    setHintsSeen(true);
    void markHintsSeen();
  }, []);

  const snapshotScope = (manualProfile?.email ?? user?.email ?? "").trim().toLowerCase();
  const [snapshotReadyScope, setSnapshotReadyScope] = useState<string | null>(null);
  const [snapshotErrorScope, setSnapshotErrorScope] = useState<string | null>(null);
  const [snapshotIssue, setSnapshotIssue] = useState<CloudSyncIssue | "storage">("storage");
  const [snapshotRetry, setSnapshotRetry] = useState(0);
  const baseline = useRef<{ scope: string; snapshot: OmniLifeDataSnapshot; serialized: string } | null>(null);
  const [cloudState, setCloudState] = useState<"pending" | "syncing" | "synced" | "error" | "conflict" | "session">("pending");
  const [cloudRetry, setCloudRetry] = useState(0);
  const [backupList, setBackupList] = useState<{ status: "loading" } | { status: "ready"; rows: CloudBackup[] } | { status: "error"; issue: CloudSyncIssue }>({ status: "loading" });
  const [backupListRetry, setBackupListRetry] = useState(0);
  const [cloudPin, setCloudPin] = useState("");
  const [cloudRenewing, setCloudRenewing] = useState(false);
  const [cloudReauthOpen, setCloudReauthOpen] = useState(false);
  const [cloudRestoreBlocked, setCloudRestoreBlocked] = useState(false);
  const [hasRestoreUndo, setHasRestoreUndo] = useState(false);
  const [importReview, setImportReview] = useState<{ scope: string; rows: ImportRows } | null>(null);
  const [importStatus, setImportStatus] = useState<"idle" | "reading" | "invalid" | "done" | "nothing">("idle");
  const [backupHistoryOpen, setBackupHistoryOpen] = useState(false);
  const [selectedBackupId, setSelectedBackupId] = useState<number | null>(null);
  const [cloudPanel, setCloudPanel] = useState(false);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudPanelError, setCloudPanelError] = useState<"restore" | "export" | "renew" | "conflict-device" | "conflict-cloud" | null>(null);
  const cloudInFlight = useRef(false);
  const cloudRunAgain = useRef(false);
  const checkpointRequested = useRef(false);
  const manualBackupRequested = useRef(false);
  const [manualBackup, setManualBackup] = useState<"idle" | "working" | "done" | "recent" | "error">("idle");
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const [textScale, setTextScale] = useState<TextScale>("normal");
  const [privacyPrefs, setPrivacyPrefs] = useState<PrivacyPreferences>(DEFAULT_PRIVACY_PREFERENCES);
  const [focusMode, setFocusMode] = useState(false);
  const [sharingOpen, setSharingOpen] = useState(false);
  const [installmentsOpen, setInstallmentsOpen] = useState(false);
  const [monthCompareOpen, setMonthCompareOpen] = useState(false);
  const [weeklyVoiceOpen, setWeeklyVoiceOpen] = useState(false);
  const [calendarSyncOpen, setCalendarSyncOpen] = useState(false);
  const [taskCalendarOpen, setTaskCalendarOpen] = useState(false);
  // تتبع الوقت: مهمة واحدة شغّالة في نفس الوقت.
  const [tracking, setTracking] = useState<{ taskId: string; startedAt: number } | null>(null);
  const [trash, setTrash] = useState<TrashItem[]>([]);
  const [trashOpen, setTrashOpen] = useState(false);
  const [habitNotes, setHabitNotes] = useState<HabitNote[]>([]);
  const [noteHabitId, setNoteHabitId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [templateGroup, setTemplateGroup] = useState<HabitTemplateGroup>("health");
  useEffect(() => {
    void AsyncStorage.getItem("omni-life:habit-notes:v1").then((raw) => {
      if (!raw) return;
      try { const parsed = JSON.parse(raw) as unknown; if (Array.isArray(parsed)) setHabitNotes(parsed as HabitNote[]); } catch { /* ignore */ }
    });
  }, []);
  const saveHabitNote = () => {
    if (!noteHabitId) return;
    const next = addHabitNote(habitNotes, { habitId: noteHabitId, day: habitDayStamp(), text: noteDraft });
    if (next.length === habitNotes.length) { setNoteHabitId(null); setNoteDraft(""); return; }
    setHabitNotes(next);
    void AsyncStorage.setItem("omni-life:habit-notes:v1", JSON.stringify(next));
    setNoteHabitId(null);
    setNoteDraft("");
    setToast(t("اتحفظت الملاحظة مع العادة.", "The note was saved with the habit."));
  };
  useEffect(() => { void loadTrash().then(setTrash); }, []);
  const pushToTrash = (item: TrashItem) => {
    setTrash((current) => {
      const next = addTrashItem(purgeExpired(current), item);
      void saveTrash(next);
      return next;
    });
  };
  const restoreFromTrash = (item: TrashItem) => {
    setTrash((current) => {
      const { items } = restoreTrashItem(current, item.id);
      void saveTrash(items);
      return items;
    });
    if (item.kind === "task") setTasks((current) => [...current, item.payload as unknown as Task]);
    else setHabits((current) => [...current, item.payload as unknown as Habit]);
    setToast(t("رجعت تاني.", "Restored."));
  };
  const [trackingTick, setTrackingTick] = useState(0);
  useEffect(() => {
    if (!tracking) return;
    const timer = setInterval(() => setTrackingTick((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [tracking]);
  const toggleTaskTimer = (id: string) => {
    setTracking((current) => {
      if (current && current.taskId === id) {
        const seconds = elapsedSeconds(current.startedAt);
        if (seconds > 0) setTasks((tasks) => tasks.map((task) => task.id === id ? { ...task, timeSpentSeconds: addTrackedSeconds(task.timeSpentSeconds, seconds) } : task));
        setToast(t("اتسجل وقت المهمة.", "Task time saved."));
        return null;
      }
      if (current) {
        const seconds = elapsedSeconds(current.startedAt);
        if (seconds > 0) setTasks((tasks) => tasks.map((task) => task.id === current.taskId ? { ...task, timeSpentSeconds: addTrackedSeconds(task.timeSpentSeconds, seconds) } : task));
      }
      return { taskId: id, startedAt: Date.now() };
    });
  };
  // مواعيد الأقساط اللي هتتزامن مع كالندر «OMNI LIFE» — بتتقري لما الشاشة تفتح بس.
  const [installmentSyncPlans, setInstallmentSyncPlans] = useState<{ id: string; name: string; dueDate: string | null }[]>([]);
  useEffect(() => {
    if (!calendarSyncOpen) return;
    let active = true;
    void loadInstallments().then((state) => {
      if (!active) return;
      const today = new Date();
      setInstallmentSyncPlans(state.plans.filter((plan) => !isPlanFinished(plan)).map((plan) => {
        const due = nextDueDate(plan, today);
        return { id: plan.id, name: plan.name, dueDate: due ? due.toISOString() : null };
      }));
    });
    return () => { active = false; };
  }, [calendarSyncOpen]);
  useEffect(() => {
    void loadTextScale().then(setTextScale);
    void loadPrivacyPreferences().then(setPrivacyPrefs);
    void loadFocusMode().then(setFocusMode);
  }, []);
  const toggleFocusMode = (enabled: boolean) => {
    setFocusMode(enabled);
    void saveFocusMode(enabled);
  };
  const toggleAppLock = (enabled: boolean) => {
    const next = { ...privacyPrefs, appLockEnabled: enabled };
    setPrivacyPrefs(next);
    void savePrivacyPreferences(next);
  };
  const changeTextScale = (next: TextScale) => {
    setTextScale(next);
    void saveTextScale(next);
  };
  const [reportBusy, setReportBusy] = useState(false);
  const currentScope = useRef(snapshotScope);
  currentScope.current = snapshotScope;
  useEffect(() => {
    if (!manualReady || (!manualProfile && authLoading) || !snapshotScope) return;
    let cancelled = false;
    const controller = new AbortController();
    setSnapshotErrorScope(null);
    setCloudPanel(false);
    checkpointRequested.current = false;
    manualBackupRequested.current = false;
    setManualBackup("idle");
    setBackupList({ status: "loading" });
    setCloudPin("");
    setCloudReauthOpen(false);
    setCloudState("pending");
    void (async () => {
      const local = await loadOmniLifeData(snapshotScope);
      const pending = await readPendingLifeSnapshots(snapshotScope);
      let stored = pending.at(-1)?.snapshot ?? local;
      if (!stored) {
        // Only an account with no local record is eligible for a cloud bootstrap.
        const remote = await fetchServerSnapshot(snapshotScope, controller.signal);
        if (cancelled) return;
        if (remote) {
          stored = remote.snapshot;
          await saveCloudRevision(snapshotScope, remote.revision);
        }
      }
      if (cancelled) return;
      const value: OmniLifeDataSnapshot = stored ?? {
        tasks: [], habits: [], ideas: [], subscriptions: [],
        contacts: [], wealthAccounts: [], wealthSnapshots: [], savingsGoals: [],
        habitCompletionCounts: {}, dailyEnergy: "high", dailyMood: "good",
      };
      if (!local || pending.length) {
        if (cancelled) return;
        await saveOmniLifeData(snapshotScope, value);
      }
      if (cancelled) return;
      setTasks(value.tasks as Task[]);
      setHabits(value.habits as Habit[]);
      setIdeas(value.ideas as Idea[]);
      setSubs(value.subscriptions as Subscription[]);
      setContacts((value.contacts ?? []) as Contact[]);
      setWealthAccounts((value.wealthAccounts ?? []) as WealthAccount[]);
      setWealthSnapshots((value.wealthSnapshots ?? []) as WealthSnapshot[]);
      setSavingsGoals((value.savingsGoals ?? []) as SavingsGoal[]);
      setHabitCompletionCounts(value.habitCompletionCounts);
      setDailyEnergy(value.dailyEnergy as DailyEnergyLevel);
      setDailyMood(value.dailyMood as DailyMood);
      const snapshot = { ...value, contacts: value.contacts ?? [], wealthAccounts: value.wealthAccounts ?? [], wealthSnapshots: value.wealthSnapshots ?? [], savingsGoals: value.savingsGoals ?? [] };
      baseline.current = { scope: snapshotScope, snapshot, serialized: JSON.stringify(snapshot) };
      setSnapshotReadyScope(snapshotScope);
    })().catch((error: unknown) => { if (!cancelled) { setSnapshotIssue(error instanceof CloudSyncError ? error.issue : "storage"); setSnapshotErrorScope(snapshotScope); } });
    return () => { cancelled = true; controller.abort(); };
  }, [manualReady, authLoading, manualProfile?.email, snapshotScope, snapshotRetry]);

  // Keep the local copy first; an upload never replaces local state.
  useEffect(() => {
    const base = baseline.current;
    if (!snapshotScope || snapshotReadyScope !== snapshotScope || base?.scope !== snapshotScope) return;
    const payload = buildCloudSnapshotPayload(base.snapshot, { tasks, habits, ideas, subscriptions: subs, contacts, wealthAccounts,
      wealthSnapshots, savingsGoals, habitCompletionCounts, dailyEnergy, dailyMood });
    const serialized = JSON.stringify(payload);
    const changed = serialized !== base.serialized;
    if (changed) baseline.current = { scope: snapshotScope, snapshot: payload, serialized };
    let superseded = false;
    const stillSameAccount = () => currentScope.current === snapshotScope;
    const show = (state: typeof cloudState) => {
      if (!stillSameAccount()) return;
      setCloudState(state);
      if (manualBackupRequested.current && (state === "conflict" || state === "error" || state === "session")) {
        manualBackupRequested.current = false;
        checkpointRequested.current = false;
        setManualBackup("error");
      }
    };
    void enqueueLifeSnapshot(snapshotScope, payload, changed).then(async () => {
      if (superseded || !stillSameAccount()) return;
      if (cloudInFlight.current) { cloudRunAgain.current = true; return; }
      cloudInFlight.current = true;
      let wrote = false;
      show("syncing");
      try {
        let remote = await fetchServerSnapshot(snapshotScope);
        const queued = await readPendingLifeSnapshots(snapshotScope);
        const seen = await readCloudRevision(snapshotScope);
        if (!stillSameAccount()) return;
        if (remote && remote.revision !== seen) {
          // Retry a response lost after the same queued change was committed.
          const first = queued[0];
          const normalized = first && parseOmniLifeDataSnapshot(JSON.stringify(first.snapshot));
          if (normalized && remote.revision === (seen ?? 0) + 1 && JSON.stringify(remote.snapshot) === JSON.stringify(normalized)) {
            await acknowledgeLifeSnapshot(snapshotScope, first.id, remote.revision);
            queued.shift();
          } else if (!queued.length && JSON.stringify(remote.snapshot) === serialized) {
            await saveCloudRevision(snapshotScope, remote.revision);
          } else { show("conflict"); return; }
        }
        if (!remote && (seen ?? 0) > 0) { show("conflict"); return; }
        // Upload each queued edit in order, rather than coalescing edits into one backup.
        for (const edit of queued) {
          if (!stillSameAccount()) return;
          const result = await uploadCloudSnapshot(snapshotScope, edit.snapshot, remote?.revision ?? 0);
          if (result.status !== "stored") { show(result.status === "conflict" ? "conflict" : "error"); return; }
          wrote ||= result.revision !== remote?.revision;
          await acknowledgeLifeSnapshot(snapshotScope, edit.id, result.revision);
          remote = { revision: result.revision, snapshot: edit.snapshot };
        }
        if (!remote && stillSameAccount()) {
          const result = await uploadCloudSnapshot(snapshotScope, payload, 0);
          if (result.status !== "stored") { show(result.status === "conflict" ? "conflict" : "error"); return; }
          wrote = true;
          await saveCloudRevision(snapshotScope, result.revision);
          remote = { revision: result.revision, snapshot: payload };
        }
        if (checkpointRequested.current && stillSameAccount() && remote) {
          // Use the acknowledged version, never a newer local edit still in the queue.
          const result = await uploadCloudSnapshot(snapshotScope, remote.snapshot, remote.revision, true);
          if (result.status !== "stored") { show(result.status === "conflict" ? "conflict" : "error"); return; }
          wrote = true;
          await saveCloudRevision(snapshotScope, result.revision);
          if (stillSameAccount()) {
            checkpointRequested.current = false;
            if (manualBackupRequested.current) { manualBackupRequested.current = false; setManualBackup(result.recent ? "recent" : "done"); }
          }
        }
        show(cloudRunAgain.current ? "pending" : "synced");
      } catch (error) { show(error instanceof CloudSyncError && error.issue === "session" ? "session" : "error"); }
      finally {
        if (wrote && stillSameAccount()) setBackupListRetry((value) => value + 1);
        cloudInFlight.current = false;
        if (cloudRunAgain.current && currentScope.current) {
          cloudRunAgain.current = false;
          setCloudRetry((value) => value + 1);
        }
      }
    }).catch(() => {
      if (baseline.current?.serialized === serialized) baseline.current = base;
      show("error");
    });
    return () => { superseded = true; };
  }, [cloudRetry, contacts, dailyEnergy, dailyMood, habitCompletionCounts, habits, ideas, savingsGoals, snapshotReadyScope, snapshotScope, subs, tasks, wealthAccounts, wealthSnapshots]);

  useEffect(() => {
    if (!snapshotScope || snapshotReadyScope !== snapshotScope) return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      setCloudRetry((value) => value + 1);
      // Coming back to the app is the moment the phone may be somewhere else: let the widget follow.
      void syncPrayerWidgetIfPlaceChanged(religionScope).catch(() => null);
    });
    return () => subscription.remove();
  }, [snapshotReadyScope, snapshotScope]);

  useEffect(() => {
    if (!cloudPanel || !snapshotScope) return;
    const controller = new AbortController();
    setBackupList({ status: "loading" });
    void listCloudBackups(snapshotScope, controller.signal).then((rows) => {
      if (!controller.signal.aborted && currentScope.current === snapshotScope) setBackupList({ status: "ready", rows });
    }).catch((error: unknown) => {
      if (!controller.signal.aborted && currentScope.current === snapshotScope) setBackupList({ status: "error", issue: error instanceof CloudSyncError ? error.issue : "response" });
    });
    return () => controller.abort();
  }, [backupListRetry, cloudPanel, snapshotScope]);

  const requestManualBackup = () => {
    if (cloudBusy || cloudRenewing || manualBackupRequested.current) return;
    setCloudRestoreBlocked(false);
    manualBackupRequested.current = true;
    checkpointRequested.current = true;
    setManualBackup("working");
    setCloudRetry((value) => value + 1);
  };
  useEffect(() => {
    if (!cloudPanel || !snapshotScope) return;
    let cancelled = false;
    setHasRestoreUndo(false);
    void readRestoreUndo(snapshotScope).then((result) => { if (!cancelled) setHasRestoreUndo(Boolean(result)); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [cloudPanel, snapshotScope]);
  const openCloudPanel = () => {
    setBackupList({ status: "loading" });
    setBackupHistoryOpen(false);
    setSelectedBackupId(null);
    setCloudPanelError(null);
    setCloudRestoreBlocked(false);
    setImportReview(null);
    setImportStatus("idle");
    setCloudPanel(true);
  };
  const closeCloudPanel = () => {
    if (cloudBusy || cloudRenewing) return;
    setCloudPin("");
    setCloudReauthOpen(false);
    setCloudPanel(false);
  };
  const restoreCloudCopy = async (backup: CloudBackup) => {
    if (cloudInFlight.current || cloudBusy) { setCloudRestoreBlocked(true); return; }
    cloudInFlight.current = true;
    setCloudBusy(true);
    const active = baseline.current;
    try {
      const current = await fetchServerSnapshot(snapshotScope);
      const local = await loadOmniLifeData(snapshotScope);
      const queued = await readPendingLifeSnapshots(snapshotScope);
      const seen = await readCloudRevision(snapshotScope);
      if (!current || !local || currentScope.current !== snapshotScope) throw new Error("No verified snapshot");
      if (queued.length || baseline.current !== active || active?.scope !== snapshotScope || seen !== current.revision) { setCloudRestoreBlocked(true); return; }
      await preserveLocalBeforeRestore(snapshotScope, local);
      const result = await restoreCloudBackup(snapshotScope, backup.id, current.revision);
      if (result.status !== "stored") throw new Error("Restore conflict");
      const restored = parseOmniLifeDataSnapshot(result.payload);
      if (!restored) throw new Error("Invalid restored payload");
      // A device edit may have arrived during the request. Keep its local copy and outbox.
      if ((await readPendingLifeSnapshots(snapshotScope)).length || baseline.current !== active || currentScope.current !== snapshotScope) { setCloudRestoreBlocked(true); return; }
      await rememberRestoreUndo(snapshotScope, local, restored);
      const saved = await replaceCleanLocalSnapshot(snapshotScope, local, restored);
      if (!saved) { setCloudRestoreBlocked(true); return; }
      await saveCloudRevision(snapshotScope, result.revision);
      if (currentScope.current === snapshotScope) {
        baseline.current = null;
        setSnapshotReadyScope(null);
        setCloudPanel(false);
        setSnapshotRetry((value) => value + 1);
      }
    } catch { if (currentScope.current === snapshotScope) setCloudPanelError("restore"); }
    finally {
      cloudInFlight.current = false;
      setCloudBusy(false);
      if (cloudRunAgain.current && currentScope.current) { cloudRunAgain.current = false; setCloudRetry((value) => value + 1); }
    }
  };
  /**
   * لما النسخة السحابية تتغير من جهاز تاني، المستخدم لازم يقرر — مش يتوقف الرفع للأبد.
   * القرارين بيحفظوا نسخة محلية الأول، فمفيش حاجة بتضيع في الحالتين.
   */
  const resolveConflictWithDevice = async () => {
    if (cloudInFlight.current || cloudBusy) return;
    cloudInFlight.current = true;
    setCloudBusy(true);
    setCloudPanelError(null);
    try {
      const active = baseline.current;
      if (!active || active.scope !== snapshotScope) throw new Error("No device snapshot");
      const local = await loadOmniLifeData(snapshotScope);
      if (local) await preserveLocalBeforeRestore(snapshotScope, local);
      const remote = await fetchServerSnapshot(snapshotScope);
      const result = await uploadCloudSnapshot(snapshotScope, active.snapshot, remote?.revision ?? 0);
      if (result.status !== "stored") throw new Error("Conflict again");
      for (const edit of await readPendingLifeSnapshots(snapshotScope)) await acknowledgeLifeSnapshot(snapshotScope, edit.id, result.revision);
      await saveCloudRevision(snapshotScope, result.revision);
      if (currentScope.current === snapshotScope) setCloudState("synced");
    } catch { if (currentScope.current === snapshotScope) setCloudPanelError("conflict-device"); }
    finally { cloudInFlight.current = false; setCloudBusy(false); }
  };

  const resolveConflictWithCloud = async () => {
    if (cloudInFlight.current || cloudBusy) return;
    cloudInFlight.current = true;
    setCloudBusy(true);
    setCloudPanelError(null);
    try {
      const remote = await fetchServerSnapshot(snapshotScope);
      if (!remote) throw new Error("No cloud copy");
      const restored = parseOmniLifeDataSnapshot(JSON.stringify(remote.snapshot));
      if (!restored) throw new Error("Invalid cloud payload");
      const local = await loadOmniLifeData(snapshotScope);
      if (local) await preserveLocalBeforeRestore(snapshotScope, local);
      for (const edit of await readPendingLifeSnapshots(snapshotScope)) await acknowledgeLifeSnapshot(snapshotScope, edit.id, remote.revision);
      if (local) await rememberRestoreUndo(snapshotScope, local, restored);
      const saved = await replaceCleanLocalSnapshot(snapshotScope, local ?? restored, restored);
      if (!saved) throw new Error("Could not replace the device copy");
      await saveCloudRevision(snapshotScope, remote.revision);
      applyMergedData(restored);
      baseline.current = null;
      if (currentScope.current === snapshotScope) { setCloudState("synced"); setSnapshotRetry((value) => value + 1); }
    } catch { if (currentScope.current === snapshotScope) setCloudPanelError("conflict-cloud"); }
    finally { cloudInFlight.current = false; setCloudBusy(false); }
  };

  const applyMergedData = (value: OmniLifeDataSnapshot) => {
    setTasks(value.tasks as Task[]); setHabits(value.habits as Habit[]); setIdeas(value.ideas as Idea[]);
    setSubs(value.subscriptions as Subscription[]); setContacts((value.contacts ?? []) as Contact[]);
    setWealthAccounts((value.wealthAccounts ?? []) as WealthAccount[]); setSavingsGoals((value.savingsGoals ?? []) as SavingsGoal[]);
    setWealthSnapshots((value.wealthSnapshots ?? []) as WealthSnapshot[]);
    setHabitCompletionCounts(value.habitCompletionCounts);
    setDailyEnergy(value.dailyEnergy as DailyEnergyLevel); setDailyMood(value.dailyMood as DailyMood);
  };
  const undoCloudRestore = async () => {
    const active = baseline.current;
    if (cloudBusy || cloudInFlight.current || active?.scope !== snapshotScope) { setCloudRestoreBlocked(true); return; }
    setCloudBusy(true);
    try {
      const undo = await readRestoreUndo(snapshotScope);
      const pending = await readPendingLifeSnapshots(snapshotScope);
      const fingerprint = (value: OmniLifeDataSnapshot) => JSON.stringify(parseOmniLifeDataSnapshot(JSON.stringify(value)));
      if (!undo || pending.length || fingerprint(active.snapshot) !== fingerprint(undo.restored) || currentScope.current !== snapshotScope || baseline.current !== active) { setCloudRestoreBlocked(true); return; }
      await preserveLocalBeforeRestore(snapshotScope, active.snapshot);
      if (currentScope.current !== snapshotScope || baseline.current !== active) { setCloudRestoreBlocked(true); return; }
      // The regular outbox uploads this as a new edit, using revision checks.
      applyMergedData(undo.previous);
      setHasRestoreUndo(false);
    } catch { setCloudPanelError("restore"); }
    finally { setCloudBusy(false); }
  };
  const importWebInput = useRef<HTMLInputElement | null>(null);
  const showImportPreview = (raw: string) => {
    if (currentScope.current !== snapshotScope) return;
    const rows = readImportRows(raw);
    setImportReview({ scope: snapshotScope, rows });
    setImportStatus("idle");
  };
  const chooseImport = async () => {
    if (importStatus === "reading" || cloudBusy) return;
    setImportReview(null);
    if (Platform.OS === "web") { importWebInput.current?.click(); return; }
    try {
      const pick = await DocumentPicker.getDocumentAsync({ type: ["application/json", "text/plain"], copyToCacheDirectory: true, multiple: false });
      if (pick.canceled || currentScope.current !== snapshotScope) return;
      setImportStatus("reading");
      const file = pick.assets[0];
      if (!file || (file.size ?? 0) > 4_000_000) throw new Error("large");
      const raw = file.file ? await file.file.text() : await FileSystem.readAsStringAsync(file.uri);
      showImportPreview(raw);
    } catch { if (currentScope.current === snapshotScope) setImportStatus("invalid"); }
  };
  const importPreview = importReview?.scope === snapshotScope && baseline.current?.scope === snapshotScope ? mergeImportRows(baseline.current.snapshot, importReview.rows) : null;
  const confirmImport = async () => {
    const current = baseline.current;
    if (importReview?.scope !== snapshotScope || current?.scope !== snapshotScope || cloudBusy) return;
    const { merged, total } = mergeImportRows(current.snapshot, importReview.rows);
    if (!total) { setImportStatus("nothing"); setImportReview(null); return; }
    setImportStatus("reading");
    try {
      await preserveLocalBeforeRestore(snapshotScope, current.snapshot);
      if (currentScope.current !== snapshotScope || baseline.current !== current) { setImportStatus("idle"); return; }
      await enqueueLifeSnapshot(snapshotScope, merged, true);
      if (currentScope.current !== snapshotScope || baseline.current !== current) { setImportStatus("idle"); return; }
      baseline.current = { scope: snapshotScope, snapshot: merged, serialized: JSON.stringify(merged) };
      applyMergedData(merged);
      setCloudRetry((value) => value + 1);
      setImportReview(null); setImportStatus("done");
    } catch { setImportStatus("invalid"); }
  };
  const confirmCloudRestore = (backup: CloudBackup) => {
    if (cloudBusy || cloudRenewing || manualBackupRequested.current) return;
    Alert.alert(t("ترجع النسخة دي؟", "Restore this backup?"), t("ده هيستبدل نسخة التليفون والسحابة. هيتحفظ احتياطي من النسختين الحاليتين.", "This replaces the device and cloud copies. Both current copies are backed up first."), [
      { text: t("إلغاء", "Cancel"), style: "cancel" },
      { text: t("استرجاع", "Restore"), onPress: () => { void restoreCloudCopy(backup); } },
    ]);
  };
  const backupRows = backupList.status === "ready" ? backupList.rows : [];
  const latestBackup = backupRows[0];
  const selectedBackup = backupRows.find((row) => row.id === selectedBackupId) ?? latestBackup;
  const backupDate = (row: CloudBackup) => row.createdAt.toLocaleDateString(isArabic ? "ar-EG-u-nu-latn" : "en", { dateStyle: "medium" });
  const backupTime = (row: CloudBackup) => row.createdAt.toLocaleTimeString(isArabic ? "ar-EG-u-nu-latn" : "en", { timeStyle: "short" });
  const formatBackupNumber = (n: number) => new Intl.NumberFormat(isArabic ? "ar-EG-u-nu-latn" : "en", { maximumFractionDigits: 1 }).format(n);
  const backupSize = (row: CloudBackup) => typeof row.byteSize === "number" && Number.isFinite(row.byteSize) && row.byteSize > 0 ? ` · ${formatBackupNumber(row.byteSize >= 1_048_576 ? row.byteSize / 1_048_576 : Math.max(0.1, row.byteSize / 1024))} ${row.byteSize >= 1_048_576 ? t("م.ب", "MB") : t("ك.ب", "KB")}` : "";
  // تفضيلات المستخدم تفضل محفوظة بين الجلسات مش في الذاكرة بس.
  useEffect(() => {
    void AsyncStorage.getItem(OMNI_PREFS_STORAGE_KEY).then((stored) => {
      if (!stored) return;
      try {
        const parsed = JSON.parse(stored) as { isArabic?: boolean; hapticsEnabled?: boolean; dailyBriefingEnabled?: boolean };
        if (typeof parsed.isArabic === "boolean") setIsArabic(parsed.isArabic);
        if (typeof parsed.hapticsEnabled === "boolean") setHapticsEnabled(parsed.hapticsEnabled);
        if (typeof parsed.dailyBriefingEnabled === "boolean") setDailyBriefingEnabled(parsed.dailyBriefingEnabled);
      } catch { /* keep the defaults */ }
    }).finally(() => setPrefsHydrated(true));
  }, []);

  useEffect(() => {
    if (!prefsHydrated) return;
    void AsyncStorage.setItem(OMNI_PREFS_STORAGE_KEY, JSON.stringify({ isArabic, hapticsEnabled, dailyBriefingEnabled }));
  }, [prefsHydrated, isArabic, hapticsEnabled, dailyBriefingEnabled]);

  // قاعدة الاتجاه الواحدة: العربي يمين والإنجليزي شمال، في كل شاشة.
  useEffect(() => { setDirectionLanguage(isArabic); }, [isArabic]);

  // الأذان بيتعاد جدولته كل مرة التطبيق يفتح، مش بس لما المستخدم يدخل تاب العبادة،
  // عشان الألارمات الدقيقة تفضل مجهّزة أيام قدام.
  useEffect(() => {
    if (!religionScope) return;
    void scheduleAdhanFromSettings(religionScope, new Date(), isArabic).catch(() => null);
    void syncPrayerWidgetFromSettings(religionScope).catch(() => null);
  }, [religionScope, isArabic]);


  // عدّاد العادات مربوط باليوم: أول ما اليوم يتغيّر بيرجع صفر لوحده.
  useEffect(() => {
    const timer = setInterval(() => setHabitDay(habitDayStamp()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => { habitCountsRef.current = habitCompletionCounts; }, [habitCompletionCounts]);

  const [isImportingContact, setIsImportingContact] = useState(false);
  const [recurringFinanceEditorVisible, setRecurringFinanceEditorVisible] = useState(false);
  const [editingRecurringEntryId, setEditingRecurringEntryId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<typeof seedNotifications>([]);
  const [promotionInbox, setPromotionInbox] = useState<PromotionInboxItem[]>([]);
  const [remotePushToken, setRemotePushToken] = useState<string | null>(null);
  const [taskFilter, setTaskFilter] = useState("all");
  const [habitSection, setHabitSection] = useState<"streaks" | "wheel" | "zen">("streaks");
  const [financeTab, setFinanceTab] = useState<"cashflow" | "ideas" | "contacts">("cashflow");
  const [wheel, setWheel] = useState<Record<string, number>>({ الصحة: 86, العمل: 74, المال: 68, العلاقات: 81, التطور: 78, الروح: 72 });
  const [zenRunning, setZenRunning] = useState(false);
  const [zenSeconds, setZenSeconds] = useState(25 * 60);
  const [composer, setComposer] = useState<ComposerType>(null);
  const [plannerMode, setPlannerMode] = useState<PlannerMode>(null);
  const [draft, setDraft] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  // اتجاه الحركة في نفس شاشة المصروف: «صرفت» خارج، و«دخلت/قبضت» داخل.
  const [expenseDirection, setExpenseDirection] = useState<"expense" | "income">("expense");
  const [expenseCategory, setExpenseCategory] = useState("");
  // تصنيفات المصروفات: الافتراضية + اللي المستخدم ضافها.
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [newCategoryOpen, setNewCategoryOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  useEffect(() => {
    void AsyncStorage.getItem("omni-life:custom-categories:v1").then((raw) => {
      if (!raw) return;
      try { const parsed = JSON.parse(raw) as unknown; if (Array.isArray(parsed)) setCustomCategories(parsed.filter((item): item is string => typeof item === "string")); } catch { /* ignore */ }
    });
  }, []);
  const persistCustomCategories = (next: string[]) => {
    setCustomCategories(next);
    void AsyncStorage.setItem("omni-life:custom-categories:v1", JSON.stringify(next));
  };
  const [receiptUri, setReceiptUri] = useState<string | null>(null);
  const [categoryTargetId, setCategoryTargetId] = useState<string | null>(null);
  const [smsTrackerEnabled, setSmsTrackerEnabled] = useState(false);
  const [smsScanSummary, setSmsScanSummary] = useState<{ scanned: number; imported: number; at: number } | null>(null);
  const [globalSearch, setGlobalSearch] = useState("");
  const [smsDailyLimit, setSmsDailyLimit] = useState(DEFAULT_DAILY_SPENDING_LIMIT_EGP);
  const [isSmsScanRunning, setIsSmsScanRunning] = useState(false);
  const [isGeneratingFrictionTaskId, setIsGeneratingFrictionTaskId] = useState<string | null>(null);
  const [categoryBudgets, setCategoryBudgets] = useState<Record<string, number>>({});
  const [budgetAlertKeys, setBudgetAlertKeys] = useState<Record<string, true>>({});
  const [taskToSchedule, setTaskToSchedule] = useState<string | null>(null);
  const [selectedFocusTaskId, setSelectedFocusTaskId] = useState<string | null>(null);
  const [taskScheduledAt, setTaskScheduledAt] = useState(() => new Date(Date.now() + 60 * 60 * 1000));
  const [toast, setToast] = useState("");
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [checkoutPlan, setCheckoutPlan] = useState<"pro_monthly" | "pro_annual" | "lifetime">("pro_monthly");
  const [chatInput, setChatInput] = useState("");
  const [chat, setChat] = useState<ChatMessage[]>([
    { id: "a1", from: "ai", text: "مرحبًا بك في Omni Life Center. أستطيع مساعدتك في كسر التسويف، تنظيم الطاقة، أو مراجعة توازن يومك." },
  ]);
  const [weeklyPersona, setWeeklyPersona] = useState<WeeklyPersona>("gentle");
  const [gamification, setGamification] = useState<GamificationState>({ xp: 0, level: 1, badges: [], completedTasks: 0, habitDays: 0, financeDays: 0 });
  const [gamificationHydrated, setGamificationHydrated] = useState(false);
  const [recoveryTaskId, setRecoveryTaskId] = useState<string | null>(null);
  const [recoveryHabitId, setRecoveryHabitId] = useState<string | null>(null);
  // العناصر اللي اتعالجت من كارت التعافي — عشان الكارت ميرجعش يفتح على نفس الحاجة.
  const [recoveryHandled, setRecoveryHandled] = useState<RecoveryHandledMap>({});
  const [brainDumpVisible, setBrainDumpVisible] = useState(false);
  const [energyFeedbackTaskId, setEnergyFeedbackTaskId] = useState<string | null>(null);
  const [eveningClosureEnabled, setEveningClosureEnabled] = useState(true);
  const [eveningClosureAt, setEveningClosureAt] = useState(() => { const date = new Date(); date.setHours(23, 0, 0, 0); return date; });
  const [eveningClosureHydrated, setEveningClosureHydrated] = useState(false);
  const [soundPreferences, setSoundPreferences] = useState<SoundPreferences>(DEFAULT_SOUND_PREFERENCES);
  const [pomodoroDurations, setPomodoroDurations] = useState<PomodoroDurations>(DEFAULT_POMODORO_DURATIONS);
  // دقايق تركيز النهاردة — بتتحفظ على الجهاز عشان ودجة التركيز تعرضها.
  const [focusToday, setFocusToday] = useState<{ day: string; minutes: number; sessions: number }>({ day: "", minutes: 0, sessions: 0 });
  const [pomodoroHydrated, setPomodoroHydrated] = useState(false);
  const [focusDndEnabled, setFocusDndEnabled] = useState(false);
  const [focusDndHydrated, setFocusDndHydrated] = useState(false);
  const [backgroundReliability, setBackgroundReliability] = useState({ available: false, exactAlarmAllowed: false, batteryOptimizationIgnored: false });
  const [smsSettingsHydrated, setSmsSettingsHydrated] = useState(false);
  const [categoryBudgetsHydrated, setCategoryBudgetsHydrated] = useState(false);
  const eveningClosureNotificationId = useRef<string | null>(null);

  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const updateSoundPreferences = (next: SoundPreferences) => {
    setSoundPreferences(next);
    void saveSoundPreferences(next);
  };
  const homeGuidanceScope = manualProfile?.email ?? user?.email ?? null;
  const handleFocusDndChange = useCallback((active: boolean) => {
    if (!focusDndEnabled) return;
    void setFocusDoNotDisturb(active).then((applied) => {
      if (active && !applied) setToast(t("لم يتوفر إذن عدم الإزعاج بعد. امنحه من الإعدادات أو واصل التركيز دون تفعيله.", "Do Not Disturb access is not ready. Grant it in Settings or continue focusing without it."));
    }).catch(() => undefined);
  }, [focusDndEnabled, isArabic]);
  const openFocusDndAccess = () => {
    void requestFocusDndAccess().then((result) => {
      if (result === "unavailable") setToast(t("عدم الإزعاج التلقائي يتوفر في نسخة Android مخصصة فقط.", "Automatic Do Not Disturb is available only in a custom Android build."));
      else setToast(t("افتح إعدادات Android وامنح OMNI LIFE إذن عدم الإزعاج، ثم ارجع للتطبيق.", "Open Android Settings, grant OMNI LIFE Do Not Disturb access, then return to the app."));
    });
  };
  const refreshBackgroundReliability = useCallback(() => {
    void getAndroidBackgroundReliabilityStatus().then(setBackgroundReliability).catch(() => setBackgroundReliability({ available: false, exactAlarmAllowed: false, batteryOptimizationIgnored: false }));
  }, []);
  const openExactAlarmAccess = () => {
    void openAndroidExactAlarmSettings().then((opened) => {
      if (!opened) setToast(t("إذن التنبيهات الدقيقة متاح في نسخة Android مخصصة فقط.", "Exact-alarm access is available only in a custom Android build."));
    }).finally(() => setTimeout(refreshBackgroundReliability, 600));
  };
  const openBatteryOptimizationAccess = () => {
    void openAndroidBatteryOptimizationSettings().then((opened) => {
      if (!opened) setToast(t("إعدادات البطارية متاحة في نسخة Android مخصصة فقط.", "Battery settings are available only in a custom Android build."));
    }).finally(() => setTimeout(refreshBackgroundReliability, 600));
  };
  useEffect(() => {
    void loadSoundPreferences().then(setSoundPreferences);
    void loadInformationContent().then((content) => { setInformationContent(content); setInformationHydrated(true); });
  }, []);
  useEffect(() => {
    if (informationHydrated) void saveInformationContent(informationContent);
  }, [informationContent, informationHydrated]);
  useEffect(() => {
    void AsyncStorage.getItem(POMODORO_DURATIONS_STORAGE_KEY).then((stored) => {
      if (!stored) return;
      try { setPomodoroDurations(normalizePomodoroDurations(JSON.parse(stored) as Partial<PomodoroDurations>)); } catch { setPomodoroDurations(DEFAULT_POMODORO_DURATIONS); }
    }).finally(() => setPomodoroHydrated(true));
  }, []);
  useEffect(() => {
    if (!pomodoroHydrated) return;
    void AsyncStorage.setItem(POMODORO_DURATIONS_STORAGE_KEY, JSON.stringify(pomodoroDurations));
  }, [pomodoroDurations, pomodoroHydrated]);
  useEffect(() => {
    void AsyncStorage.getItem(FOCUS_DND_STORAGE_KEY).then((stored) => setFocusDndEnabled(stored === "true")).finally(() => setFocusDndHydrated(true));
  }, []);
  useEffect(() => {
    if (!focusDndHydrated) return;
    void AsyncStorage.setItem(FOCUS_DND_STORAGE_KEY, String(focusDndEnabled));
  }, [focusDndEnabled, focusDndHydrated]);
  useEffect(() => { refreshBackgroundReliability(); }, [refreshBackgroundReliability]);
  const unreadCount = notifications.filter((item) => !item.read).length + promotionInbox.filter((item) => !item.read).length;
  const adminEmail = user?.email ?? manualProfile?.email ?? null;
  // Only send tasks after this account has loaded. Clear the widget when signed out.
  useEffect(() => {
    if (!manualReady || (!manualProfile && authLoading)) return;
    if (!snapshotScope) {
      void updateAndroidTaskWidget([]).catch(() => undefined);
      return;
    }
    if (snapshotReadyScope !== snapshotScope) return;
    const update = () => { void updateAndroidTaskWidget(tasks).catch(() => undefined); };
    update();
    const state = AppState.addEventListener("change", (next) => { if (next === "active") update(); });
    return () => state.remove();
  }, [authLoading, manualProfile, manualReady, snapshotReadyScope, snapshotScope, tasks]);
  // Repaint once on launch so a freshly installed or updated app never leaves the widget blank.
  useEffect(() => {
    void refreshAndroidTaskWidget();
  }, []);

  // A widget tap opens the app; the pending action decides whether to jump to tasks or start a new one.
  const widgetActionHandled = useRef(false);
  useEffect(() => {
    if (widgetActionHandled.current) return;
    widgetActionHandled.current = true;
    void (async () => {
      const action = await consumeAndroidTaskWidgetAction();
      if (action === "omni.widget.ADD_TASK") setPlannerMode("task");
      else if (action === "omni.widget.OPEN_TASKS") setScreen("tasks");
    })();
  }, []);

  const queryClient = useQueryClient();
  const adminCandidate = manualReady && !authLoading && isAuthorizedOmniAdmin(adminEmail);
  // Use a small, existing route protected by the server's sole-owner guard.
  // The local email only avoids admin requests from ordinary accounts.
  const adminAccess = trpc.admin.dashboard.metrics.useQuery(undefined, { enabled: adminCandidate, retry: false, staleTime: 30_000 });
  const isAdmin = adminCandidate && adminAccess.isSuccess;
  const hasReadyIdentity = manualReady && Boolean(manualProfile?.email ?? user?.email);
  const notificationScope = (manualProfile?.email ?? user?.email ?? "").trim().toLowerCase();
  const isAdminDataScreen = false; // Section queries load on demand in AdminDashboardView.
  const wheelAverage = Math.round(Object.values(wheel).reduce((sum, value) => sum + value, 0) / Object.keys(wheel).length);
  const auditQuery = trpc.admin.audit.list.useQuery(undefined, { enabled: isAdminDataScreen, staleTime: 60_000 });
  const recordAuditMutation = trpc.admin.audit.record.useMutation({ onSuccess: () => { void auditQuery.refetch(); } });
  // المشاركة: خدمة مستقلة على سيرفر المشاركة، بهوية المستخدم في التطبيق — مفيش أي اعتماد على جلسة الـAPI الأساسية.
  const shareUserId = (manualProfile?.id ?? snapshotScope ?? "").trim();
  const registerRemoteDeviceMutation = trpc.notifications.registerDevice.useMutation();
  const recordCampaignLinkClick = trpc.notifications.recordCampaignLinkClick.useMutation().mutateAsync;
  const setMutedSectionsMutation = trpc.notifications.setMutedSections.useMutation();
  const campaignQuery = trpc.admin.campaigns.list.useQuery(undefined, { enabled: isAdminDataScreen, staleTime: 60_000 });
  const createCampaignMutation = trpc.admin.campaigns.create.useMutation({ onSuccess: () => { void campaignQuery.refetch(); void auditQuery.refetch(); } });
  const inAppAdsQuery = trpc.admin.advertisements.list.useQuery(undefined, { enabled: isAdminDataScreen, staleTime: 60_000 });
  const createInAppAdMutation = trpc.admin.advertisements.create.useMutation({ onSuccess: () => { void inAppAdsQuery.refetch(); void auditQuery.refetch(); } });
  const setInAppAdActiveMutation = trpc.admin.advertisements.setActive.useMutation({ onSuccess: () => { void inAppAdsQuery.refetch(); void auditQuery.refetch(); } });
  const entitlementQuery = trpc.subscriptions.entitlement.useQuery(undefined, { enabled: hasReadyIdentity, staleTime: 60_000 });
  const productivityCoachMutation = trpc.productivityCoach.advise.useMutation();
  const aiFrictionMutation = trpc.aiAssistance.frictionSteps.useMutation();
  const aiRoutineCopyMutation = trpc.aiAssistance.notificationCopy.useMutation();
  const aiContextualAlertMutation = trpc.aiAssistance.contextualAlert.useMutation();
  const weeklySnapshotMutation = trpc.weeklyRetrospective.syncSnapshot.useMutation();
  const weeklyReportQuery = trpc.weeklyRetrospective.latest.useQuery(undefined, { enabled: hasReadyIdentity && screen === "weeklyReport", staleTime: 60_000 });
  const weeklyScheduleMutation = trpc.weeklyRetrospective.enableFridaySchedule.useMutation();
  const gamificationQuery = trpc.gamification.current.useQuery(undefined, { enabled: hasReadyIdentity && screen === "dashboard", staleTime: 60_000 });
  const saveGamificationMutation = trpc.gamification.save.useMutation();
  const focusTimeSummaryQuery = trpc.behavioralState.focusTimeSummary.useQuery(undefined, { enabled: hasReadyIdentity && screen === "dashboard", staleTime: 60_000 });
  const recordFocusSessionMutation = trpc.behavioralState.recordFocusSession.useMutation();
  const verifyManualProfileMutation = trpc.manualAuth.login.useMutation();
  const deleteAccountMutation = trpc.manualAuth.deleteAccount.useMutation();
  const deleteMyAccountMutation = trpc.manualAuth.deleteMyAccount.useMutation();
  const exportManualAccountMutation = trpc.manualAuth.exportData.useMutation();
  const hasPlanningPremium = isAdmin || hasPremiumAccess(entitlementQuery.data);
  const reminderTier: ReminderTier = isAdmin || entitlementQuery.data?.tier === "lifetime" ? "elite" : hasPlanningPremium ? "pro" : "free";
  const showDailyTransactionLimitPaywall = () => {
    setCheckoutPlan("pro_monthly");
    setPaywallVisible(true);
    setToast(t(`الخطة المجانية تتيح ${FREE_DAILY_TRANSACTION_LIMIT} معاملات يدوية يوميًا. اشترك لإضافة معاملات بلا حد.`, `The Free plan allows ${FREE_DAILY_TRANSACTION_LIMIT} manual daily transactions. Subscribe for unlimited entries.`));
  };
  const openDailyExpenseComposer = () => {
    if (!canAddDailyManualTransaction(subs, hasPlanningPremium, new Date())) {
      showDailyTransactionLimitPaywall();
      return;
    }
    setDraft("");
    setExpenseAmount("");
    setExpenseCategory(t("مصروف يومي", "Daily expense"));
    setComposer("expense");
  };
  const prioritizedHomeTasks = useMemo(() => prioritizeTasksForToday(tasks, dailyEnergy, dailyMood), [dailyEnergy, dailyMood, tasks]);
  const todayHabitCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const habit of habits) counts[habit.id] = habitCompletionCounts[`${habit.id}:${habitDay}`] ?? 0;
    return counts;
  }, [habitCompletionCounts, habitDay, habits]);
  // ودجت العادات: بنبعت عادات النهاردة كل ما تتغير، عشان الودجت يفضل صح.
  useEffect(() => {
    void syncHabitWidget(buildHabitWidgetItems({ habits, counts: habitCompletionCounts, isPremium: hasPlanningPremium }));
  }, [habitCompletionCounts, habits, hasPlanningPremium]);
  // ودجة المهام على الشاشة الرئيسية: المهام المفتوحة الأول.
  useEffect(() => {
    const ordered = [...tasks].sort((a, b) => Number(a.done) - Number(b.done));
    void syncTasksWidget(ordered.slice(0, 6).map((task) => ({ id: task.id, title: task.title, done: task.done })));
  }, [tasks]);
  // ودجة اليوم والتاريخ: الميلادي والهجري.
  useEffect(() => {
    const now = new Date();
    const hijri = hijriDate(now);
    const months = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
    const weekdays = ["الأحد", "الاتنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
    void syncDateWidget({
      day: String(now.getDate()),
      month: months[now.getMonth()] ?? "",
      weekday: weekdays[now.getDay()] ?? "",
      hijriDay: String(hijri.day),
      hijriMonth: hijri.monthName,
      hijriYear: String(hijri.year),
    });
  }, []);
  // دقايق تركيز النهاردة بتتقري من الجهاز أول ما الشاشة تفتح، وبتتصفّر مع اليوم الجديد.
  useEffect(() => {
    let active = true;
    const dayKey = new Date().toISOString().slice(0, 10);
    AsyncStorage.getItem("omni-life:focus-today:v1").then((raw) => {
      if (!active || !raw) return;
      try {
        const parsed = JSON.parse(raw) as { day?: string; minutes?: number; sessions?: number };
        if (parsed.day !== dayKey) return;
        setFocusToday({ day: dayKey, minutes: Math.max(0, Math.round(parsed.minutes ?? 0)), sessions: Math.max(0, Math.round(parsed.sessions ?? 0)) });
      } catch {
        // مخزّن تالف — بنبدأ من صفر.
      }
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  // ودجة التركيز: دقايق تركيز النهاردة مقابل الهدف.
  useEffect(() => {
    void syncFocusWidget({ minutes: focusToday.minutes, goal: 50, sessions: focusToday.sessions });
  }, [focusToday]);
  const completedHabitIds = useMemo(() => habits.filter((habit) => (todayHabitCounts[habit.id] ?? 0) >= habitDailyTarget(habit.reminderTimes, hasPlanningPremium)).map((habit) => habit.id), [todayHabitCounts, habits, hasPlanningPremium]);
  const completedTaskCount = useMemo(() => tasks.filter((task) => task.done).length, [tasks]);
  const cashWithdrawals = useMemo(() => subs.filter((entry) => isCashWithdrawal(entry)), [subs]);
  const expenseSubs = useMemo(() => subs.filter((entry) => !isCashWithdrawal(entry)), [subs]);
  const dailyExpenseEgp = useMemo(() => {
    const today = new Date();
    return sumSpending(subs.filter((entry) => isRecordedOnDate(entry.recordedAt, today)));
  }, [subs]);
  const notificationUserName = (manualProfile?.fullName ?? user?.name ?? "").trim();
  const monthlyCategoryReport = useMemo(() => buildMonthlyCategoryReport(subs.filter((entry) => entry.kind === "daily_expense"), new Date()), [subs]);
  const categoryBudgetStatuses = useMemo(() => buildCategoryBudgetStatuses(monthlyCategoryReport, categoryBudgets), [categoryBudgets, monthlyCategoryReport]);
  const recentAdminItems = useMemo<AdminRecentAddition[]>(() => {
    const fallbackTime = new Date(0).toISOString();
    return [
      ...tasks.map((item) => ({ id: item.id, type: "task" as const, title: item.title, detail: item.detail, createdAt: item.createdAt ?? item.scheduledAt ?? fallbackTime })),
      ...habits.map((item) => ({ id: item.id, type: "habit" as const, title: item.title, detail: item.detail, createdAt: item.createdAt ?? fallbackTime })),
      ...ideas.map((item) => ({ id: item.id, type: "idea" as const, title: item.title, detail: item.detail, createdAt: item.createdAt ?? fallbackTime })),
      ...subs.filter((item) => item.kind === "daily_expense").map((item) => ({ id: item.id, type: "expense" as const, title: item.title, amountEgp: item.amount, category: item.category, createdAt: item.recordedAt ?? fallbackTime })),
    ].sort((left, right) => Date.parse(right.createdAt ?? fallbackTime) - Date.parse(left.createdAt ?? fallbackTime)).slice(0, 12);
  }, [habits, ideas, subs, tasks]);
  const energyMatrix = useMemo(() => buildEnergyMatrix(tasks), [tasks]);
  const tunnelTask = useMemo(() => {
    const selected = selectedFocusTaskId ? tasks.find((task) => task.id === selectedFocusTaskId && !task.done) : undefined;
    return selected ?? chooseTunnelTask(tasks);
  }, [selectedFocusTaskId, tasks]);
  const weeklyPreview = useMemo(() => buildWeeklyReport({ completedTasks: completedTaskCount, delayedTasks: tasks.filter((task) => !task.done && task.reschedules > 0).length, habitsCompleted: completedHabitIds.length, habitsPlanned: habits.length, expensesEgp: dailyExpenseEgp, budgetOverages: categoryBudgetStatuses.filter((status) => status.exceeded).length, xpEarned: gamification.xp, energyRecharge: energyMatrix.recharge, energyBalanced: energyMatrix.balanced, energyDrain: energyMatrix.drain }, weeklyPersona), [categoryBudgetStatuses, completedHabitIds.length, completedTaskCount, dailyExpenseEgp, energyMatrix.balanced, energyMatrix.drain, energyMatrix.recharge, gamification.xp, habits.length, tasks, weeklyPersona]);
  const editingRecurringDraft = useMemo<RecurringFinanceDraft | null>(() => {
    const entry = editingRecurringEntryId ? subs.find((item) => item.id === editingRecurringEntryId) : undefined;
    if (!entry || entry.kind === "daily_expense") return null;
    const kind: RecurringFinanceKind = entry.kind === "installment" || entry.kind === "savings_circle" || entry.kind === "subscription" ? entry.kind : "subscription";
    return { title: entry.title, amount: entry.amount, kind, reminderFrequency: entry.reminderFrequency ?? "monthly", reminderAt: entry.reminderAt ?? new Date().toISOString(), endsAt: entry.endsAt, earlyReminderMinutes: entry.earlyReminderMinutes ?? 0 };
  }, [editingRecurringEntryId, subs]);
  const reminderEditorContact = useMemo(() => contactReminderEditorId ? contacts.find((contact) => contact.id === contactReminderEditorId) ?? null : null, [contactReminderEditorId, contacts]);

  const openPremiumScreen = (target: Screen) => {
    if (isAdmin || canAccessPremiumFeature(entitlementQuery.data, () => setPaywallVisible(true))) setScreen(target);
  };

  const dismissActiveHomeGuidance = () => {
    const activeTip = homeGuidanceProgress ? getActiveHomeGuidanceTip(homeGuidanceProgress) : null;
    if (!activeTip || !homeGuidanceScope || !homeGuidanceProgress) return;
    const next = dismissHomeGuidanceTip(homeGuidanceProgress, activeTip.id);
    setHomeGuidanceProgress(next);
    void saveHomeGuidanceProgress(homeGuidanceScope, next);
  };

  const toggleHomeGuidance = (enabled: boolean) => {
    if (!homeGuidanceScope || !welcomeCompletedAt) return;
    const baseline = homeGuidanceProgress ?? createHomeGuidanceProgress(new Date(welcomeCompletedAt));
    const next = setHomeGuidanceEnabled(baseline, enabled);
    setHomeGuidanceProgress(next);
    void saveHomeGuidanceProgress(homeGuidanceScope, next);
  };

  const restartInteractiveGuidance = () => {
    if (!homeGuidanceScope || !welcomeCompletedAt) return;
    const next = restartHomeGuidance();
    setHomeGuidanceProgress(next);
    void saveHomeGuidanceProgress(homeGuidanceScope, next);
    setToast(t("أُعيد تشغيل تلميحات الأسبوع الأول من اليوم.", "First-week tips restarted from today."));
  };

  const handleHomeGuidanceAction = (target: HomeGuidanceTarget) => {
    dismissActiveHomeGuidance();
    if (target === "tasks" || target === "focus") setScreen("tasks");
    else if (target === "habits") setScreen("habits");
    else if (target === "finance") setScreen("finance");
    else if (target === "ideas") setScreen("ideas");
    else if (target === "advisor") openPremiumScreen("advisor");
    else setScreen("notifications");
  };

  const updateCategoryBudget = (category: string, value: number) => {
    setCategoryBudgets((current) => ({ ...current, [category]: value }));
  };

  const recordAdminAction = async (action: string, targetType: string, targetId: string | undefined, details: string) => {
    if (!isAdmin) return false;
    try {
      await recordAuditMutation.mutateAsync({ action, targetType, targetId, details });
      return true;
    } catch {
      setToast(t("تعذر حفظ الإجراء الإداري. تحقق من صلاحية الحساب.", "The administrative action could not be saved. Verify account authorization."));
      return false;
    }
  };

  const handleAdminTaskAction = async (id: string, action: AdminTaskAction) => {
    const task = tasks.find((item) => item.id === id);
    if (!task || !(await recordAdminAction(action === "delete" ? "delete_task" : task.done ? "reopen_task" : "complete_task", "task", id, task.title))) return;
    if (action === "delete") setTasks((current) => current.filter((item) => item.id !== id));
    else setTasks((current) => current.map((item) => item.id === id ? { ...item, done: !item.done } : item));
    setToast(t("تم تنفيذ الإجراء الإداري على المهمة.", "Administrative task action completed."));
  };

  const handleAdminHabitAction = async (id: string, action: AdminHabitAction) => {
    const habit = habits.find((item) => item.id === id);
    if (!habit || !(await recordAdminAction(action === "delete" ? "delete_habit" : completedHabitIds.includes(id) ? "reset_habit" : "complete_habit", "habit", id, habit.title))) return;
    if (action === "delete") {
      setHabits((current) => current.filter((item) => item.id !== id));
      setHabitCompletionCounts((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
    } else {
      setHabitCompletionCounts((current) => ({
        ...current,
        [id]: completedHabitIds.includes(id) ? 0 : habitDailyTarget(habit.reminderTimes, hasPlanningPremium),
      }));
    }
    setToast(t("تم تنفيذ الإجراء الإداري على العادة.", "Administrative habit action completed."));
  };

  const handleAdminQuickEdit = (item: AdminRecentAddition) => {
    if (!isAdmin) return;
    if (item.type === "task") setTasks((current) => current.map((entry) => entry.id === item.id ? { ...entry, title: item.title, detail: item.detail ?? entry.detail } : entry));
    if (item.type === "habit") setHabits((current) => current.map((entry) => entry.id === item.id ? { ...entry, title: item.title, detail: item.detail ?? entry.detail } : entry));
    if (item.type === "idea") setIdeas((current) => current.map((entry) => entry.id === item.id ? { ...entry, title: item.title, detail: item.detail ?? entry.detail } : entry));
    if (item.type === "expense") {
      const previous = subs.find((entry) => entry.id === item.id);
      // A corrected automatic entry teaches the reader this merchant's name and category for next time.
      if (previous?.source === "sms" && previous.title !== item.title) void saveCorrection({ rawMerchant: previous.title, title: item.title, category: item.category });
      setSubs((current) => current.map((entry) => entry.id === item.id ? { ...entry, title: item.title, amount: item.amountEgp ?? entry.amount, category: item.category ?? entry.category } : entry));
    }
    void recordAdminAction("quick_edit_recent_addition", item.type, item.id, item.title);
  };

  const handleAdminBulkAction = async (action: AdminBulkAction) => {
    const labels: Record<AdminBulkAction, string> = { complete_all_tasks: "complete_all_tasks", reopen_all_tasks: "reopen_all_tasks", complete_all_habits: "complete_all_habits", reset_all_habits: "reset_all_habits" };
    if (!(await recordAdminAction(labels[action], action.includes("task") ? "task" : "habit", undefined, action))) return;
    if (action === "complete_all_tasks") setTasks((current) => current.map((task) => ({ ...task, done: true })));
    if (action === "reopen_all_tasks") setTasks((current) => current.map((task) => ({ ...task, done: false })));
    if (action === "complete_all_habits") setHabitCompletionCounts(Object.fromEntries(habits.map((habit) => [habit.id, habitDailyTarget(habit.reminderTimes, hasPlanningPremium)])));
    if (action === "reset_all_habits") setHabitCompletionCounts({});
    setToast(t("تم تنفيذ الإجراء الجماعي وتسجيله.", "Bulk action completed and recorded."));
  };

  const handleCreateCampaign = async (input: { title: string; body: string; destinationUrl?: string; targetScreen?: string; category: "announcement" | "promotion" | "usage_tip" | "rating_reminder" | "habit_tip" | "task_tip"; audience: "all_opted_in" | "manual_users" | "oauth_users"; delivery: "send_now" | "schedule"; scheduledAt?: Date }) => {
    if (!isAdmin) return;
    try {
      const result = await createCampaignMutation.mutateAsync(input);
      const scheduled = input.delivery === "schedule";
      setToast(scheduled ? t("تمت جدولة الحملة للأجهزة المشتركة في الإشعارات.", "Campaign scheduled for opted-in devices.") : t("تم إرسال الحملة للأجهزة المسجّلة والموافقة على الإشعارات.", "Campaign submitted to registered, opted-in devices."));
    } catch (error) {
      setToast(t("تعذر إنشاء الحملة. تحقق من إعدادات الإشعارات والموعد.", "The campaign could not be created. Verify push setup and the schedule."));
      console.warn("[Campaign] Create failed", error);
    }
  };

  const handleCreateInAppAd = async (input: { title: string; body: string; ctaLabel: string; placement: "home" | "tasks" | "habits" | "finance"; destinationUrl?: string }) => {
    if (!isAdmin) return;
    try {
      await createInAppAdMutation.mutateAsync(input);
      setToast(t("تم نشر الإعلان داخل التطبيق لحسابات Free.", "The in-app ad is now published for Free accounts."));
    } catch {
      setToast(t("تعذر نشر الإعلان. تأكد من الرابط الاختياري ثم حاول مجددًا.", "The ad could not be published. Check the optional link and try again."));
    }
  };

  const handleSetInAppAdActive = async (id: number, active: boolean) => {
    if (!isAdmin) return;
    try {
      await setInAppAdActiveMutation.mutateAsync({ id, active });
      setToast(active ? t("تم تفعيل الإعلان.", "Advertisement activated.") : t("تم إيقاف الإعلان.", "Advertisement paused."));
    } catch {
      setToast(t("تعذر تحديث حالة الإعلان.", "The advertisement status could not be updated."));
    }
  };

  /** تصدير نسخة من بيانات الحساب في ملف على الجهاز. */
  const handleExportData = async () => {
    const email = (manualProfile?.email ?? user?.email ?? "").trim().toLowerCase();
    if (!email) {
      setToast(t("مفيش حساب مسجّل دخول عشان يصدّر.", "There is no signed-in account to export."));
      return;
    }
    try {
      const local = await loadOmniLifeData(snapshotScope);
      await exportAccountData({ schemaVersion: 1, exportedAt: new Date().toISOString(), data: local } as never);
      setToast(t("اتصدّرت نسخة من بياناتك.", "A copy of your data was exported."));
    } catch {
      setToast(t("تعذر تصدير البيانات الآن.", "The data could not be exported."));
    }
  };

  /** حذف الحساب من جوه التطبيق — على السيرفر وبعدها بيمسح الجلسة المحلية. */
  const handleDeleteAccount = async (pin: string | null): Promise<boolean> => {
    const email = (manualProfile?.email ?? user?.email ?? "").trim().toLowerCase();
    if (!email) return false;
    try {
      // حساب بكلمة سر: المسار اللي بيتحقق من كلمة السر. حساب جوجل/تليجرام: مسار الجلسة مع تأكيد DELETE.
      if (pin) await deleteAccountMutation.mutateAsync({ email, pin, confirmation: "DELETE" });
      else await deleteMyAccountMutation.mutateAsync({ confirmation: "DELETE" });
      await clearManualProfile();
      setManualProfile(null);
      await logout().catch(() => undefined);
      setScreen("dashboard");
      setToast(t("اتحذف حسابك وكل بياناته.", "Your account and its data were deleted."));
      return true;
    } catch {
      return false;
    }
  };

  // نسخة احتياطية تلقائية كل أسبوع على حساب المستخدم على سيرفر التطبيق (نفس التخزين المجاني
  // اللي التطبيق شغال عليه — مفيش خدمة جديدة ولا كارت).
  useEffect(() => {
    let alive = true;
    void (async () => {
      const scope = snapshotScope;
      if (!scope) return;
      const last = await readLastBackupAt(scope);
      if (!alive) return;
      setLastBackupAt(last);
      if (shouldRunWeeklyBackup(last)) {
        checkpointRequested.current = true;
        await markBackupTaken(scope);
        if (!alive) return;
        setLastBackupAt(new Date().toISOString());
        setCloudRetry((value) => value + 1);
      }
    })();
    return () => {
      alive = false;
    };
  }, [snapshotScope]);

  // صحة اليوم على شاشة اليوم: نفس مصدر تاب الصحة (قرايات الجهاز + الإدخال اليدوي).
  useEffect(() => {
    if (screen !== "dashboard") return;
    let alive = true;
    void (async () => {
      try {
        const metrics = mergeMetrics(await loadManualMetrics(), await readTodayMetrics(new Date()));
        if (!alive) return;
        setTodayHealth({ steps: metrics.steps?.value ?? null, sleepMinutes: metrics.sleep?.value ?? null, waterLiters: metrics.water?.value ?? null });
      } catch {
        if (alive) setTodayHealth(null);
      }
    })();
    return () => { alive = false; };
  }, [screen]);

  // ملخص الصبح: إشعار واحد مجمّع بدل إشعارات متفرقة — مرة واحدة في اليوم.
  useEffect(() => {
    if (screen !== "dashboard" || !dailyBriefingEnabled || !prefsHydrated) return;
    const today = new Date().toISOString().slice(0, 10);
    if (briefingScheduledFor.current === today) return;
    briefingScheduledFor.current = today;
    void scheduleMorningBriefing({
      isArabic,
      openTasks: tasks.filter((task) => !task.done).length,
      habitsDone: completedHabitIds.length,
      habitsTotal: habits.length,
      nextPrayer: null,
    }).catch(() => undefined);
  }, [screen, dailyBriefingEnabled, prefsHydrated, isArabic, tasks, habits, completedHabitIds]);

  // تذكير المراجعة الأسبوعية: كل يوم أحد بالليل، مرة واحدة في الجلسة.
  useEffect(() => {
    if (screen !== "dashboard" || weeklyReminderScheduled.current) return;
    weeklyReminderScheduled.current = true;
    void scheduleWeeklyReviewReminder(isArabic).catch(() => undefined);
  }, [screen, isArabic]);

  /** تقرير PDF شامل من بيانات المستخدم، بيتولد على الجهاز. */
  const handleExportReport = async () => {
    if (reportBusy) return;
    setReportBusy(true);
    try {
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const spent = subs.reduce((total, entry) => {
        const at = entry.recordedAt ? new Date(entry.recordedAt).getTime() : Number.NaN;
        if (!Number.isFinite(at) || at < monthStart.getTime()) return total;
        return entry.transactionDirection === "income" ? total : total + entry.amount;
      }, 0);
      const income = subs.reduce((total, entry) => {
        const at = entry.recordedAt ? new Date(entry.recordedAt).getTime() : Number.NaN;
        if (!Number.isFinite(at) || at < monthStart.getTime()) return total;
        return entry.transactionDirection === "income" ? total + entry.amount : total;
      }, 0);
      // الأرقام الصحية بتتقرا من نفس المصدر اللي التاب بيعرضه: قرايات الجهاز + الإدخال اليدوي.
      const manualMetrics = await loadManualMetrics();
      const deviceMetrics = await readTodayMetrics(now);
      const metrics = mergeMetrics(manualMetrics, deviceMetrics);
      const loggedPrayers = showsReligiousFeatures(religionChoice) ? (await loadPrayerLog(snapshotScope, now)).length : 0;
      const input = {
        isArabic,
        now,
        tasks: { total: tasks.length, done: tasks.filter((task) => task.done).length, overdue: tasks.filter((task) => !task.done && task.scheduledAt && new Date(task.scheduledAt).getTime() < now.getTime()).length },
        habits: { total: habits.length, doneToday: completedHabitIds.length, bestStreak: habits.reduce((best, habit) => Math.max(best, (habit as { streak?: number }).streak ?? 0), 0) },
        health: { steps: metrics.steps?.value ?? null, sleepMinutes: metrics.sleep?.value ?? null, waterLiters: metrics.water?.value ?? null, pulse: metrics.pulse?.value ?? null },
        money: { spentThisMonth: spent, incomeThisMonth: income, currency: isArabic ? "ج.م" : "EGP" },
        worship: showsReligiousFeatures(religionChoice) ? { prayersLogged: loggedPrayers, prayersExpected: 5 } : null,
      };
      const sections = buildReportSections(input as never);
      const html = buildReportHtml(input as never, sections, buildImprovements(input as never));
      const result = await exportReportPdf(html, `omni-life-report-${now.toISOString().slice(0, 10)}`);
      setToast(result.shared ? t("التقرير جاهز واتفتح شيت المشاركة.", "The report is ready and the share sheet opened.") : t("التقرير اتحفظ على الجهاز.", "The report was saved on the device."));
    } catch {
      setToast(t("تعذر تجهيز التقرير دلوقتي.", "The report could not be prepared."));
    } finally {
      setReportBusy(false);
    }
  };

  const [backupBusy, setBackupBusy] = useState(false);
  const handleBackupNow = async () => {
    const scope = snapshotScope;
    if (!scope || backupBusy) return;
    // الزرار لازم يبان إنه اشتغل من غير ما تعتمد على توست بيختفي في ثانيتين.
    setBackupBusy(true);
    try {
      checkpointRequested.current = true;
      await markBackupTaken(scope);
      setLastBackupAt(new Date().toISOString());
      setCloudRetry((value) => value + 1);
      setToast(t("بتاخد نسخة احتياطية على حسابك دلوقتي.", "Taking a backup on your account now."));
    } finally {
      setBackupBusy(false);
    }
  };

  const handleLogout = async () => {
    await clearManualProfile();
    setManualProfile(null);
    await logout();
    queryClient.removeQueries({ queryKey: getQueryKey(trpc.admin) });
    setScreen("dashboard");
    setToast(t("تم تسجيل الخروج بنجاح.", "You have been signed out."));
  };

  const startTaskPomodoro = (id: string) => {
    const task = tasks.find((item) => item.id === id);
    const selectedId = task ? selectTaskForPomodoro(task.id, task.done) : null;
    if (!selectedId) return;
    setSelectedFocusTaskId(selectedId);
    setScreen("tunnel");
  };

  const handleManualProfile = async (profile: ManualProfileSession) => {
    await saveManualProfile(profile);
    setManualProfile(profile);
  };

  const renewCloudSession = async () => {
    const pin = cloudPin.trim();
    if (!manualProfile || !pin || cloudRenewing) return;
    setCloudPin("");
    setCloudPanelError(null);
    setCloudRenewing(true);
    try {
      const profile = await verifyManualProfileMutation.mutateAsync({ email: snapshotScope, pin });
      if (currentScope.current !== snapshotScope) return;
      if (profile.email.trim().toLowerCase() !== snapshotScope || !profile.manualSessionToken?.trim()) throw new Error("Session was not renewed");
      await handleManualProfile(profile);
      if (currentScope.current !== snapshotScope) return;
      if (snapshotReadyScope !== snapshotScope) setSnapshotRetry((value) => value + 1);
      else checkpointRequested.current = true;
      setCloudReauthOpen(false);
      setBackupListRetry((value) => value + 1);
      setCloudRetry((value) => value + 1);
    } catch {
      if (currentScope.current === snapshotScope) setCloudPanelError("renew");
    } finally { setCloudRenewing(false); }
  };

  const handleWelcomeSeen = () => {
    const completedAt = new Date().toISOString();
    void markWelcomeSeen(completedAt);
    setWelcomeSeen(true);
    setWelcomeCompletedAt(completedAt);
  };

  const openInformationPage = (page: InformationPageKey) => {
    setInformationPage(page);
    setScreen("information");
  };

  const saveEditableInformation = (next: InformationContent) => {
    setInformationContent(next);
    setToast(t("تم حفظ محتوى الصفحات.", "Page content saved."));
  };

  const routeFromNotification = useCallback((target: OmniNotificationTarget) => {
    if (target.id === "evening-brain-dump") {
      setScreen("dashboard");
      setBrainDumpVisible(true);
      return;
    }
    if (target.kind === "relationships") {
      setSelectedContactId(target.id);
      setScreen("relationships");
      setToast(isArabic ? "تم فتح جهة الاتصال المرتبطة بالتذكير." : "Opened the contact connected to this reminder.");
      return;
    }
    const destination: Screen = target.kind === "task" ? "tasks" : target.kind === "habit" ? "habits" : target.kind;
    setScreen(destination);
    setToast(isArabic ? "تم فتح القسم المرتبط بالتنبيه." : "Opened the section connected to this alert.");
  }, [isArabic]);

  const trackCampaignLinkClick = useCallback((click: CampaignLinkClick) => {
    void recordCampaignLinkClick(click).catch((error) => console.warn("[Campaign] Link click tracking failed", error));
  }, [recordCampaignLinkClick]);

  const campaignInboxQuery = trpc.notifications.inbox.useQuery(undefined, { enabled: hasReadyIdentity, staleTime: 60_000 });

  useEffect(() => {
    const items = campaignInboxQuery.data;
    if (!items || items.length === 0) return;
    void (async () => {
      const muted = await loadMutedSections(notificationScope);
      const deliverable = items.filter((item) => isSectionDeliverable(item.section, muted));
      setPromotionInbox((current) => deliverable.reduceRight((acc, item) => mergePromotionInbox(acc, { ...item, receivedAt: item.receivedAt ?? undefined }), current));
    })();
  }, [campaignInboxQuery.data, notificationScope]);

  const markCampaignCard = useCallback((card: CampaignCard) => {
    void (async () => {
      // A muted section stays silent in the app exactly as it does on the phone.
      const muted = await loadMutedSections(notificationScope);
      if (!isSectionDeliverable(card.section, muted)) return;
      setPromotionInbox((current) => mergePromotionInbox(current, card));
    })();
  }, [notificationScope]);

  const openCampaignSection = useCallback((section: NotificationSection) => {
    setScreen(notificationSectionScreen(section));
    setToast(isArabic ? "تم فتح قسم التنبيه." : "Opened the notification's section.");
  }, [isArabic]);

  const openCampaignScreen = useCallback((screen: string) => {
    if (!isNotificationScreen(screen)) return;
    setScreen(screen as Screen);
    setToast(isArabic ? "تم فتح الشاشة المطلوبة." : "Opened the linked screen.");
  }, [isArabic]);

  const openPromotionCard = useCallback((item: PromotionInboxItem) => {
    setPromotionInbox((current) => current.map((entry) => entry.campaignId === item.campaignId ? { ...entry, read: true } : entry));
    if (item.screen) {
      openCampaignScreen(item.screen);
      return;
    }
    if (item.externalUrl) {
      void Linking.openURL(item.externalUrl).catch((error) => console.warn("[Campaign] Unable to open campaign link", error));
      return;
    }
    openCampaignSection(item.section ?? "other");
  }, [openCampaignScreen, openCampaignSection]);

  const syncMutedSections = useCallback((muted: NotificationSection[]) => {
    if (!remotePushToken) return;
    setMutedSectionsMutation.mutate({ expoPushToken: remotePushToken, mutedSections: muted });
  }, [remotePushToken, setMutedSectionsMutation]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    let cancelled = false;
    const timer = setTimeout(() => { void (async () => {
      try {
        const stored = await AsyncStorage.getItem("omni-life-automatic-routine-ids");
        const previousIds = stored ? JSON.parse(stored) as string[] : [];
        const routineDate = new Date().toISOString().slice(0, 10);
        const copyKey = `${AI_ROUTINE_COPY_STORAGE_PREFIX}:${routineDate}:${isArabic ? "ar" : "en"}:${notificationUserName || "guest"}`;
        const cachedCopy = await AsyncStorage.getItem(copyKey);
        let aiCopy = cachedCopy ? JSON.parse(cachedCopy) : null;
        if (!aiCopy) {
          try {
            aiCopy = await aiRoutineCopyMutation.mutateAsync({
              userName: notificationUserName || undefined,
              isArabic,
              taskTitles: tasks.filter((task) => !task.done).slice(0, 8).map((task) => task.title),
              habitTitles: habits.slice(0, 8).map((habit) => habit.title),
              staleIdeaTitles: ideas.filter((idea) => idea.old && !idea.archived).slice(0, 6).map((idea) => idea.title),
            });
            await AsyncStorage.setItem(copyKey, JSON.stringify(aiCopy));
          } catch (error) {
            console.warn("[AI] Using local notification copy after Gemini request failed", error);
          }
        }
        const result = await scheduleAutomaticOmniRoutineNotifications(isArabic, previousIds, { completedTasks: completedTaskCount, expenseEgp: dailyExpenseEgp }, aiCopy ?? undefined, notificationUserName);
        if (!cancelled && result.ids.length > 0) await AsyncStorage.setItem("omni-life-automatic-routine-ids", JSON.stringify(result.ids));
      } catch (error) {
        console.warn("[Notifications] Automatic routine scheduling failed:", error);
      }
    })(); }, 700);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [completedTaskCount, dailyExpenseEgp, habits, ideas, isArabic, notificationUserName, tasks]);

  useEffect(() => {
    void configureOmniNotificationChannel();
  }, []);

  useEffect(() => {
    void Promise.all([loadManualProfile(), loadWelcomeSeen(), loadWelcomeCompletedAt()]).then(([profile, hasSeenWelcome, completedAt]) => {
      setManualProfile(profile);
      setWelcomeSeen(hasSeenWelcome);
      setWelcomeCompletedAt(completedAt);
      setManualReady(true);
    });
  }, []);

  useEffect(() => {
    if (!homeGuidanceScope || !welcomeCompletedAt) {
      setHomeGuidanceProgress(null);
      return;
    }
    let cancelled = false;
    void loadHomeGuidanceProgress(homeGuidanceScope, new Date(welcomeCompletedAt)).then((progress) => {
      if (!cancelled) setHomeGuidanceProgress(progress);
    });
    return () => { cancelled = true; };
  }, [homeGuidanceScope, welcomeCompletedAt]);

  useEffect(() => {
    void AsyncStorage.getItem("omni-life-bank-sms-settings").then((stored) => {
      if (!stored) return;
      try {
        const parsed = JSON.parse(stored) as { enabled?: boolean; dailyLimit?: number };
        setSmsTrackerEnabled(Boolean(parsed.enabled));
        if (Number.isFinite(parsed.dailyLimit) && (parsed.dailyLimit ?? 0) > 0) setSmsDailyLimit(parsed.dailyLimit as number);
      } catch { /* Keep safe defaults. */ }
    }).finally(() => setSmsSettingsHydrated(true));
  }, []);

  useEffect(() => {
    if (!smsSettingsHydrated) return;
    void AsyncStorage.setItem("omni-life-bank-sms-settings", JSON.stringify({ enabled: smsTrackerEnabled, dailyLimit: smsDailyLimit }));
  }, [smsDailyLimit, smsSettingsHydrated, smsTrackerEnabled]);

  // Mirrors the saved opt-in into the native receiver so live SMS capture matches the toggle.
  useEffect(() => {
    if (!smsSettingsHydrated) return;
    void setLiveSmsReceiverEnabled(smsTrackerEnabled);
  }, [smsSettingsHydrated, smsTrackerEnabled]);

  useEffect(() => {
    void Promise.all([
      AsyncStorage.getItem(CATEGORY_BUDGETS_STORAGE_KEY),
      AsyncStorage.getItem(CATEGORY_BUDGET_ALERTS_STORAGE_KEY),
    ]).then(([storedBudgets, storedAlerts]) => {
      try { if (storedBudgets) setCategoryBudgets(JSON.parse(storedBudgets) as Record<string, number>); } catch { /* Keep empty budgets. */ }
      try { if (storedAlerts) setBudgetAlertKeys(JSON.parse(storedAlerts) as Record<string, true>); } catch { /* Keep empty alert history. */ }
    }).finally(() => setCategoryBudgetsHydrated(true));
  }, []);

  useEffect(() => {
    if (!categoryBudgetsHydrated) return;
    void AsyncStorage.setItem(CATEGORY_BUDGETS_STORAGE_KEY, JSON.stringify(categoryBudgets));
  }, [categoryBudgets, categoryBudgetsHydrated]);

  useEffect(() => {
    void AsyncStorage.getItem(GAMIFICATION_STORAGE_KEY).then((stored) => {
      if (!stored) return;
      try { setGamification(JSON.parse(stored) as GamificationState); } catch { /* Start with a safe gamification profile. */ }
    }).finally(() => setGamificationHydrated(true));
  }, []);

  useEffect(() => {
    if (gamificationHydrated) void AsyncStorage.setItem(GAMIFICATION_STORAGE_KEY, JSON.stringify(gamification));
  }, [gamification, gamificationHydrated]);

  useEffect(() => {
    void AsyncStorage.getItem(EVENING_CLOSURE_STORAGE_KEY).then((stored) => {
      if (!stored) return;
      try {
        const parsed = JSON.parse(stored) as { enabled?: boolean; at?: string; notificationId?: string | null };
        if (typeof parsed.enabled === "boolean") setEveningClosureEnabled(parsed.enabled);
        if (parsed.at) {
          const restored = new Date(parsed.at);
          if (!Number.isNaN(restored.getTime())) setEveningClosureAt(restored);
        }
        eveningClosureNotificationId.current = parsed.notificationId ?? null;
      } catch { /* Keep the default 11 PM closure ritual. */ }
    }).finally(() => setEveningClosureHydrated(true));
  }, []);

  useEffect(() => {
    if (!eveningClosureHydrated) return;
    const persist = (notificationId: string | null) => AsyncStorage.setItem(EVENING_CLOSURE_STORAGE_KEY, JSON.stringify({ enabled: eveningClosureEnabled, at: eveningClosureAt.toISOString(), notificationId }));
    if (Platform.OS === "web") {
      void persist(null);
      return;
    }
    if (!eveningClosureEnabled) {
      void cancelEveningBrainDumpReminder(eveningClosureNotificationId.current).then(() => {
        eveningClosureNotificationId.current = null;
        return persist(null);
      });
      return;
    }
    void scheduleEveningBrainDumpReminder(isArabic, eveningClosureAt, eveningClosureNotificationId.current).then((identifier) => {
      eveningClosureNotificationId.current = identifier;
      return persist(identifier);
    }).catch(() => setToast(t("تعذر ضبط تذكير تفريغ الذهن. تحقق من إذن الإشعارات.", "Could not schedule the brain-dump reminder. Check notification permission.")));
  }, [eveningClosureAt, eveningClosureEnabled, eveningClosureHydrated, isArabic]);

  useEffect(() => {
    let active = true;
    void loadRecoveryHandled().then((map) => { if (active) setRecoveryHandled(map); }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!manualReady || recoveryTaskId || recoveryHabitId) return;
    const missed = getMissedTaskIds(tasks).filter((id) => {
      const task = tasks.find((item) => item.id === id);
      return !isRecoveryHandled(recoveryHandled, id, task?.scheduledAt);
    });
    if (missed.length) { setRecoveryTaskId(missed[0]); return; }
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const missedHabit = habits.find((habit) => habit.lastCompletedAt && new Date(habit.lastCompletedAt).getTime() < today.getTime() && !isRecoveryHandled(recoveryHandled, habit.id));
    if (missedHabit) setRecoveryHabitId(missedHabit.id);
  }, [habits, manualReady, recoveryHandled, recoveryHabitId, recoveryTaskId, tasks]);

  /** بيسجّل إن العنصر اتعالج (إعادة ضبط أو تأجيل) عشان الكارت ميرجعش يفتح عليه تاني. */
  const markRecoveryHandled = (id: string | null) => {
    if (!id) return;
    const at = new Date().toISOString();
    setRecoveryHandled((current) => {
      const next = { ...current, [id]: at };
      void saveRecoveryHandled(next);
      return next;
    });
  };

  useEffect(() => {
    const remote = gamificationQuery.data;
    if (!gamificationHydrated || !remote) return;
    const remoteState: GamificationState = { xp: remote.xpPoints, level: remote.level, completedTasks: remote.completedTasks, habitDays: remote.habitDays, financeDays: remote.financeDays, badges: remote.badges };
    setGamification((current) => remoteState.xp > current.xp ? remoteState : current);
  }, [gamificationHydrated, gamificationQuery.data]);

  useEffect(() => {
    if (!gamificationHydrated || !manualReady || (!manualProfile && !isAuthenticated)) return;
    const timer = setTimeout(() => { void saveGamificationMutation.mutateAsync(gamification).catch(() => undefined); }, 350);
    return () => clearTimeout(timer);
  }, [gamification, gamificationHydrated, isAuthenticated, manualProfile, manualReady, saveGamificationMutation]);

  useEffect(() => {
    if (!manualReady || (!manualProfile && !isAuthenticated)) return;
    const timer = setTimeout(() => {
      void weeklySnapshotMutation.mutateAsync({ persona: weeklyPersona, completedTasks: weeklyPreview.completedTasks, delayedTasks: weeklyPreview.delayedTasks, habitsCompleted: weeklyPreview.habitsCompleted, habitsPlanned: weeklyPreview.habitsPlanned, expensesEgp: weeklyPreview.expensesEgp, budgetOverages: weeklyPreview.budgetOverages, xpEarned: weeklyPreview.xpEarned, energyRecharge: weeklyPreview.energyRecharge ?? 0, energyBalanced: weeklyPreview.energyBalanced ?? 0, energyDrain: weeklyPreview.energyDrain ?? 0 }).catch(() => undefined);
    }, 1_000);
    return () => clearTimeout(timer);
  }, [isAuthenticated, manualProfile, manualReady, weeklyPersona, weeklyPreview, weeklySnapshotMutation]);

  useEffect(() => {
    if (!isAdmin || weeklyScheduleMutation.isPending) return;
    void weeklyScheduleMutation.mutateAsync().catch(() => undefined);
  }, [isAdmin]);

  useEffect(() => {
    const month = new Date();
    const nearLimit = categoryBudgetStatuses.filter((status) => status.nearLimit);
    const exceeded = categoryBudgetStatuses.filter((status) => status.exceeded);
    const keyFor = (category: string, level: "80" | "100") => `${buildCategoryBudgetAlertKey(month, category)}:${level}`;
    const freshNear = nearLimit.filter((status) => !budgetAlertKeys[keyFor(status.category, "80") as keyof typeof budgetAlertKeys]);
    const freshOver = exceeded.filter((status) => !budgetAlertKeys[keyFor(status.category, "100") as keyof typeof budgetAlertKeys]);
    if (!freshNear.length && !freshOver.length) return;
    const nextKeys = {
      ...budgetAlertKeys,
      ...Object.fromEntries(freshNear.map((status) => [keyFor(status.category, "80"), true as const])),
      ...Object.fromEntries(freshOver.map((status) => [keyFor(status.category, "100"), true as const])),
    };
    setBudgetAlertKeys(nextKeys);
    void AsyncStorage.setItem(CATEGORY_BUDGET_ALERTS_STORAGE_KEY, JSON.stringify(nextKeys));
    freshNear.forEach((status) => {
      void sendInstantHighPriorityNotification({
        title: isArabic ? "🔔 اقتربت من ميزانية التصنيف" : "🔔 Close to your category budget",
        body: isArabic
          ? `صرفت ${Math.round(status.ratio * 100)}% من ميزانية ${status.category}. فاضل ${Math.max(0, status.remaining).toLocaleString("ar-EG-u-nu-latn")} ج.م بس.`
          : `You have used ${Math.round(status.ratio * 100)}% of your ${status.category} budget. Only ${Math.max(0, status.remaining).toLocaleString("en-US")} EGP left.`,
        target: { kind: "finance", id: "category-budget" },
      }).catch(() => undefined);
    });
    freshOver.forEach((status) => {
      void sendInstantHighPriorityNotification({
        title: isArabic ? "⚠️ تجاوزت ميزانية التصنيف" : "⚠️ Category budget exceeded",
        body: isArabic ? `تجاوزت مصروفات ${status.category} الحد الشهري بمقدار ${Math.abs(status.remaining).toLocaleString("ar-EG-u-nu-latn")} ج.م.` : `${status.category} is over its monthly budget by ${Math.abs(status.remaining).toLocaleString("en-US")} EGP.`,
        target: { kind: "finance", id: "category-budget" },
      }).catch(() => undefined);
    });
  }, [budgetAlertKeys, categoryBudgetStatuses, isArabic]);

  useEffect(() => {
    if (!manualReady || (!manualProfile && !isAuthenticated)) return;
    void (async () => {
      // The device carries the user's muted sections, so the server can skip those pushes.
      const mutedSections = await loadMutedSections(notificationScope);
      const result = await registerOmniRemotePushDevice((registration) => registerRemoteDeviceMutation.mutateAsync({ ...registration, mutedSections }));
      if (result.registered) setRemotePushToken(result.expoPushToken);
    })().catch((error) => {
      console.warn("[RemotePush] Device registration deferred", error);
    });
  }, [isAuthenticated, manualProfile, manualReady, notificationScope, registerRemoteDeviceMutation]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 2800);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!zenRunning || zenSeconds === 0) return;
    const timer = setInterval(() => setZenSeconds((seconds) => seconds - 1), 1000);
    return () => clearInterval(timer);
  }, [zenRunning, zenSeconds]);

  useEffect(() => {
    if (zenSeconds === 0) {
      setZenRunning(false);
      setToast(isArabic ? "أحسنت، اكتملت جلسة التركيز." : "Focus session complete.");
    }
  }, [isArabic, zenSeconds]);

  const [calendarAccess, setCalendarAccess] = useState<CalendarAccess | "idle">("idle");
  const [calendarEvents, setCalendarEvents] = useState<DeviceCalendarEvent[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(false);

  const connectCalendar = async () => {
    setCalendarLoading(true);
    try {
      const access = await requestCalendarAccess();
      setCalendarAccess(access);
      if (access === "granted") setCalendarEvents(await loadTodayEvents());
      else setToast(t("لم يتم منح إذن التقويم. يمكنك تفعيله من إعدادات الهاتف.", "Calendar access was not granted. You can enable it in phone settings."));
    } catch {
      setCalendarAccess("denied");
      setToast(t("تعذر قراءة التقويم على هذا الجهاز.", "Could not read the calendar on this device."));
    } finally {
      setCalendarLoading(false);
    }
  };

  const sendTaskToCalendar = async (id: string) => {
    const task = tasks.find((item) => item.id === id);
    if (!task?.scheduledAt) {
      setToast(t("حدد موعدًا للمهمة أولًا عشان تتحط في التقويم.", "Give the task a time first so it can go on the calendar."));
      return;
    }
    const eventId = await addTaskToDeviceCalendar({ title: task.title, notes: task.detail, startsAt: new Date(task.scheduledAt), minutes: 30 }).catch(() => null);
    setToast(eventId ? t("اتضافت المهمة في تقويم التليفون.", "Task added to your phone calendar.") : t("مقدرتش أضيف للتقويم. تأكد من إذن التقويم.", "Could not add it to the calendar. Check calendar permission."));
  };

  const [bulkDrafts, setBulkDrafts] = useState<BulkCaptureDraft[] | null>(null);

  useEffect(() => {
    void consumeAppShortcutRoute().then((route) => {
      if (route === "add-task") setPlannerMode("task");
      // Tapping the home-screen prayer widget lands on the prayer tab instead of the dashboard.
      if (route === "prayer") setScreen("prayer");
    }).catch(() => undefined);
  }, []);

  const createQuickTasks = (drafts: BulkCaptureDraft[], source: string) => {
    const created = drafts.map((draft, index): Task => ({
      id: `quick-${Date.now()}-${index}`,
      title: draft.title.trim(),
      detail: source,
      energy: "medium",
      priority: draft.priority,
      done: false,
      reschedules: 0,
      scheduledAt: draft.dueAt ?? undefined,
      reminderOffsets: draft.dueAt ? ["at_time"] : [],
      estimatedPomodoros: 1,
      completedPomodoros: 0,
      createdAt: new Date().toISOString(),
    }));
    setTasks((current) => [...created, ...current]);
    created.forEach((task) => {
      if (!task.scheduledAt) return;
      void scheduleTaskReminderOffsets({ taskId: task.id, title: task.title, detail: task.detail, dueAt: new Date(task.scheduledAt), offsets: ["at_time"] }).then((scheduled) => {
        setTasks((current) => current.map((item) => item.id === task.id ? { ...item, reminderNotificationIds: scheduled.map((entry) => entry.identifier).filter((identifier): identifier is string => Boolean(identifier)) } : item));
      }).catch(() => undefined);
    });
    setToast(created.length > 1 ? t(`أضفت ${created.length} مهام.`, `Added ${created.length} tasks.`) : t("أُضيفت المهمة إلى أولويات اليوم.", "Task added to today’s priorities."));
  };

  /**
   * الإضافة السريعة بتفهم الكلام: «١٠٠ بنزين» مصروف، «مشيت ٥ كم» قراية صحية، «دوا الضغط ٩» دوا.
   * المصروف بيفتح شاشة المصروف بنفسه (عشان حد المعاملات اليومية والمرشد المالي يفضلوا شغالين)،
   * والقراية الصحية بتتسجل على طول لأنها محلية وبسيطة، والدوا بيروح لتاب الصحة.
   */
  const addQuickTask = (title: string) => {
    const text = title.trim();
    if (!text) return;
    const intent = parseQuickAdd(text);
    if (intent.kind === "expense") {
      setExpenseDirection("expense");
      setExpenseAmount(String(intent.amountEgp));
      setExpenseCategory(intent.category);
      setDraft(intent.label);
      setComposer("expense");
      setToast(t(`فهمت: مصروف ${intent.amountEgp} ج.م — ${intent.category}. راجعه واحفظه.`, `Understood: ${intent.amountEgp} EGP — ${intent.category}. Review and save.`));
      return;
    }
    if (intent.kind === "income") {
      setExpenseAmount(String(intent.amountEgp));
      setExpenseCategory(t("دخل", "Income"));
      setExpenseDirection("income");
      setDraft(intent.label);
      setComposer("expense");
      setToast(t(`فهمت: دخل ${intent.amountEgp} ج.م. راجعه واحفظه.`, `Understood: income ${intent.amountEgp} EGP. Review and save.`));
      return;
    }
    if (intent.kind === "metric") {
      void saveManualMetric(intent.metric, intent.value).then(() => {
        setToast(t(`${intent.label} اتسجلت: ${intent.value}.`, `${intent.label} saved: ${intent.value}.`));
      });
      return;
    }
    if (intent.kind === "medication") {
      setToast(t(`فهمت دوا: ${intent.name}. ضيفه من تاب الصحة عشان يتجدول.`, `Understood: ${intent.name}. Add it from the Health tab so it is scheduled.`));
      setScreen("health");
      return;
    }
    const drafts = parseBulkCapture(text);
    if (drafts.length === 0) return;
    if (drafts.length > 1) {
      setBulkDrafts(drafts);
      return;
    }
    createQuickTasks(drafts, t("مهمة اليوم الجديدة", "Your new task for today"));
  };

  const awardXp = (action: GamificationAction) => {
    setGamification((current) => {
      const next = awardGamification(current, action);
      if (next.leveledUp) setToast(t(`🎉 وصلت إلى المستوى ${next.level}!`, `🎉 You reached level ${next.level}!`));
      else if (next.newBadges.length) setToast(t(`🏅 حصلت على وسام ${next.newBadges[0]}`, `🏅 Badge unlocked: ${next.newBadges[0]}`));
      return next;
    });
  };

  const applyFlexibleRecovery = () => {
    const source = tasks.find((task) => task.id === recoveryTaskId);
    const habit = habits.find((item) => item.id === recoveryHabitId);
    if (!source && !habit) { setRecoveryTaskId(null); setRecoveryHabitId(null); return; }
    const scheduledAt = tomorrowAt(9, 0).toISOString();
    const microGoal: Task = {
      id: `micro-${Date.now()}`,
      title: createMicroGoalTitle(source?.title ?? habit!.title, isArabic),
      detail: source ? t("نسخة أخف لليوم التالي. يكفي أن تبدأ، لا أن تكون مثاليًا.", "A lighter version for tomorrow. Starting matters more than perfect execution.") : t("نسخة لطيفة من عادتك للغد: خطوة صغيرة تحمي الإيقاع.", "A gentle version of your habit for tomorrow: one small step protects the rhythm."),
      energy: source?.energy ?? "low",
      priority: source?.priority ?? "medium",
      location: source?.location,
      ifThenPlan: source?.ifThenPlan ?? habit?.ifThenPlan,
      done: false,
      reschedules: (source?.reschedules ?? 0) + 1,
      scheduledAt,
      reminderOffsets: ["at_time"],
      reminderNotificationIds: [],
      isMicroGoal: true,
    };
    setTasks((current) => [microGoal, ...current]);
    markRecoveryHandled(recoveryTaskId ?? recoveryHabitId);
    setRecoveryTaskId(null);
    setRecoveryHabitId(null);
    setToast(t("تمت إعادة الضبط بمرونة: أضفنا نسخة 50% للغد دون إلغاء تقدمك.", "Flexible reset applied: a 50% version was added for tomorrow without erasing progress."));
    void scheduleTaskReminderOffsets({ taskId: microGoal.id, title: microGoal.title, detail: microGoal.detail, dueAt: new Date(scheduledAt), offsets: ["at_time"] }).then((scheduled) => {
      setTasks((current) => current.map((task) => task.id === microGoal.id ? { ...task, reminderNotificationIds: scheduled.map((item) => item.identifier).filter((identifier): identifier is string => Boolean(identifier)) } : task));
    }).catch(() => undefined);
  };

  const recordEnergyImpact = (impact: EnergyImpact) => {
    if (!energyFeedbackTaskId) return;
    setTasks((current) => current.map((task) => task.id === energyFeedbackTaskId ? { ...task, energyImpact: impact } : task));
    setEnergyFeedbackTaskId(null);
  };

  const deferTunnelTask = (id: string) => {
    const task = tasks.find((item) => item.id === id);
    if (!task) return;
    const original = task.scheduledAt ? new Date(task.scheduledAt) : new Date();
    const next = tomorrowAt(original.getHours(), original.getMinutes());
    rescheduleTaskReminders(task, next);
    setTasks((current) => current.map((item) => item.id === id ? { ...item, scheduledAt: next.toISOString(), reschedules: item.reschedules + 1 } : item));
    setToast(t("تم تأجيل المهمة للغد دون إلغاءها. المهمة التالية جاهزة الآن.", "The task moved to tomorrow without being discarded. The next task is ready now."));
  };

  const completePomodoroSession = (id: string, sessionIndex: number) => {
    const task = tasks.find((item) => item.id === id);
    setTasks((current) => current.map((task) => task.id === id ? { ...task, completedPomodoros: Math.max(task.completedPomodoros ?? 0, sessionIndex) } : task));
    awardXp("pomodoro");
    setFocusToday((current) => {
      const dayKey = new Date().toISOString().slice(0, 10);
      const base = current.day === dayKey ? current : { day: dayKey, minutes: 0, sessions: 0 };
      const next = { day: dayKey, minutes: base.minutes + pomodoroDurations.focusMinutes, sessions: base.sessions + 1 };
      AsyncStorage.setItem("omni-life:focus-today:v1", JSON.stringify(next)).catch(() => undefined);
      return next;
    });
    setToast(t(`🍅 اكتملت جلسة التركيز ${sessionIndex}. ربحت 20 XP.`, `🍅 Focus session ${sessionIndex} complete. You earned 20 XP.`));
    void recordFocusSessionMutation.mutateAsync({ taskId: id, sessionIndex, durationMinutes: pomodoroDurations.focusMinutes, project: task?.project, tags: task?.tags }).catch(() => undefined);
  };

  const extendPomodoroTask = (id: string) => {
    setTasks((current) => current.map((task) => task.id === id ? { ...task, estimatedPomodoros: (task.estimatedPomodoros ?? 1) + 1 } : task));
  };

  const saveBrainDump = (entries: string[]) => {
    const created = entries.map((title, index): Task => {
      const scheduledAt = tomorrowAt(9, index * 15).toISOString();
      return { id: `brain-dump-${Date.now()}-${index}`, title, detail: t("من جلسة تفريغ الذهن المسائية", "From the evening brain-dump ritual"), energy: "low", priority: "medium", done: false, reschedules: 0, scheduledAt, reminderOffsets: ["at_time"], isMicroGoal: true };
    });
    setTasks((current) => [...created, ...current]);
    created.forEach((task) => {
      void scheduleTaskReminderOffsets({ taskId: task.id, title: task.title, detail: task.detail, dueAt: new Date(task.scheduledAt!), offsets: ["at_time"] }).then((scheduled) => {
        setTasks((current) => current.map((item) => item.id === task.id ? { ...item, reminderNotificationIds: scheduled.map((entry) => entry.identifier).filter((identifier): identifier is string => Boolean(identifier)) } : item));
      }).catch(() => undefined);
    });
  };

  const triggerSync = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    setCloudRetry((value) => value + 1);
    try {
      const results = await Promise.all([gamificationQuery.refetch(), focusTimeSummaryQuery.refetch()]);
      setToast(results.some((result) => result.isError) ? t("تعذّر تحديث المؤشرات. جرّب تاني.", "Could not refresh dashboard stats. Try again.") : t("اتحدّثت مؤشرات اليوم.", "Today’s stats were refreshed."));
    } catch { setToast(t("تعذّر تحديث المؤشرات. جرّب تاني.", "Could not refresh dashboard stats. Try again.")); }
    finally { setIsSyncing(false); }
  };

  const breakFriction = (id: string) => {
    if (isGeneratingFrictionTaskId === id) return;
    const source = tasks.find((task) => task.id === id);
    if (!source) return;
    setIsGeneratingFrictionTaskId(id);
    setTasks((current) => current.map((task) => task.id === id ? {
      ...task,
      steps: buildFrictionSteps({ id: task.id, title: task.title, detail: task.detail }, isArabic),
    } : task));
    setToast(t("جاري تخصيص خطوات فكّ التسويف لهذه المهمة…", "Personalizing anti-procrastination steps…"));
    void aiFrictionMutation.mutateAsync({ title: source.title, detail: source.detail, isArabic }).then(({ steps }) => {
      setTasks((current) => current.map((task) => task.id === id ? { ...task, steps: steps.map((title, index) => ({ id: `${task.id}-ai-${index + 1}`, title, done: false })) } : task));
      setToast(t("تمت صياغة خطوات ذكية مرتبطة بمهمتك.", "AI tailored the steps to your task."));
    }).catch(() => setToast(t("استُخدمت الخطوات المحلية المرتبطة بالمهمة الآن.", "Task-specific local steps are ready."))).finally(() => setIsGeneratingFrictionTaskId((current) => current === id ? null : current));
  };

  const applyTaskFallback = (id: string) => {
    const task = tasks.find((item) => item.id === id);
    if (!task?.ifThenPlan) return;
    setTasks((current) => current.map((item) => item.id === id ? { ...item, detail: item.ifThenPlan!.thenAction, isMicroGoal: true } : item));
    setToast(t("تم تفعيل خطتك البديلة. خطوة صغيرة تكفي الآن.", "Your fallback plan is active. A small step is enough right now."));
  };

  const addSubtaskTo = (parentId: string) => {
    setSubtaskParentId(parentId);
    setPlannerMode("task");
  };

  const toggleSubtaskCollapse = (parentId: string) => {
    setTasks((current) => current.map((task) => (task.id === parentId ? { ...task, collapsed: !task.collapsed } : task)));
  };

  const moveSubtask = (parentId: string, id: string, direction: -1 | 1) => {
    setTasks((current) => {
      const kids = current.filter((task) => task.parentId === parentId);
      const index = kids.findIndex((task) => task.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= kids.length) return current;
      const next = [...current];
      const from = next.findIndex((task) => task.id === id);
      const to = next.findIndex((task) => task.id === kids[target].id);
      if (from < 0 || to < 0) return current;
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });
  };

  const toggleTask = (id: string) => {
    if (hapticsEnabled && Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const completingTask = tasks.find((task) => task.id === id && !task.done);
    setTasks((current) => {
      const reopening = current.some((task) => task.id === id && task.done);
      let next = current.map((task) => (task.id === id ? { ...task, done: !task.done } : task));
      if (reopening) {
        // رجّعنا مهمة متكررة: نشيل النسخة اللي اتولّدت، لو لسه متلمستش.
        next = next.filter((task) => !(task.generatedFrom === id && !task.done && (task.completedPomodoros ?? 0) === 0 && (task.timeSpentSeconds ?? 0) === 0));
      }
      const toggled = current.find((task) => task.id === id);
      if (!toggled?.parentId) return next;
      // الأب بيتعلّم لما كل صغاره تخلص، ويرجع مفتوح لو واحد اتشال.
      const siblings = next.filter((task) => task.parentId === toggled.parentId);
      const allDone = siblings.length > 0 && siblings.every((task) => task.done);
      return next.map((task) => (task.id === toggled.parentId ? { ...task, done: allDone } : task));
    });
    if (completingTask) {
      awardXp(isHighPriority(completingTask.priority) ? "high_priority_task" : "task");
      if (isHighPriority(completingTask.priority)) setEnergyFeedbackTaskId(id);
      if (completingTask.repeat && completingTask.scheduledAt) {
        const nextAt = nextTaskOccurrence(new Date(completingTask.scheduledAt), completingTask.repeat);
        const nextTask: Task = { ...completingTask, id: `task-${Date.now()}-next`, generatedFrom: completingTask.id, done: false, reschedules: 0, scheduledAt: nextAt.toISOString(), reminderNotificationIds: [], completedPomodoros: 0, steps: completingTask.steps?.map((step) => ({ ...step, done: false })), createdAt: new Date().toISOString() };
        setTasks((current) => [nextTask, ...current]);
        void scheduleTaskReminderOffsets({ taskId: nextTask.id, title: nextTask.title, detail: nextTask.detail, dueAt: nextAt, offsets: nextTask.reminderOffsets?.length ? nextTask.reminderOffsets : ["at_time"] }).then((scheduled) => {
          setTasks((current) => current.map((item) => item.id === nextTask.id ? { ...item, reminderNotificationIds: scheduled.map((entry) => entry.identifier).filter((identifier): identifier is string => Boolean(identifier)) } : item));
        }).catch(() => undefined);
        setToast(t(`أُنجزت المهمة، وتم تجدولتها في ${nextAt.toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "long" })}.`, `Task done and rescheduled for ${nextAt.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}.`));
        return;
      }
    }
    setToast(t("تم تحديث حالة المهمة.", "Task status updated."));
  };

  const correctCapturedCategory = (id: string, category: BankSmsCategory) => {
    const entry = subs.find((item) => item.id === id);
    setSubs((current) => current.map((item) => item.id === id ? { ...item, category } : item));
    if (entry?.title) void learnCategoryCorrection(entry.title, category).catch(() => undefined);
    setToast(t("اتصحح التصنيف، والتطبيق هيفتكرها المرة الجاية.", "Category corrected — we'll remember it next time."));
  };

  const suggestTaskTimeFor = async (taskId: string) => {
    const busy = tasks.filter((task) => !task.done && task.scheduledAt).map((task) => ({ at: task.scheduledAt as string }));
    // الصلاة مش «مهمة»: الاقتراح بيتخطى وقت الصلاة وربع ساعة بعدها كمان.
    const prayerSlots = await todayPrayerBusySlots(religionScope || "local", new Date()).catch(() => []);
    const at = suggestTaskTime(new Date(), [...busy, ...prayerSlots]);
    setTasks((current) => current.map((task) => task.id === taskId ? { ...task, scheduledAt: at.toISOString() } : task));
    setToast(t(`اقترحت ${at.toLocaleTimeString("ar-EG-u-nu-latn", { hour: "2-digit", minute: "2-digit" })} — تقدر تغيّرها.`, `Suggested ${at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} — you can change it.`));
  };

  const toggleStep = (taskId: string, stepId: string) => {
    setTasks((current) => current.map((task) => task.id !== taskId ? task : {
      ...task,
      steps: task.steps?.map((step) => step.id === stepId ? { ...step, done: !step.done } : step),
    }));
  };

  const completeHabit = (id: string) => {
    const habit = habits.find((item) => item.id === id);
    if (!habit) return;
    const target = habitDailyTarget(habit.reminderTimes, hasPlanningPremium);
    const key = habitDayKey(id, new Date());
    const currentCount = habitCountsRef.current[key] ?? 0;
    if (currentCount >= target) {
      setToast(t("خلصت هدف العادة النهاردة — نكمل بكرة 🌱", "Today’s habit goal is done — we pick it up tomorrow 🌱"));
      return;
    }
    if (hapticsEnabled && Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const nextCount = currentCount + 1;
    const nextCounts = { ...habitCountsRef.current, [key]: nextCount };
    habitCountsRef.current = nextCounts;
    setHabitCompletionCounts(nextCounts);
    if (nextCount >= target) {
      setHabits((current) => current.map((item) => item.id === id ? { ...item, streak: item.streak + 1, emergency: false, lastCompletedAt: new Date().toISOString() } : item));
      awardXp("habit");
      setToast(t("رائع، اكتمل هدف العادة اليوم.", "Great work — today’s habit goal is complete."));
    } else setToast(t(`أحسنت، بقي ${target - nextCount} لإكمال هدف اليوم.`, `${target - nextCount} remaining to complete today’s goal.`));
  };

  // الضغطات اللي اتعملت جوه ودجت العادات بتتطبق هنا أول ما التطبيق يرجع لقدام.
  useEffect(() => {
    let active = true;
    const applyWidgetToggles = () => {
      void readHabitWidgetToggles().then((ids) => {
        if (!active) return;
        for (const id of ids) completeHabit(id);
      });
    };
    const applyTaskWidgetToggles = () => {
      void readTasksWidgetToggles().then((ids) => {
        if (!active) return;
        for (const id of ids) toggleTask(id);
      });
    };
    applyWidgetToggles();
    applyTaskWidgetToggles();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      applyWidgetToggles();
      applyTaskWidgetToggles();
    });
    return () => { active = false; subscription.remove(); };
  }, []);

  /** أي إشعار مجدول لعنصر بيتمسح لما العنصر يتشال أو يتأجل. */
  const cancelReminders = (identifiers?: string[]) => {
    for (const identifier of identifiers ?? []) void cancelScheduledOmniNotification(identifier);
  };

  const rescheduleTaskReminders = (task: Task | undefined, dueAt: Date) => {
    if (!task) return;
    cancelReminders(task.reminderNotificationIds);
    setTasks((current) => current.map((item) => item.id === task.id ? { ...item, reminderNotificationIds: [] } : item));
    if (!task.reminderOffsets || task.reminderOffsets.length === 0) return;
    void scheduleTaskReminderOffsets({ taskId: task.id, title: task.title, detail: task.detail, dueAt, offsets: task.reminderOffsets }).then((scheduled) => {
      setTasks((current) => current.map((item) => item.id === task.id ? { ...item, reminderNotificationIds: scheduled.map((entry) => entry.identifier).filter((identifier): identifier is string => Boolean(identifier)) } : item));
    }).catch(() => setToast(t("اتغيّر الموعد، لكن تعذر جدولة بعض التذكيرات. تحقق من إذن الإشعارات.", "The time changed, but some reminders could not be scheduled. Check notification permission.")));
  };

  const deleteTask = (id: string) => {
    const target = tasks.find((item) => item.id === id);
    cancelReminders(target?.reminderNotificationIds);
    if (target) pushToTrash({ id: target.id, kind: "task", title: target.title, deletedAt: new Date().toISOString(), payload: target as unknown as Record<string, unknown> });
    setTasks((current) => current.filter((task) => task.id !== id));
  };

  // تعديل معاملة مالية أو علاقة: نفس الحقول بتتفتح في شيت صغير وبتتحفظ مكانها.
  const [editingTransactionId, setEditingTransactionId] = useState<string | null>(null);
  const [transactionDraft, setTransactionDraft] = useState({ amount: "", title: "", category: "", date: "", direction: "expense" as "expense" | "income" });
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [contactDraft, setContactDraft] = useState({ name: "", phone: "", relation: "", note: "" });

  const openTransactionEditor = (id: string) => {
    const entry = subs.find((item) => item.id === id);
    if (!entry) return;
    setTransactionDraft({
      amount: String(entry.amount ?? ""),
      title: entry.title ?? "",
      category: entry.category ?? "",
      date: (entry.recordedAt ?? new Date().toISOString()).slice(0, 10),
      direction: entry.transactionDirection === "income" ? "income" : "expense",
    });
    setEditingTransactionId(id);
  };

  const saveTransactionDraft = () => {
    if (!editingTransactionId) return;
    const amount = Number(transactionDraft.amount.replace(/[^\d.]/g, ""));
    if (!Number.isFinite(amount) || amount <= 0) { setToast(t("اكتب مبلغ صحيح أكبر من صفر.", "Enter a valid amount above zero.")); return; }
    const targetId = editingTransactionId;
    const recorded = transactionDraft.date ? new Date(`${transactionDraft.date}T12:00:00`).toISOString() : undefined;
    setSubs((current) => current.map((item) => item.id === targetId ? { ...item, amount, title: transactionDraft.title.trim() || item.title, category: transactionDraft.category.trim() || item.category, recordedAt: recorded ?? item.recordedAt, transactionDirection: transactionDraft.direction } : item));
    setEditingTransactionId(null);
    setToast(t("تم تعديل المعاملة.", "Transaction updated."));
  };

  const openContactEditor = (id: string) => {
    const contact = contacts.find((item) => item.id === id);
    if (!contact) return;
    setContactDraft({ name: contact.name, phone: contact.phone, relation: contact.relation, note: contact.note });
    setEditingContactId(id);
  };

  const saveContactDraft = () => {
    if (!editingContactId) return;
    const name = contactDraft.name.trim();
    if (name.length < 2) { setToast(t("اكتب اسمًا واضحًا للشخص.", "Enter a clear name.")); return; }
    const targetId = editingContactId;
    setContacts((current) => current.map((item) => item.id === targetId ? { ...item, name, phone: contactDraft.phone.trim(), relation: contactDraft.relation.trim(), note: contactDraft.note.trim() } : item));
    setEditingContactId(null);
    setToast(t("تم تعديل بيانات الشخص.", "Contact updated."));
  };

  const createPlannedTask = (input: TaskDraftInput) => {
    if (editingTaskId) {
      const existing = tasks.find((item) => item.id === editingTaskId);
      if (existing) {
        const targetId = existing.id;
        (existing.reminderNotificationIds ?? []).forEach((identifier) => { void cancelScheduledOmniNotification(identifier).catch(() => undefined); });
        setTasks((current) => current.map((item) => item.id === targetId ? { ...item, title: input.title, detail: input.detail, priority: normalizeTaskPriority(input.priority), repeat: input.repeat, scheduledAt: input.dueAt, reminderOffsets: input.reminderOffsets, location: input.location, ifThenPlan: input.ifThenPlan, estimatedPomodoros: input.estimatedPomodoros, project: input.project, tags: input.tags } : item));
        void scheduleTaskReminderOffsets({ taskId: targetId, title: input.title, detail: input.detail, dueAt: new Date(input.dueAt), offsets: input.reminderOffsets }).then((scheduled) => {
          setTasks((current) => current.map((item) => item.id === targetId ? { ...item, reminderNotificationIds: scheduled.map((entry) => entry.identifier).filter((identifier): identifier is string => Boolean(identifier)) } : item));
        }).catch(() => undefined);
        setToast(t("تم تعديل المهمة وتحديث تذكيراتها.", "Task updated and its reminders rescheduled."));
      }
      setEditingTaskId(null);
      setSubtaskParentId(null);
      return;
    }
    const id = `task-${Date.now()}`;
    const task: Task = { id, title: input.title, detail: input.detail, energy: "medium", priority: normalizeTaskPriority(input.priority), repeat: input.repeat, done: false, reschedules: 0, scheduledAt: input.dueAt, reminderOffsets: input.reminderOffsets, location: input.location, ifThenPlan: input.ifThenPlan, estimatedPomodoros: input.estimatedPomodoros, completedPomodoros: 0, project: input.project, tags: input.tags, createdAt: new Date().toISOString(), parentId: subtaskParentId ?? null };
    const parentForSubtask = subtaskParentId;
    setTasks((current) => {
      const next = [task, ...current];
      return parentForSubtask ? next.map((item) => (item.id === parentForSubtask ? { ...item, collapsed: false } : item)) : next;
    });
    setSubtaskParentId(null);
    setToast(
      parentForSubtask
        ? t("اتضافت مهمة فرعية تحت المهمة الكبيرة.", "Subtask added under the parent task.")
        : t("تمت إضافة المهمة وجدولة تذكيراتها.", "Task and its reminders were scheduled."),
    );
    void scheduleTaskReminderOffsets({ taskId: id, title: task.title, detail: task.detail, dueAt: new Date(input.dueAt), offsets: input.reminderOffsets }).then((scheduled) => {
      setTasks((current) => current.map((item) => item.id === id ? { ...item, reminderNotificationIds: scheduled.map((entry) => entry.identifier).filter((identifier): identifier is string => Boolean(identifier)) } : item));
    }).catch(() => setToast(t("أُضيفت المهمة، لكن تعذر جدولة بعض التذكيرات. تحقق من إذن الإشعارات.", "Task added, but some reminders could not be scheduled. Check notification permission.")));
    if (task.location) Alert.alert(
      t("تفعيل تذكير الوصول؟", "Enable arrival reminder?"),
      t("سيطلب OMNI LIFE إذن الموقع بالخلفية لتذكيرك بهذه المهمة عند وصولك للمكان المحدد. يمكنك متابعة المهمة بدون تفعيل هذا الإذن.", "OMNI LIFE will request background location access to remind you when you arrive at this place. You can continue without enabling it."),
      [
        { text: t("لاحقًا", "Not now"), style: "cancel" },
        { text: t("تفعيل التذكير", "Enable reminder"), onPress: () => { void registerTaskGeofences([...tasks, task]).then((result) => { if (!result.enabled) setToast(t("تم حفظ موقع المهمة، لكن يلزم السماح بالموقع بالخلفية لتفعيل تنبيه الوصول.", "Task location saved, but allow background location to enable arrival alerts.")); }); } },
      ],
    );
  };

  const captureTaskLocation = async () => {
    const location = await captureCurrentTaskLocation(t("موقعي الحالي", "Current location"));
    return location;
  };

  const createPlannedHabit = (input: HabitDraftInput) => {
    if (editingHabitId) {
      const existing = habits.find((item) => item.id === editingHabitId);
      if (existing) {
        const targetId = existing.id;
        const nextTimes = hasPlanningPremium ? input.reminderTimes : input.reminderTimes.slice(0, 1);
        (existing.reminderNotificationIds ?? []).forEach((identifier) => { void cancelScheduledOmniNotification(identifier).catch(() => undefined); });
        setHabits((current) => current.map((item) => item.id === targetId ? { ...item, title: input.title, detail: input.detail, frequency: input.frequency, reminderTimes: nextTimes, ifThenPlan: input.ifThenPlan } : item));
        void scheduleHabitReminderTimes({ habitId: targetId, title: input.title, detail: input.detail, frequency: input.frequency, times: nextTimes.map((time) => new Date(time)) }).then((identifiers) => {
          setHabits((current) => current.map((item) => item.id === targetId ? { ...item, reminderNotificationIds: identifiers.filter((identifier): identifier is string => Boolean(identifier)) } : item));
        }).catch(() => undefined);
        setToast(t("تم تعديل العادة وتحديث تذكيراتها.", "Habit updated and its reminders rescheduled."));
      }
      setEditingHabitId(null);
      return;
    }
    const id = `habit-${Date.now()}`;
    const habit: Habit = { id, title: input.title, detail: input.detail, category: t("عادة مخصصة", "Custom habit"), frequency: input.frequency, reminderTimes: hasPlanningPremium ? input.reminderTimes : input.reminderTimes.slice(0, 1), streak: 0, emergency: false, ifThenPlan: input.ifThenPlan, createdAt: new Date().toISOString() };
    setHabits((current) => [habit, ...current]);
    setToast(t("تمت إضافة العادة وضبط تكرارها.", "Habit added with its recurrence."));
    void scheduleHabitReminderTimes({ habitId: id, title: habit.title, detail: habit.detail, frequency: habit.frequency, times: habit.reminderTimes.map((time) => new Date(time)) }).then((identifiers) => {
      setHabits((current) => current.map((item) => item.id === id ? { ...item, reminderNotificationIds: identifiers.filter((identifier): identifier is string => Boolean(identifier)) } : item));
    }).catch(() => setToast(t("أُضيفت العادة، لكن تعذر جدولة بعض التذكيرات. تحقق من إذن الإشعارات.", "Habit added, but some reminders could not be scheduled. Check notification permission.")));
  };

  // هدف جديد أو تعديل هدف: نفس المخزن بتاع المشاريع، وبيفضل مربوط بالخطوات والعادات.
  const mergeGoalSteps = (existing: Project["steps"], titles: string[], now: number) => {
    const byTitle = new Map(existing.map((step) => [step.title.trim(), step]));
    return titles.map((title, index) => byTitle.get(title.trim()) ?? { id: `step-${now}-${index}`, title: title.trim(), done: false });
  };
  const saveGoalDraft = (draft: GoalDraft) => {
    const now = Date.now();
    if (goalEditingId) {
      updateProjects(projects.map((project) => project.id === goalEditingId ? { ...project, name: draft.name, outcome: draft.outcome || undefined, year: draft.year, habitIds: draft.habitIds, steps: mergeGoalSteps(project.steps, draft.steps, now), updatedAt: now } : project));
      setToast(t("الهدف اتحدّث.", "Goal updated."));
    } else {
      const created = makeGoal({ name: draft.name, outcome: draft.outcome, year: draft.year, habitIds: draft.habitIds, steps: draft.steps });
      if (created) {
        updateProjects([created, ...projects]);
        setGoalId(created.id);
        setToast(t("الهدف اتضاف.", "Goal added."));
      }
    }
    setGoalSheetOpen(false);
    setGoalEditingId(null);
    setGoalCoachMode(null);
  };
  const deleteGoal = (id: string) => {
    const goal = projects.find((project) => project.id === id);
    if (!goal) return;
    Alert.alert(t("حذف الهدف؟", "Delete goal?"), t(`سيتم حذف «${goal.name}» وكل خطواته.`, `“${goal.name}” and its steps will be removed.`), [
      { text: t("إلغاء", "Cancel"), style: "cancel" },
      { text: t("حذف", "Delete"), style: "destructive", onPress: () => {
        updateProjects(projects.filter((project) => project.id !== id));
        setScreen("projects");
        setGoalId(null);
        setToast(t("الهدف اتحذف.", "Goal deleted."));
      } },
    ]);
  };
  /** عادات مقترحة من المساعد بتتحوّل لعادات حقيقية بنفس مسار العادة العادية. */
  const createHabitsFromCoach = (list: { title: string; detail: string; daysPerWeek: number }[]) => {
    const now = Date.now();
    const created: string[] = [];
    const fresh: Habit[] = [];
    list.forEach((item, index) => {
      const title = item.title.trim();
      if (!title || habits.some((habit) => habit.title.trim() === title)) return;
      const id = `habit-${now}-${index}`;
      created.push(id);
      const at = new Date();
      at.setHours(9, 0, 0, 0);
      fresh.push({ id, title, detail: item.detail || t("عادة بتخدم هدف", "Habit serving a goal"), category: t("عادة مخصصة", "Custom habit"), frequency: item.daysPerWeek >= 7 ? "daily" : "weekly", reminderTimes: [at.toISOString()], streak: 0, emergency: false, ifThenPlan: null, createdAt: new Date().toISOString() } as unknown as Habit);
    });
    if (fresh.length) {
      setHabits((current) => [...fresh, ...current]);
      setToast(t(`اتضافت ${fresh.length} عادة من المساعد.`, `${fresh.length} habits added from the helper.`));
    }
    return created;
  };

  // عادات جاهزة: ضغطة واحدة تضيف العادة بنفس مسار العادة العادية (تذكير + مزامنة).
  const addHabitFromTemplate = (template: HabitTemplate) => {
    const already = habits.some((habit) => habit.title.trim() === template.title.trim());
    if (already) {
      setToast(t("العادة دي موجودة عندك بالفعل.", "That habit is already on your list."));
      return;
    }
    createPlannedHabit({ title: template.title, detail: template.detail, frequency: "daily", reminderTimes: [firstReminderTime(template, new Date()).toISOString()] });
    setToast(t(`اتضافت «${template.title}».`, `“${template.title}” added.`));
  };

  const confirmHabitDeletion = (id: string) => {
    const habitTarget = habits.find((item) => item.id === id);
    if (habitTarget) pushToTrash({ id: habitTarget.id, kind: "habit", title: habitTarget.title, deletedAt: new Date().toISOString(), payload: habitTarget as unknown as Record<string, unknown> });
    const habit = habits.find((item) => item.id === id);
    if (!habit) return;
    Alert.alert(t("حذف العادة؟", "Delete habit?"), t(`سيتم حذف «${habit.title}» من عاداتك.`, `“${habit.title}” will be removed from your habits.`), [
      { text: t("إلغاء", "Cancel"), style: "cancel" },
      { text: t("حذف العادة", "Delete habit"), style: "destructive", onPress: () => {
        cancelReminders(habit.reminderNotificationIds);
        setHabits((current) => current.filter((item) => item.id !== id));
        setHabitCompletionCounts((current) => {
          const next = { ...current };
          for (const key of Object.keys(next)) if (key === id || key.startsWith(`${id}:`)) delete next[key];
          habitCountsRef.current = next;
          return next;
        });
        setToast(t("تم حذف العادة.", "Habit deleted."));
      } },
    ]);
  };

  const [clearExpensesOpen, setClearExpensesOpen] = useState(false);
  // «حذف كل المصاريف»: local only. The totals, the week badge and the month report all read from
  // this same list, so one filter clears them together and the user can start again right away.
  const clearAllExpenses = () => {
    setSubs((current) => current.filter((item) => item.kind !== "daily_expense"));
    setClearExpensesOpen(false);
    setToast(t("تم حذف كل المصاريف من على الموبايل.", "All expenses were deleted from this device."));
  };

  const confirmRecurringFinanceDeletion = (id: string) => {
    const entry = subs.find((item) => item.id === id);
    if (!entry) return;
    const isDailyExpense = entry.kind === "daily_expense";
    Alert.alert(isDailyExpense ? t("حذف المصروف اليومي؟", "Delete daily expense?") : t("حذف الالتزام المالي؟", "Delete recurring entry?"), isDailyExpense ? t(`سيتم حذف «${entry.title}» من مصروفات اليوم.`, `“${entry.title}” will be removed from today’s expenses.`) : t(`سيتم حذف «${entry.title}» من التزاماتك الدورية.`, `“${entry.title}” will be removed from recurring finances.`), [
      { text: t("إلغاء", "Cancel"), style: "cancel" },
      { text: t("حذف", "Delete"), style: "destructive", onPress: () => { void cancelRecurringFinanceReminders(entry.reminderNotificationIds); if (entry.smsFingerprint) void addIgnored(entry.smsFingerprint); setSubs((current) => current.filter((item) => item.id !== id)); setToast(isDailyExpense ? t("تم حذف المصروف اليومي.", "Daily expense deleted.") : t("تم حذف الالتزام المالي.", "Recurring entry deleted.")); } },
    ]);
  };

  const openRecurringFinanceEditor = () => {
    if (!canAddRecurringFinanceEntry(subs.length, hasPlanningPremium)) {
      setToast(t(`الخطة المجانية تسمح بإضافة ${FREE_RECURRING_FINANCE_LIMIT} التزامات دورية فقط.`, `Free accounts can add up to ${FREE_RECURRING_FINANCE_LIMIT} recurring entries.`));
      setPaywallVisible(true);
      return;
    }
    setEditingRecurringEntryId(null);
    setRecurringFinanceEditorVisible(true);
  };

  const scheduleRecurringEntry = (entry: Subscription) => {
    if (!entry.reminderFrequency || !entry.reminderAt || entry.reminderEnabled === false) return;
    void scheduleRecurringFinanceReminder({ entryId: entry.id, title: entry.title, amount: entry.amount, reminderAt: new Date(entry.reminderAt), frequency: entry.reminderFrequency, isArabic, endsAt: entry.endsAt ? new Date(entry.endsAt) : null, earlyReminderMinutes: entry.earlyReminderMinutes ?? 0 }).then((identifiers) => {
      if (identifiers.length === 0) {
        setToast(t("تم حفظ الالتزام، وفعّل إذن الإشعارات لتشغيل التذكير.", "Commitment saved. Enable notifications to activate its reminder."));
        return;
      }
      setSubs((current) => current.map((item) => item.id === entry.id ? { ...item, reminderNotificationIds: identifiers } : item));
    }).catch(() => setToast(t("تم حفظ الالتزام، لكن تعذر ضبط تذكيره. تحقق من إذن الإشعارات.", "Commitment saved, but its reminder could not be scheduled. Check notification permission.")));
  };

  const createRecurringFinance = (draft: RecurringFinanceDraft) => {
    const existing = editingRecurringEntryId ? subs.find((item) => item.id === editingRecurringEntryId) : undefined;
    const id = existing?.id ?? `recurring-${Date.now()}`;
    const entry: Subscription = { id, title: draft.title, amount: draft.amount, installmentMonths: draft.kind === "installment" ? draft.months : undefined, category: draft.kind === "installment" ? t("قسط", "Installment") : draft.kind === "savings_circle" ? t("جمعية", "Savings circle") : t("اشتراك", "Subscription"), wasteful: existing?.wasteful ?? false, kind: draft.kind, recordedAt: existing?.recordedAt ?? new Date().toISOString(), reminderFrequency: draft.reminderFrequency, reminderAt: draft.reminderAt, endsAt: draft.endsAt, earlyReminderMinutes: draft.earlyReminderMinutes, reminderEnabled: existing?.reminderEnabled ?? true, reminderNotificationIds: [] };
    if (existing) {
      void cancelRecurringFinanceReminders(existing.reminderNotificationIds);
      setSubs((current) => current.map((item) => item.id === id ? entry : item));
      setToast(t("تم تعديل الالتزام وإعادة ضبط تذكيره.", "Commitment and reminder updated."));
    } else {
      setSubs((current) => [entry, ...current]);
      setToast(t("تمت إضافة الالتزام وضبط تذكيره بالجنيه المصري.", "Recurring commitment and reminder added in EGP."));
    }
    setEditingRecurringEntryId(null);
    setRecurringFinanceEditorVisible(false);
    scheduleRecurringEntry(entry);
  };

  const editRecurringFinance = (id: string) => {
    setEditingRecurringEntryId(id);
    setRecurringFinanceEditorVisible(true);
  };

  const toggleRecurringFinanceReminder = (id: string) => {
    const entry = subs.find((item) => item.id === id);
    if (!entry || entry.kind === "daily_expense") return;
    if (entry.reminderEnabled !== false) {
      void cancelRecurringFinanceReminders(entry.reminderNotificationIds);
      setSubs((current) => current.map((item) => item.id === id ? { ...item, reminderEnabled: false, reminderNotificationIds: [] } : item));
      setToast(t("تم إيقاف تذكير الالتزام مؤقتًا.", "Commitment reminder paused."));
      return;
    }
    if (entry.endsAt && new Date(entry.endsAt).getTime() < Date.now()) {
      setToast(t("انتهى تاريخ هذا الالتزام؛ عدّل تاريخ الانتهاء قبل إعادة التذكير.", "This commitment has ended. Update its end date before resuming reminders."));
      return;
    }
    const resumed = { ...entry, reminderEnabled: true, reminderNotificationIds: [] };
    setSubs((current) => current.map((item) => item.id === id ? resumed : item));
    setToast(t("تم تشغيل تذكير الالتزام مجددًا.", "Commitment reminder resumed."));
    scheduleRecurringEntry(resumed);
  };

  const importBankSmsTransactions = async () => {
    if (isSmsScanRunning) return;
    setIsSmsScanRunning(true);
    try {
      const result = await scanRecentBankSms();
      if (result.status === "unsupported" || result.status === "unavailable") {
        setSmsTrackerEnabled(false);
        setToast(t("تتبع الرسائل البنكية يعمل في نسخة Android مخصّصة فقط، وليس في الويب أو Expo Go.", "Bank SMS tracking works only in a custom Android build, not web or Expo Go."));
        return;
      }
      if (result.status === "denied") {
        setSmsTrackerEnabled(false);
        setToast(t("لم يتم منح إذن الرسائل. يمكنك تفعيله لاحقًا من إعدادات الهاتف لتسجيل المعاملات تلقائيًا.", "SMS permission was not granted. You can enable it later in phone settings for automatic transaction capture."));
        return;
      }
      if (result.status === "failed") {
        setToast(t("تعذر فحص الرسائل البنكية محليًا. تأكد من بناء Android المخصص ثم أعد المحاولة.", "Local bank-SMS scan failed. Verify the custom Android build, then try again."));
        return;
      }
      // Messages captured live by the native receiver are merged with the inbox scan.
      const liveTransactions = await consumeLiveBankSms();
      const [corrections, ignored] = await Promise.all([loadCorrections(), loadIgnored()]);
      const recorded = subs
        .filter((entry) => entry.smsFingerprint)
        .map((entry) => ({ fingerprint: entry.smsFingerprint as string, occurredAt: entry.recordedAt ?? new Date().toISOString() }));
      const kept: BankSmsTransaction[] = [];
      let ownTransfers = 0;
      let repeats = 0;
      for (const transaction of [...result.transactions, ...liveTransactions]) {
        // Money moved between the user's own accounts is not spending: recording it would double count.
        if (transaction.flow === "own-transfer") { ownTransfers += 1; continue; }
        // A deleted automatic entry is a decision, and one movement must not arrive twice (SMS + notification).
        if (ignored.includes(transaction.fingerprint) || isAlreadyRecorded(transaction, recorded) || kept.some((entry) => isSameTransaction(entry, transaction))) { repeats += 1; continue; }
        kept.push(transaction);
      }
      const newTransactions = kept;
      const skippedNote = `${ownTransfers ? t(` · تجاهلنا ${ownTransfers} تحويل بين حساباتك`, ` · skipped ${ownTransfers} own-account transfer${ownTransfers > 1 ? "s" : ""}`) : ""}${repeats ? t(` · تجاهلنا ${repeats} مكررة`, ` · skipped ${repeats} duplicate${repeats > 1 ? "s" : ""}`) : ""}`;
      if (newTransactions.length === 0) {
        setSmsScanSummary({ scanned: result.scanned, imported: 0, at: Date.now() });
        setToast(t(`لا توجد معاملات بنكية جديدة قابلة للاستيراد.${skippedNote}`, `No new bank transactions were available to import.${skippedNote}`));
        return;
      }
      setSmsScanSummary({ scanned: result.scanned, imported: newTransactions.length, at: Date.now() });
      const importedExpenses: Subscription[] = newTransactions.map((transaction) => {
        const corrected = applyCorrection({ merchant: transaction.merchant, category: getBankSmsCategoryLabel(transaction.category, isArabic) }, corrections);
        return { id: `sms-${transaction.fingerprint}`, title: corrected.merchant, amount: transaction.amount, category: corrected.category, wasteful: false, kind: "daily_expense", recordedAt: transaction.occurredAt, source: "sms", smsFingerprint: transaction.fingerprint, transactionDirection: transaction.direction, bank: transaction.bank ?? undefined, accountLast4: transaction.accountLast4 ?? undefined, accountKind: transaction.accountKind ?? undefined, balance: transaction.balance ?? undefined, flow: transaction.flow };
      });
      setSubs((current) => [...importedExpenses, ...current]);
      setToast(t(`تمت إضافة ${importedExpenses.length} معاملة تلقائيًا من الرسائل البنكية.${skippedNote}`, `${importedExpenses.length} bank transactions were added automatically.${skippedNote}`));
      const now = new Date();
      const assessment = assessOverspending([
        ...subs.filter((entry) => entry.kind === "daily_expense").map((entry) => ({ amount: entry.amount, occurredAt: entry.recordedAt ?? now.toISOString(), kind: "expense" as const })),
        ...newTransactions.filter((transaction) => transaction.direction === "expense").map((transaction) => ({ amount: transaction.amount, occurredAt: transaction.occurredAt, kind: "expense" as const })),
      ], smsDailyLimit, now);
      const alertKey = `omni-life-overspending-alert-${now.toISOString().slice(0, 10)}`;
      if (assessment.shouldAlert && !(await AsyncStorage.getItem(alertKey))) {
        let body = t("لقد تجاوزت معدل المصروفات الطبيعي اليوم أو رُصدت عمليات متقاربة. خذ نفسًا قبل المصروف التالي.", "Today’s spending is above your limit or several transactions were recorded quickly. Pause before the next expense.");
        try {
          body = (await aiContextualAlertMutation.mutateAsync({ kind: "spending", isArabic, userName: notificationUserName || undefined, context: { expenseTotalEgp: assessment.total, dailyLimitEgp: smsDailyLimit, reason: assessment.reason ?? undefined } })).message;
        } catch (error) { console.warn("[AI] Spending alert fallback used", error); }
        await sendInstantHighPriorityNotification({ title: t("⚠️ تنبيه إنفاق ذكي", "⚠️ Smart spending nudge"), body, target: { kind: "finance", id: "overspending-alert" } });
        await AsyncStorage.setItem(alertKey, assessment.reason ?? "alerted");
      }
    } finally {
      setIsSmsScanRunning(false);
    }
  };

  const toggleBankSmsTracker = (enabled: boolean) => {
    void setLiveSmsReceiverEnabled(enabled);
    if (!enabled) {
      setSmsTrackerEnabled(false);
      setToast(t("تم إيقاف تتبع الرسائل البنكية. لن يفحص التطبيق رسائل جديدة.", "Bank SMS tracking is paused. The app will not scan new messages."));
      return;
    }
    setSmsTrackerEnabled(true);
    void importBankSmsTransactions();
  };

  const handleImportContact = async () => {
    if (isImportingContact) return;
    setIsImportingContact(true);
    try {
      const result = await importSingleDeviceContact();
      if (result.status === "imported") {
        const duplicate = contacts.some((contact) => contact.phone.replace(/\D/g, "") === result.contact.phone.replace(/\D/g, ""));
        if (duplicate) setToast(t("جهة الاتصال موجودة بالفعل في العلاقات.", "This contact is already in Relationships."));
        else {
          const importedId = `contact-${Date.now()}`;
          setContacts((current) => [{ id: importedId, name: result.contact.name, phone: result.contact.phone, relation: t("جهة اتصال", "Contact"), note: t("تم استيرادها من الهاتف", "Imported from your phone") }, ...current]);
          setSelectedContactId(importedId);
          setToast(t("تم استيراد جهة الاتصال بنجاح.", "Contact imported successfully."));
        }
      } else if (result.status === "denied") setToast(t("اسمح بالوصول إلى جهات الاتصال من إعدادات الهاتف ثم أعد المحاولة.", "Allow Contacts access in phone settings, then try again."));
      else if (result.status === "missing_phone") setToast(t("جهة الاتصال المختارة لا تحتوي رقم هاتف.", "The selected contact does not have a phone number."));
      else if (result.status === "unsupported") setToast(t("استيراد جهات الاتصال متاح في نسخة Android أو iOS فقط.", "Contact import is available only in Android or iOS builds."));
      else if (result.status === "failed") setToast(t("تعذر فتح جهات الاتصال. أعد المحاولة بعد تحديث التطبيق.", "Contacts could not be opened. Try again after updating the app."));
    } finally {
      setIsImportingContact(false);
    }
  };

  const selectSavedContact = (id: string) => {
    const contact = contacts.find((item) => item.id === id);
    if (!contact) return;
    setSelectedContactId(id);
    setToast(t(`تم اختيار ${contact.name}.`, `${contact.name} selected.`));
  };

  const saveContactRelationshipReminder = async (contactId: string, reminder: Pick<ContactRelationshipReminder, "purpose" | "cadence" | "at">) => {
    const contact = contacts.find((item) => item.id === contactId);
    if (!contact) return;
    await cancelContactRelationshipReminder(contact.reminder?.notificationId);
    try {
      let body: string | undefined;
      try {
        body = (await aiContextualAlertMutation.mutateAsync({ kind: "relationship", isArabic, userName: notificationUserName || undefined, context: { contactName: contact.name, purpose: reminder.purpose } })).message;
      } catch (error) { console.warn("[AI] Relationship reminder fallback used", error); }
      const notificationId = await scheduleContactRelationshipReminder({ contactId, contactName: contact.name, reminder, isArabic, body });
      const nextReminder: ContactRelationshipReminder = { ...reminder, enabled: Boolean(notificationId), notificationId: notificationId ?? undefined };
      setContacts((current) => current.map((item) => item.id === contactId ? { ...item, reminder: nextReminder } : item));
      setToast(notificationId
        ? t(`تم ضبط تذكير التواصل مع ${contact.name}.`, `Reminder set to connect with ${contact.name}.`)
        : t("حُفظت إعدادات التذكير. اسمح بإشعارات التطبيق لتفعيله على الهاتف.", "Reminder settings were saved. Allow app notifications to activate it on your phone."));
    } catch {
      setToast(t("تعذر ضبط تذكير جهة الاتصال. تحقق من الموعد وإذن الإشعارات.", "The contact reminder could not be scheduled. Check the time and notification permission."));
    }
  };

  const toggleContactRelationshipReminder = async (contactId: string, enabled: boolean) => {
    const contact = contacts.find((item) => item.id === contactId);
    const reminder = contact?.reminder;
    if (!contact || !reminder) return;
    if (enabled) {
      await saveContactRelationshipReminder(contactId, reminder);
      return;
    }
    await cancelContactRelationshipReminder(reminder.notificationId);
    setContacts((current) => current.map((item) => item.id === contactId && item.reminder ? { ...item, reminder: { ...item.reminder, enabled: false, notificationId: undefined } } : item));
    setToast(t(`تم إيقاف تذكير ${contact.name} مؤقتًا.`, `${contact.name}'s reminder is paused.`));
  };

  const confirmContactDeletion = (id: string) => {
    const contact = contacts.find((item) => item.id === id);
    if (!contact) return;
    Alert.alert(
      t("حذف جهة الاتصال؟", "Delete contact?"),
      t(`سيتم حذف ${contact.name} من العلاقات داخل OMNI LIFE فقط. لن نحذفها من دفتر هاتفك.`, `${contact.name} will be removed from OMNI LIFE only, not from your phone contacts.`),
      [
        { text: t("إلغاء", "Cancel"), style: "cancel" },
        {
          text: t("حذف", "Delete"),
          style: "destructive",
          onPress: () => {
            void cancelContactRelationshipReminder(contact.reminder?.notificationId);
            setContacts((current) => current.filter((item) => item.id !== id));
            setSelectedContactId((current) => current === id ? null : current);
            setToast(t("تم حذف جهة الاتصال من العلاقات.", "Contact removed from Relationships."));
          },
        },
      ],
    );
  };

  const openTaskSchedule = (taskId: string) => {
    const existingSchedule = tasks.find((task) => task.id === taskId)?.scheduledAt;
    const existingDate = existingSchedule ? new Date(existingSchedule) : null;
    setTaskScheduledAt(existingDate && !Number.isNaN(existingDate.getTime()) ? existingDate : new Date(Date.now() + 60 * 60 * 1000));
    setTaskToSchedule(taskId);
  };

  const confirmTaskSchedule = () => {
    if (!taskToSchedule) return;
    if (taskScheduledAt.getTime() <= Date.now()) {
      setToast(t("اختر موعدًا مستقبليًا للمهمة.", "Choose a future time for the task."));
      return;
    }
    rescheduleTaskReminders(tasks.find((task) => task.id === taskToSchedule), taskScheduledAt);
    setTasks((current) => current.map((task) => task.id === taskToSchedule ? {
      ...task,
      scheduledAt: taskScheduledAt.toISOString(),
      reschedules: task.reschedules + 1,
    } : task));
    setTaskToSchedule(null);
    setToast(t("تم ضبط موعد المهمة بالتاريخ والوقت اللذين اخترتهما.", "The task is scheduled for your selected date and time."));
  };

  const submitComposer = () => {
    const enteredTitle = draft.trim();
    if (!composer || (!enteredTitle && composer !== "expense")) {
      setToast(t("اكتب عنوانًا أولًا.", "Enter a title first."));
      return;
    }
    const text = enteredTitle || expenseCategory || t("مصروف يومي", "Daily expense");
    const id = `${composer}-${Date.now()}`;
    if (composer === "category") {
      if (!categoryTargetId) return;
      setSubs((current) => current.map((entry) => entry.id === categoryTargetId ? { ...entry, category: text } : entry));
      setToast(t("تم تصحيح تصنيف المعاملة.", "Transaction category corrected."));
      setCategoryTargetId(null);
      setComposer(null);
      setDraft("");
      return;
    }
    if (composer === "task" || composer === "habit") {
      setComposer(null);
      setPlannerMode(composer);
      return;
    }
    if (composer === "idea") {
      setIdeas((current) => [{ id, title: text, detail: t("فكرة جديدة في بنك الأفكار", "A new spark in your idea bank"), old: false, archived: false, createdAt: new Date().toISOString() }, ...current]);
      awardXp("idea");
    }
    if (composer === "contact") setContacts((current) => [{ id, name: text, phone: "+20 10 0000 0000", relation: t("علاقة جديدة", "New connection"), note: t("إضافة محلية جديدة", "New local contact"), }, ...current]);
    if (composer === "expense") {
      if (!canAddDailyManualTransaction(subs, hasPlanningPremium, new Date())) {
        showDailyTransactionLimitPaywall();
        return;
      }
      const amount = parsePositiveEgpAmount(expenseAmount);
      if (amount === null) {
        setToast(t("أدخل مبلغًا صحيحًا أكبر من صفر بالجنيه المصري.", "Enter a valid EGP amount greater than zero."));
        return;
      }
      const expenseCategoryLabel = expenseCategory || t("مصروف يومي", "Daily expense");
      const direction = expenseDirection;
      setSubs((current) => [{ id, title: text, amount, category: expenseCategoryLabel, wasteful: false, kind: "daily_expense", recordedAt: new Date().toISOString(), source: "manual", transactionDirection: direction, ...(receiptUri ? { receiptUri } : {}) }, ...current]);
      awardXp("expense");
      setToast(direction === "income" ? t("تم تسجيل الدخل في حركة اليوم.", "Income recorded in today’s money.") : t("تم تسجيل المصروف اليومي وإضافته إلى إجمالي اليوم.", "Daily expense recorded and added to today’s total."));
      const monthStart = new Date();
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);
      const monthSpendBefore = subs.reduce((total, entry) => entry.kind === "daily_expense" && entry.transactionDirection !== "income" && entry.recordedAt && new Date(entry.recordedAt).getTime() >= monthStart.getTime() ? total + entry.amount : total, 0);
      void runSpendGuardian({
        amount,
        todayTotal: dailyExpenseEgp + amount,
        monthTotal: monthSpendBefore + amount,
        category: expenseCategoryLabel,
        isArabic,
      }).then((alert) => { if (alert) setToast(alert.body); }).catch(() => undefined);
      setComposer(null);
      setDraft("");
      setExpenseAmount("");
      setExpenseCategory("");
      setReceiptUri(null);
      return;
    }
    setToast(t("تمت الإضافة إلى مركز حياتك.", "Added to your life center."));
    setComposer(null);
    setDraft("");
  };

  const sendAdvice = async (raw?: string) => {
    const message = (raw ?? chatInput).trim();
    if (!message) return;
    const userMessage: ChatMessage = { id: `u-${Date.now()}`, from: "user", text: message };
    setChat((current) => [...current, userMessage]);
    setChatInput("");
    try {
      const monthSpend = subs.reduce((total, entry) => entry.kind === "daily_expense" && entry.transactionDirection !== "income" && entry.recordedAt && new Date(entry.recordedAt).getMonth() === new Date().getMonth() ? total + entry.amount : total, 0);
      const response = await productivityCoachMutation.mutateAsync({
        message,
        isArabic,
        energy: dailyEnergy,
        mood: dailyMood,
        tasks: tasks.slice(0, 12).map((task) => ({ title: task.title, detail: task.detail, energy: task.energy, priority: legacyServerPriority(task.priority), done: task.done })),
        identity: (manualProfile?.email ?? user?.email ?? "").trim() || undefined,
        // Only the numbers the app already shows the user: no message text, no account numbers.
        context: {
          openTasks: tasks.filter((task) => !task.done).length,
          doneToday: completedTaskCount,
          todaySpendEgp: dailyExpenseEgp,
          monthSpendEgp: monthSpend,
          topCategory: monthlyCategoryReport[0]?.category,
          habitsDone: completedHabitIds.length,
          habitsPlanned: habits.length,
        },
      });
      setChat((current) => [...current, { id: `a-${Date.now()}`, from: "ai", text: response.message }]);
    } catch {
      // No canned answer dressed up as advice: the user is told plainly that the advisor is offline.
      setChat((current) => [...current, { id: `a-${Date.now()}`, from: "ai", text: t("المستشار مش متاح دلوقتي. اتأكد من الإنترنت وجرب تاني — مش هرد عليك بإجابة جاهزة.", "The advisor is unavailable right now. Check your connection and try again — I will not answer with a canned reply.") }]);
      setToast(t("المستشار مش متاح دلوقتي.", "The advisor is unavailable right now."));
    }
  };

  // Bank notifications captured on the device: confident ones land in the finance list, unclear
  // ones stay in the inbox until the user confirms or corrects them.
  useEffect(() => {
    if (!snapshotScope || snapshotReadyScope !== snapshotScope) return;
    let cancelled = false;
    const pull = async () => {
      const drafts = await consumeBankNotifications();
      if (cancelled || drafts.length === 0) return;
      const confident = drafts.filter((draft) => draft.confidence === "confident" && draft.amount !== null);
      const corrections = await loadCorrections();
      const merged = mergeDrafts(bankInboxRef.current, drafts);
      const addedIds = new Set(confident.map((draft) => draft.id));
      const withStatus = merged.map((item) => addedIds.has(item.id) && item.status === "pending" ? { ...item, status: "added" as const } : item);
      void saveInbox(withStatus);
      setBankInbox(withStatus);
      if (confident.length > 0) {
        const current = subsRef.current;
        {
          const ledger = current
            .filter((entry) => entry.smsFingerprint)
            .map((entry) => ({ fingerprint: entry.smsFingerprint as string, occurredAt: entry.recordedAt ?? new Date().toISOString() }));
          const additions = confident
            // A transfer between the user's own accounts is not spending, and the same movement may already be in the list from its SMS.
            .filter((draft) => draft.flow !== "own-transfer" && !isAlreadyRecorded(draft, ledger))
            .map((draft) => {
              const corrected = applyCorrection({ merchant: draft.merchant, category: getBankSmsCategoryLabel(draft.category, isArabic) }, corrections);
              return {
                id: draft.id,
                title: corrected.merchant,
                amount: draft.amount as number,
                category: corrected.category,
                wasteful: false,
                kind: "daily_expense" as const,
                recordedAt: draft.occurredAt,
                source: "notification" as const,
                smsFingerprint: draft.fingerprint,
                transactionDirection: draft.direction ?? ("expense" as const),
                bank: draft.bank ?? undefined,
                accountLast4: draft.accountLast4 ?? undefined,
                accountKind: draft.accountKind ?? undefined,
                balance: draft.balance ?? undefined,
                flow: draft.flow,
              };
            });
          if (additions.length > 0) {
            setSubs((latest) => [...additions, ...latest]);
            // إشعار واحد لكل عملية: بيقول اتصنفت إيه، وفيه زرار «غيّر التصنيف» بيفتح الشاشة.
            for (const draft of confident) {
              if (!additions.some((entry) => entry.id === draft.id)) continue;
              void notifyCapturedTransaction({
                id: draft.id,
                merchant: draft.merchant,
                amount: draft.amount as number,
                categoryLabel: getBankSmsCategoryLabel(draft.category, isArabic),
                isArabic,
              });
            }
          }
        }
      }
    };
    void loadInbox().then((items) => { if (!cancelled && items.length > 0) setBankInbox(items); });
    void pull();
    const subscription = AppState.addEventListener("change", (state: string) => { if (state === "active") void pull(); });
    return () => { cancelled = true; subscription.remove(); };
  }, [isArabic, snapshotReadyScope, snapshotScope]);

  // «غيّر التصنيف» من الإشعار: بيفتح شاشة العمليات المسجلة تلقائيًا على طول.
  useEffect(() => {
    if (Platform.OS === "web") return;
    let subscription: { remove: () => void } | null = null;
    let disposed = false;
    void (async () => {
      try {
        const Notifications = await import("expo-notifications");
        if (disposed) return;
        subscription = Notifications.addNotificationResponseReceivedListener((response) => {
          if (parseBankTransactionResponse(response as never)) setAutoCapturedOpen(true);
        });
      } catch {
        /* الإشعارات مش متاحة على المنصة دي؛ الشاشة نفسها لسه بتفتح من قائمة «المسجّل تلقائيًا». */
      }
    })();
    return () => { disposed = true; subscription?.remove(); };
  }, []);

  const resolveBankNotification = (item: InboxItem, resolution: PendingResolution) => {
    if (resolution.action === "add" && resolution.amount && resolution.amount > 0) {
      setSubs((current) => [{
        id: `${item.id}-manual`,
        title: item.merchant || t("عملية بنكية", "Bank transaction"),
        amount: resolution.amount as number,
        category: resolution.category ?? t("أخرى", "Other"),
        wasteful: false,
        kind: "daily_expense",
        recordedAt: item.occurredAt,
        source: "notification",
        smsFingerprint: item.fingerprint,
        transactionDirection: resolution.direction ?? "expense",
      }, ...current]);
    }
    setBankInbox((current) => {
      const next = current.map((entry) => entry.id === item.id ? { ...entry, status: resolution.action === "add" ? ("added" as const) : ("ignored" as const) } : entry);
      void saveInbox(next);
      return next;
    });
    setToast(resolution.action === "add" ? t("اتسجلت العملية في المال.", "Added to finance.") : t("اتجاهلت الإشعار.", "Notification ignored."));
  };

  const wealthDebts = useMemo(() => debtsFromCommitments(subs.map((entry) => ({ amount: entry.amount, kind: entry.kind, installmentMonths: entry.installmentMonths, endsAt: entry.endsAt }))), [subs]);
  const saveWealthAccount = (account: WealthAccount) => setWealthAccounts((current) => current.some((item) => item.id === account.id) ? current.map((item) => item.id === account.id ? account : item) : [account, ...current]);
  const removeWealthAccount = (id: string) => setWealthAccounts((current) => current.filter((item) => item.id !== id));
  const createSavingsGoal = ({ name, target, targetDate }: { name: string; target: number; targetDate?: string }) => setSavingsGoals((current) => [{ id: `goal-${Date.now()}`, name, target, targetDate, createdAt: new Date().toISOString(), contributions: [] }, ...current]);
  const contributeToSavingsGoal = (goalId: string, amount: number) => setSavingsGoals((current) => current.map((goal) => goal.id === goalId ? addContribution(goal, amount) : goal));
  const removeSavingsGoal = (id: string) => setSavingsGoals((current) => current.filter((goal) => goal.id !== id));

  // One net-worth reading per month keeps "since last month" honest instead of recomputed.
  useEffect(() => {
    if (snapshotReadyScope !== snapshotScope) return;
    const breakdown = computeWealth(wealthAccounts, wealthDebts);
    if (!breakdown.hasData) return;
    setWealthSnapshots((current) => upsertSnapshot(current, breakdown.net));
  }, [snapshotReadyScope, snapshotScope, wealthAccounts, wealthDebts]);

  const dashboard = (
    <FocusedDashboard
      focusMode={focusMode}
      isArabic={isArabic}
      prayer={{ scope: religionScope || "local", visible: showsReligiousFeatures(religionChoice), onOpenPrayer: () => setScreen("prayer"), nextReminder: (() => { const upcoming = tasks.filter((task) => !task.done && task.scheduledAt && new Date(task.scheduledAt).getTime() > Date.now()).sort((a, b) => new Date(a.scheduledAt as string).getTime() - new Date(b.scheduledAt as string).getTime())[0]; return upcoming ? { title: upcoming.title, at: new Date(upcoming.scheduledAt as string) } : null; })() }}
      isSyncing={isSyncing}
      onSync={() => { void triggerSync(); }}
      tasks={prioritizedHomeTasks}
      habits={habits}
      completedHabitIds={completedHabitIds}
      onQuickAddTask={addQuickTask}
      onToggleTask={toggleTask}
      onBreakFriction={breakFriction} onSuggestTaskTime={suggestTaskTimeFor}
      onCompleteHabit={completeHabit}
      onOpenTasks={() => setScreen("tasks")}
      onOpenHabits={() => setScreen("habits")}
      onOpenFinance={() => setScreen("finance")}
      onOpenWealth={() => setScreen("wealth")}
      netWorth={computeWealth(wealthAccounts, debtsFromCommitments(subs)).hasData ? computeWealth(wealthAccounts, debtsFromCommitments(subs)).net : null}
      onOpenIdeas={() => setScreen("ideas")}
      onOpenRelationships={() => setScreen("relationships")}
      onOpenAdvisor={() => openPremiumScreen("advisor")}
      onOpenCommunity={() => setScreen("community")}
      onOpenNotifications={() => setScreen("notifications")}
      onOpenSettings={() => setScreen("settings")}
      isAdmin={isAdmin}
      onOpenAppControl={() => setScreen("admin")}
      monthlySpend={monthlyCategoryReport.reduce((sum, row) => sum + row.amount, 0)}
      todaySpend={dailyExpenseEgp}
      todayTasks={prioritizedHomeTasks.filter((task) => !task.done && (!task.scheduledAt || isRecordedOnDate(task.scheduledAt, new Date()))).slice(0, 3)}
      onFirstTask={() => setPlannerMode("task")}
      onFirstHabit={() => setPlannerMode("habit")}
      onImportBackup={openCloudPanel}
      dailyEnergy={dailyEnergy}
      dailyMood={dailyMood}
      onDailyEnergyChange={setDailyEnergy}
      onDailyMoodChange={setDailyMood}
      gamification={gamification}
      focusTimeSummary={focusTimeSummaryQuery.data}
      homeGuidanceTip={homeGuidanceProgress ? getActiveHomeGuidanceTip(homeGuidanceProgress) : null}
      onHomeGuidanceAction={(target) => handleHomeGuidanceAction(target)}
      onDismissHomeGuidance={dismissActiveHomeGuidance}
      medicationDoses={todaysDoses(health.medications)}
      workoutSessionsToday={fitness.sessions.filter((session) => isRecordedOnDate(session.startedAt, new Date())).length}
      workoutActive={Boolean(fitness.active)}
      projects={sortProjects(projects).filter((project) => project.status === "active")}
      healthSummary={todayHealth}
      onOpenHealth={() => setScreen("health")}
      onOpenWorkout={exercisesVisible ? () => setScreen("fitness") : undefined}
      onOpenProjects={() => setScreen("projects")}
    />
  );

  if (!exercisesVisible && screen === "fitness") setScreen("dashboard");
  if (!manualReady) return <View style={[styles.app, styles.emptyState]}><Text style={styles.emptyTitle}>OMNI LIFE</Text></View>;
  if (!manualProfile && !isAuthenticated) return <ManualAccessGate welcomeSeen={welcomeSeen} onWelcomeSeen={handleWelcomeSeen} onAuthenticated={(profile) => { void handleManualProfile(profile); }} />;

  // The religion answer decides whether prayer times, the hijri month, the widget, and the Quran
  // exist for this account at all. It is asked once, and "choose later" keeps everything hidden.
  if (religionReady && religionStepOpen && religionScope) return <ReligionStep isArabic={isArabic} initialChoice={religionChoice} busy={religionSaving} onChoose={(choice) => { setReligionSaving(true); void saveReligionChoice(religionScope, choice).then(() => { setReligionChoice(choice); setReligionSaving(false); setReligionStepOpen(false); }); }} onLater={() => { void dismissReligionStep(religionScope); setReligionStepOpen(false); }} />;

  if (snapshotReadyScope !== snapshotScope || snapshotErrorScope === snapshotScope) {
    const failed = snapshotErrorScope === snapshotScope;
    return <View style={[styles.app, styles.emptyState, { padding: 22, justifyContent: "center", gap: 14 }]}>
      <Icon name="cloud-sync" size={31} color={palette.cyan} />
      <Text style={backupStyles.title}>{failed ? t("بياناتك لسه ما اتحمّلتش", "Your data hasn’t loaded yet") : t("جاري تحميل بياناتك…", "Loading your data…")}</Text>
      {failed && <>
        <Text style={backupStyles.status}>{snapshotIssue === "session" ? t("الجلسة انتهت. سجّل دخول بنفس الإيميل.", "Your session ended. Sign in with the same email.") : snapshotIssue === "storage" ? t("النسخة المحلية ما اتقرتش. ما مسحناش أي بيانات.", "The device copy could not be read. Nothing was cleared.") : t("تعذّر الاتصال بنسخة الحساب. استنى الاتصال يرجع وحاول تاني.", "Your account copy couldn’t be reached. Reconnect and try again.")}</Text>
        {snapshotIssue === "session" && manualProfile && (cloudReauthOpen ? <>
          <TextInput placeholder={t("كلمة سر نفس الحساب", "Password for the same account")} placeholderTextColor={palette.muted} value={cloudPin} onChangeText={setCloudPin} secureTextEntry autoCapitalize="none" keyboardType="number-pad" maxLength={6} style={styles.composerInput} />
          <ActionButton label={t("تأكيد وتجديد الدخول", "Confirm and renew sign-in")} icon="lock-outline" disabled={cloudRenewing} onPress={() => { void renewCloudSession(); }} />
          {cloudPanelError === "renew" && <Text style={backupStyles.status}>{t("تعذّر تجديد الجلسة. جرّب تاني.", "Could not renew the session. Try again.")}</Text>}
        </> : <ActionButton label={t("سجّل دخول بنفس الإيميل", "Sign in with the same email")} icon="lock-outline" onPress={() => setCloudReauthOpen(true)} />)}
        <ActionButton label={t("حاول تاني", "Try again")} icon="refresh" onPress={() => setSnapshotRetry((pending) => pending + 1)} />
        <ActionButton label={t("رجوع لتسجيل الدخول", "Back to sign-in")} icon="arrow-back" tone="ghost" onPress={() => { void handleLogout(); }} />
      </>}
    </View>;
  }

  const weeklyVoiceInput = (() => {
    const weekStart = Date.now() - 7 * 86_400_000;
    const week = subs.filter((entry) => entry.kind === "daily_expense" && entry.transactionDirection !== "income" && Date.parse(entry.recordedAt ?? "") >= weekStart);
    const byCategory = new Map<string, number>();
    for (const entry of week) byCategory.set(entry.category, (byCategory.get(entry.category) ?? 0) + entry.amount);
    const topCategory = [...byCategory.entries()].sort((left, right) => right[1] - left[1])[0]?.[0] ?? null;
    return {
      expensesEgp: week.reduce((sum, entry) => sum + entry.amount, 0),
      topCategory,
      tasksDone: tasks.filter((task) => task.done).length,
      tasksTotal: tasks.length,
      habitsDone: completedHabitIds.length,
      habitsPlanned: habits.length,
    };
  })();

  let content = screen === "dashboard" ? dashboard
    : screen === "tasks" ? <TasksView onEditTask={openTaskEditor} calendar={{ status: calendarAccess, events: calendarEvents, loading: calendarLoading, onConnect: () => { void connectCalendar(); } }} onAddToCalendar={(id) => { void sendTaskToCalendar(id); }} t={t} tasks={tasks} filter={taskFilter} setFilter={setTaskFilter} generatingTaskId={isGeneratingFrictionTaskId} onToggle={toggleTask} onBreak={breakFriction} onApplyFallback={applyTaskFallback} onToggleStep={toggleStep} onReschedule={openTaskSchedule} onDelete={deleteTask} onAdd={() => setPlannerMode("task")} onAddSubtask={addSubtaskTo} onToggleCollapse={toggleSubtaskCollapse} onMoveSubtask={moveSubtask} onOpenTunnel={() => { setSelectedFocusTaskId(null); setScreen("tunnel"); }} onStartFocus={startTaskPomodoro} onOpenCalendar={() => setTaskCalendarOpen(true)} trackingTaskId={tracking?.taskId ?? null} liveSeconds={tracking ? elapsedSeconds(tracking.startedAt) : 0} onToggleTaskTimer={toggleTaskTimer} />
    : screen === "tunnel" ? <TunnelVisionScreen key={tunnelTask?.id ?? "focus-empty"} isArabic={isArabic} task={tunnelTask} durations={pomodoroDurations} focusDndEnabled={focusDndEnabled} onFocusDndChange={handleFocusDndChange} remaining={tasks.filter((task) => !task.done).length} onComplete={toggleTask} onPomodoroComplete={completePomodoroSession} onExtend={extendPomodoroTask} onDefer={deferTunnelTask} onExit={() => { setSelectedFocusTaskId(null); setScreen("tasks"); }} />
    : screen === "prayer" ? <ReligionHub isArabic={isArabic} scope={religionScope || "local"} onOpenAdhkar={() => setAdhkarOpen(true)} onOpenMushaf={() => setScreen("mushaf")} onOpenAdhan={() => setScreen("adhanLibrary")} onOpenQibla={() => setScreen("prayerDetail")} onOpenWidget={() => setScreen("widgets")} onOpenDetails={() => setScreen("prayerDetail")} openTafsir={ayahTafsirRequest} />
    : screen === "prayerDetail" ? (
      <View style={{ flex: 1 }}>
        <Pressable onPress={() => setScreen("prayer")} style={({ pressed }) => [{ flexDirection: "row-reverse", alignItems: "center", gap: 6, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 6 }, pressed && styles.pressed]}>
          <Icon name="arrow-forward" size={18} color={palette.cyan} />
          <Text style={{ color: palette.cyan, fontSize: 14, fontWeight: "800" }}>{t("رجوع للعبادة", "Back to worship")}</Text>
        </Pressable>
        <ScreenBoundary isArabic={isArabic} onBack={() => setScreen("prayer")}><PrayerView isArabic={isArabic} scope={religionScope || "local"} onOpenMushaf={() => setScreen("mushaf")} onOpenAdhanLibrary={() => setScreen("adhanLibrary")} onOpenWidgetSettings={() => setScreen("widgets")} /></ScreenBoundary>
      </View>
    )
    : screen === "widgets" ? (
      <View style={{ flex: 1 }}>
        <Pressable onPress={() => setScreen("prayer")} style={({ pressed }) => [{ flexDirection: "row-reverse", alignItems: "center", gap: 6, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 6 }, pressed && styles.pressed]}>
          <Icon name="arrow-forward" size={18} color={palette.cyan} />
          <Text style={{ color: palette.cyan, fontSize: 14, fontWeight: "800" }}>{t("رجوع للعبادة", "Back to worship")}</Text>
        </Pressable>
        <ScreenBoundary isArabic={isArabic} onBack={() => setScreen("prayer")}>
          <WidgetsView isArabic={isArabic} scope={religionScope || "local"} tasks={tasks.map((task) => ({ id: task.id, title: task.title, done: task.done }))} onOpenAdvanced={() => setScreen("widgetSettings")} />
        </ScreenBoundary>
      </View>
    )
    // These three open from the prayer tab; the back row keeps them from becoming a dead end.
    : screen === "reports" ? <ReportsView isArabic={isArabic} screen={screen} onBack={() => setScreen("settings")} />
    : screen === "widgetSettings" || screen === "adhanLibrary" || screen === "mushaf" ? (
      <View style={{ flex: 1 }}>
        <Pressable onPress={() => setScreen("prayer")} style={({ pressed }) => [{ flexDirection: "row-reverse", alignItems: "center", gap: 6, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 6 }, pressed && styles.pressed]}>
          <Icon name="arrow-forward" size={18} color={palette.cyan} />
          <Text style={{ color: palette.cyan, fontSize: 14, fontWeight: "800" }}>{t("رجوع للصلاة", "Back to prayer")}</Text>
        </Pressable>
        <ScreenBoundary isArabic={isArabic} onBack={() => setScreen("prayer")}>{screen === "widgetSettings" ? <PrayerWidgetSettings isArabic={isArabic} scope={religionScope || "local"} /> : screen === "adhanLibrary" ? <AdhanLibraryView isArabic={isArabic} scope={religionScope || "local"} /> : <MushafView isArabic={isArabic} openReader={mushafReaderRequest} />}</ScreenBoundary>
      </View>
    )
    : screen === "fitness" ? <FitnessView t={t} state={fitness} onChange={updateFitness} />
    : screen === "year" ? <YearView t={t} summary={yearPlan} onOpenGoal={(id) => { setGoalId(id); setScreen("goalDetail"); }} onOpenGoals={() => setScreen("projects")} />
    : screen === "goalDetail" ? (activeGoal ? <GoalDetailView t={t} goal={activeGoal} habits={habits.map((habit) => ({ id: habit.id, title: habit.title }))} year={currentGoalYear} coachAvailable={goalCoachAvailability.available} onBack={() => setScreen("projects")} onToggleStep={(stepId) => updateProjects(projects.map((project) => project.id === activeGoal.id ? toggleProjectStep(project, stepId) : project))} onAddStep={(title) => updateProjects(projects.map((project) => project.id === activeGoal.id ? addProjectStep(project, title) : project))} onDelete={() => deleteGoal(activeGoal.id)} onEdit={() => { setGoalEditingId(activeGoal.id); setGoalCoachMode(null); setGoalSheetOpen(true); }} onOpenCoach={() => { setGoalEditingId(activeGoal.id); setGoalCoachMode("split_steps"); setGoalSheetOpen(true); }} /> : <GoalsView t={t} goals={projects} year={currentGoalYear} onOpenGoal={(id) => { setGoalId(id); setScreen("goalDetail"); }} onAddGoal={() => { setGoalEditingId(null); setGoalCoachMode(null); setGoalSheetOpen(true); }} />)
    : screen === "projects" ? <GoalsView t={t} goals={projects} year={currentGoalYear} onOpenGoal={(id) => { setGoalId(id); setScreen("goalDetail"); }} onAddGoal={() => { setGoalEditingId(null); setGoalCoachMode(null); setGoalSheetOpen(true); }} />
    : screen === "health" ? <HealthView t={t} scope={snapshotScope} health={health} onHealthChange={updateHealth} fitness={fitness} onFitnessChange={updateFitness} onScheduleMedication={scheduleMedicationReminder} onScheduleAppointment={scheduleAppointmentReminder} onOpenWatchGuide={() => setScreen("connectWatch")} />
    : screen === "me" ? <MeHubView t={t} name={manualProfile?.fullName ?? user?.email ?? ""} counts={{ tasks: tasks.filter((task) => !task.done).length, habits: habits.length }} onOpen={(target) => setScreen(target)} onOpenSharing={() => setSharingOpen(true)} onOpenCalendarSync={() => setCalendarSyncOpen(true)} onOpenTrash={() => setTrashOpen(true)} trashCount={trash.length} exercisesVisible={exercisesVisible} onToggleExercises={toggleExercises} onOpenAutoCaptured={() => setAutoCapturedOpen(true)} autoCapturedCount={subs.filter((item) => item.source === "sms" || item.source === "notification").length} onOpenWeeklyReview={() => { console.log('[weekly-review] press'); setWeeklyVoiceOpen(true); }} onInviteFriend={() => { const message = isArabic ? "جرّب OMNI LIFE — تطبيق واحد للمهام والعادات والفلوس والصلاة. نزّله من هنا:\nhttps://github.com/Mo1saudi/omni-life-updates/releases/latest/download/OMNI-LIFE.apk" : "Try OMNI LIFE — one app for tasks, habits, money and prayer. Download it here:\nhttps://github.com/Mo1saudi/omni-life-updates/releases/latest/download/OMNI-LIFE.apk"; void Share.share({ message }).catch(() => undefined); }} onExportTasksHabits={() => { void exportTasksHabitsCsv(tasks.map((task) => ({ id: task.id, title: task.title, done: task.done, priority: task.priority, scheduledAt: task.scheduledAt ?? null, timeSpentSeconds: task.timeSpentSeconds, project: task.project })), habits.map((habit) => ({ id: habit.id, title: habit.title, streak: habit.streak, frequency: habit.frequency }))).then((name) => setToast(t(`جاهز: ${name}`, `Ready: ${name}`))).catch(() => setToast(t("التصدير ما كملش.", "The export did not finish."))); }} />
    : screen === "habits" ? <HabitsView t={t} isArabic={isArabic} week={habitWeek} todayDone={completedHabitIds.length} todayTotal={habits.length} section={habitSection} setSection={setHabitSection} habits={habits} habitCounts={habitCompletionCounts} habitNotesFor={(id) => notesForHabit(habitNotes, id, 1)} onAddHabitNote={(id) => { setNoteHabitId(id); setNoteDraft(""); }} completionCounts={todayHabitCounts} isPremium={hasPlanningPremium} wheel={wheel} setWheel={setWheel} average={wheelAverage} zenRunning={zenRunning} zenSeconds={zenSeconds} onToggleZen={() => setZenRunning((running) => !running)} onResetZen={() => { setZenRunning(false); setZenSeconds(25 * 60); }} onComplete={completeHabit} onEmergency={(id) => setHabits((current) => current.map((habit) => habit.id === id ? { ...habit, emergency: !habit.emergency } : habit))} onDelete={confirmHabitDeletion} onEdit={openHabitEditor} onAdd={() => setPlannerMode("habit")} onOpenTemplates={() => setTemplatesOpen(true)} />
    : screen === "finance" ? <><FinanceSectionNav t={t} onOpenWealth={() => setScreen("wealth")} onOpenAsk={() => setScreen("askMoney")} onOpenReport={() => setScreen("monthlyReport")} onOpenInstallments={() => setInstallmentsOpen(true)} onOpenMonthCompare={() => setMonthCompareOpen(true)} /><FinanceView t={t} tab="cashflow" setTab={() => undefined} pendingCard={<PendingBankNotificationsCard t={t} money={(amount: number) => t(`\u2066${amount.toLocaleString("ar-EG-u-nu-latn")}\u2069 ج.م`, `${amount.toLocaleString("en-US")} EGP`)} onResolve={resolveBankNotification} />} subs={subs} ideas={ideas} contacts={contacts} onOpenIdeas={() => setScreen("ideas")} onOpenRelationships={() => setScreen("relationships")} onImportContact={() => { void handleImportContact(); }} importingContact={isImportingContact} onToggleWaste={(id) => setSubs((current) => current.map((sub) => sub.id === id ? { ...sub, wasteful: !sub.wasteful } : sub))} onDelete={confirmRecurringFinanceDeletion} onAddRecurring={openRecurringFinanceEditor} onEditRecurring={editRecurringFinance} onToggleRecurringReminder={toggleRecurringFinanceReminder} onConvert={(idea) => { setTasks((current) => [{ id: `task-${Date.now()}`, title: idea.title, detail: idea.detail, energy: "medium", priority: "high", done: false, reschedules: 0 }, ...current]); setIdeas((current) => current.map((item) => item.id === idea.id ? { ...item, archived: true } : item)); setToast(t("تحولت الفكرة إلى مهمة في قائمة العمل.", "Idea converted to a task.")); }} onArchive={(id) => setIdeas((current) => current.map((idea) => idea.id === id ? { ...idea, archived: true } : idea))} onAdd={openDailyExpenseComposer} smsTracker={{ enabled: smsTrackerEnabled, dailyLimit: smsDailyLimit, scanning: isSmsScanRunning, onToggle: toggleBankSmsTracker, onDailyLimitChange: setSmsDailyLimit, onScan: () => { void importBankSmsTransactions(); }, summary: smsScanSummary }} /></>
    : screen === "ideas" ? <FinanceView t={t} tab="ideas" setTab={() => undefined} subs={subs} ideas={ideas} contacts={contacts} onOpenIdeas={() => undefined} onOpenRelationships={() => setScreen("relationships")} onImportContact={() => { void handleImportContact(); }} importingContact={isImportingContact} onToggleWaste={(id) => setSubs((current) => current.map((sub) => sub.id === id ? { ...sub, wasteful: !sub.wasteful } : sub))} onDelete={confirmRecurringFinanceDeletion} onAddRecurring={openRecurringFinanceEditor} onConvert={(idea) => { setTasks((current) => [{ id: `task-${Date.now()}`, title: idea.title, detail: idea.detail, energy: "medium", priority: "high", done: false, reschedules: 0 }, ...current]); setIdeas((current) => current.map((item) => item.id === idea.id ? { ...item, archived: true } : item)); setToast(t("تحولت الفكرة إلى مهمة في قائمة العمل.", "Idea converted to a task.")); }} onArchive={(id) => setIdeas((current) => current.map((idea) => idea.id === id ? { ...idea, archived: true } : idea))} onAdd={() => setComposer("idea")} />
    : screen === "relationships" ? <FinanceView t={t} tab="contacts" setTab={() => undefined} subs={subs} ideas={ideas} contacts={contacts} onEditContact={openContactEditor} selectedContactId={selectedContactId} onSelectContact={selectSavedContact} onDeleteContact={confirmContactDeletion} onOpenContactReminder={(id) => setContactReminderEditorId(id)} onToggleContactReminder={(id, enabled) => { void toggleContactRelationshipReminder(id, enabled); }} onOpenIdeas={() => setScreen("ideas")} onOpenRelationships={() => undefined} onImportContact={() => { void handleImportContact(); }} importingContact={isImportingContact} onToggleWaste={(id) => setSubs((current) => current.map((sub) => sub.id === id ? { ...sub, wasteful: !sub.wasteful } : sub))} onDelete={confirmRecurringFinanceDeletion} onAddRecurring={openRecurringFinanceEditor} onConvert={(idea) => { setTasks((current) => [{ id: `task-${Date.now()}`, title: idea.title, detail: idea.detail, energy: "medium", priority: "high", done: false, reschedules: 0 }, ...current]); setIdeas((current) => current.map((item) => item.id === idea.id ? { ...item, archived: true } : item)); setToast(t("تحولت الفكرة إلى مهمة في قائمة العمل.", "Idea converted to a task.")); }} onArchive={(id) => setIdeas((current) => current.map((idea) => idea.id === id ? { ...idea, archived: true } : idea))} onAdd={() => setComposer("contact")} />
    : screen === "advisor" ? <AdvisorView t={t} messages={chat} input={chatInput} setInput={setChatInput} onSend={() => { void sendAdvice(); }} onPrompt={(prompt) => { void sendAdvice(prompt); }} isLoading={productivityCoachMutation.isPending} />
    : screen === "community" ? <CommunityView userName={manualProfile?.fullName ?? user?.name ?? "OMNI LIFE user"} email={manualProfile?.email ?? user?.email ?? ""} isArabic={isArabic} initialPlan={checkoutPlan} onToast={setToast} />
    : screen === "monthlyReport" ? <MonthlyReportView t={t} entries={expenseSubs} cashWithdrawals={cashWithdrawals} money={(amount: number) => t(`\u2066${amount.toLocaleString("ar-EG-u-nu-latn")}\u2069 ج.م`, `${amount.toLocaleString("en-US")} EGP`)} onOpenFinance={() => setScreen("finance")} />
    : screen === "askMoney" ? <FinanceQaView t={t} entries={expenseSubs.map((entry) => ({ amount: entry.amount, category: entry.category, kind: entry.kind, recordedAt: entry.recordedAt, transactionDirection: entry.transactionDirection }))} money={(amount: number) => t(`\u2066${amount.toLocaleString("ar-EG-u-nu-latn")}\u2069 ج.م`, `${amount.toLocaleString("en-US")} EGP`)} />
    : screen === "wealth" ? <WealthView t={t} accounts={[...wealthAccounts, ...bankAccountsAsWealth(collectBankAccounts(subs))]} debts={wealthDebts} snapshots={wealthSnapshots} goals={savingsGoals} entries={subs.map((entry) => ({ id: entry.id, title: entry.title, amount: entry.amount, recordedAt: entry.recordedAt, transactionDirection: entry.transactionDirection, kind: entry.kind }))} onSaveAccount={saveWealthAccount} onRemoveAccount={removeWealthAccount} onCreateGoal={createSavingsGoal} onContribute={contributeToSavingsGoal} onRemoveGoal={removeSavingsGoal} />
    : screen === "search" ? <SearchView t={t} query={globalSearch} setQuery={setGlobalSearch} tasks={tasks} habits={habits} contacts={contacts} finance={subs} medications={health.medications ?? []} notes={ideas} onOpen={(target) => setScreen(target)} />
    : screen === "weeklyReport" ? <WeeklyReportView t={t} report={weeklyReportQuery.data ?? null} preview={weeklyPreview} persona={weeklyPersona} onPersonaChange={setWeeklyPersona} loading={weeklyReportQuery.isLoading} onOpenVoice={() => { console.log('[weekly-review] press'); setWeeklyVoiceOpen(true); }} />
    : screen === "admin" ? (isAdmin ? <AdminDashboardView isArabic={isArabic} onToast={setToast} recentItems={recentAdminItems} onQuickEdit={handleAdminQuickEdit} informationContent={informationContent} onSaveInformationContent={saveEditableInformation} campaignBusy={createCampaignMutation.isPending} onCreateCampaign={(input) => { void handleCreateCampaign(input); }} /> : <View style={styles.emptyState}><Text style={styles.emptyTitle}>{t("هذه الصفحة مخصصة للمدير.", "This screen is restricted to the administrator.")}</Text></View>)
    : screen === "connectWatch" ? <ConnectWatchView isArabic={isArabic} onBack={() => setScreen("health")} />
    : screen === "contact" ? <ContactUsView isArabic={isArabic} userName={manualProfile?.fullName ?? snapshotScope} accountEmail={snapshotScope} onBack={() => setScreen("settings")} onToast={setToast} />
    : screen === "information" ? <InformationPagesView isArabic={isArabic} page={informationPage} content={informationContent} onPageChange={setInformationPage} onOpenContact={() => setScreen("contact")} onBack={() => setScreen("settings")} />
    : screen === "settings" ? <SettingsView cloudSync={{ status: cloudState, email: snapshotScope, onPress: () => { void openCloudPanel(); } }} isArabic={isArabic} religionLabel={religionLabel(religionChoice, isArabic)} onOpenReligion={() => setReligionStepOpen(true)} onOpenAssistantProfile={() => setAssistantProfileOpen(true)} onOpenReports={() => setScreen("reports")} hapticsEnabled={hapticsEnabled} homeGuidanceEnabled={homeGuidanceProgress?.enabled ?? Boolean(welcomeCompletedAt)} dailyBriefingEnabled={dailyBriefingEnabled} eveningClosureEnabled={eveningClosureEnabled} eveningClosureAt={eveningClosureAt} customNotificationSounds={soundPreferences.useCustomSounds} sleepMode={soundPreferences.sleepMode} pomodoroDurations={pomodoroDurations} focusDndEnabled={focusDndEnabled} backgroundReliability={backgroundReliability} t={t} textScale={textScale} onChangeTextScale={changeTextScale} appLockEnabled={privacyPrefs.appLockEnabled} onToggleAppLock={toggleAppLock} focusMode={focusMode} onToggleFocusMode={toggleFocusMode} onToggleLanguage={() => setIsArabic((value) => !value)} onToggleHaptics={setHapticsEnabled} onToggleHomeGuidance={toggleHomeGuidance} onRestartHomeGuidance={restartInteractiveGuidance} onOpenHints={() => setHintsOpen(true)} onToggleDailyBriefing={setDailyBriefingEnabled} onToggleEveningClosure={setEveningClosureEnabled} onChangeEveningClosureAt={setEveningClosureAt} onOpenEveningClosure={() => setBrainDumpVisible(true)} onToggleCustomNotificationSounds={(value) => updateSoundPreferences({ ...soundPreferences, useCustomSounds: value })} onToggleSleepMode={(enabled) => updateSoundPreferences({ ...soundPreferences, sleepMode: { ...soundPreferences.sleepMode, enabled } })} onChangeSleepModeStart={(startsAtMinutes) => updateSoundPreferences({ ...soundPreferences, sleepMode: { ...soundPreferences.sleepMode, startsAtMinutes } })} onChangeSleepModeEnd={(endsAtMinutes) => updateSoundPreferences({ ...soundPreferences, sleepMode: { ...soundPreferences.sleepMode, endsAtMinutes } })} onPreviewNotificationSound={(section: NotificationSoundSection) => { void previewNotificationSound(section); }} onChangePomodoroDurations={(next) => setPomodoroDurations(normalizePomodoroDurations(next))} onToggleFocusDnd={setFocusDndEnabled} onRequestFocusDndAccess={openFocusDndAccess} onRefreshBackgroundReliability={refreshBackgroundReliability} onOpenExactAlarmSettings={openExactAlarmAccess} onOpenBatteryOptimizationSettings={openBatteryOptimizationAccess} onOpenNotifications={() => setScreen("notifications")} onOpenAdminDashboard={() => { if (isAdmin) setScreen("admin"); }} isAuthenticated={isAuthenticated || Boolean(manualProfile)} isAdmin={isAdmin} adminEmail={adminEmail} onSignIn={() => { void startOAuthLogin(); }} onLogout={() => { void handleLogout(); }} adminBusy={recordAuditMutation.isPending} adminTasks={tasks.map((task) => ({ id: task.id, title: task.title, done: task.done }))} adminHabits={habits.map((habit) => ({ id: habit.id, title: habit.title, complete: completedHabitIds.includes(habit.id) }))} auditEntries={auditQuery.data ?? []} campaigns={campaignQuery.data ?? []} campaignBusy={createCampaignMutation.isPending} onCreateCampaign={(input) => { void handleCreateCampaign(input); }} inAppAds={inAppAdsQuery.data ?? []} inAppAdsBusy={createInAppAdMutation.isPending || setInAppAdActiveMutation.isPending} onCreateInAppAd={(input) => { void handleCreateInAppAd(input); }} onSetInAppAdActive={(id, active) => { void handleSetInAppAdActive(id, active); }} onAdminTaskAction={(id, action) => { void handleAdminTaskAction(id, action); }} onAdminHabitAction={(id, action) => { void handleAdminHabitAction(id, action); }} onAdminBulkAction={(action) => { void handleAdminBulkAction(action); }} informationContent={informationContent} onOpenInformationPage={openInformationPage} onOpenContact={() => setScreen("contact")} accountEmail={snapshotScope} accountHasPassword={Boolean(manualProfile?.email)} lastBackupAt={lastBackupAt} onBackupNow={handleBackupNow} backupBusy={backupBusy} onExportReport={handleExportReport} reportBusy={reportBusy} onDeleteAccount={handleDeleteAccount} onExportData={handleExportData} onSaveInformationContent={saveEditableInformation} adminSummary={{ activeTasks: tasks.filter((task) => !task.done).length, habits: habits.length, unreadAlerts: unreadCount }} />
    : <NotificationsView t={t} isArabic={isArabic} notifications={notifications} promotions={promotionInbox} onBack={() => setScreen("dashboard")} onMarkAll={() => { setNotifications((current) => current.map((item) => ({ ...item, read: true }))); setPromotionInbox((current) => markPromotionInboxRead(current)); setToast(t("تم تعليم الإشعارات كمقروءة.", "Notifications marked as read.")); }} onToggle={(id) => setNotifications((current) => current.map((item) => item.id === id ? { ...item, read: !item.read } : item))} onRemovePromotion={(campaignId) => { setPromotionInbox((current) => removePromotionInboxItem(current, campaignId)); setToast(t("تم حذف الإشعار.", "Notification deleted.")); }} onOpenPromotion={openPromotionCard} notificationScope={notificationScope} onMutedChange={syncMutedSections} />;

  if (screen === "finance") content = <FinanceCashflowV2 onClearExpenses={() => setClearExpensesOpen(true)} navCard={<FinanceSectionNav t={t} onOpenWealth={() => setScreen("wealth")} onOpenAsk={() => setScreen("askMoney")} onOpenReport={() => setScreen("monthlyReport")} onOpenInstallments={() => setInstallmentsOpen(true)} onOpenMonthCompare={() => setMonthCompareOpen(true)} />}
 pendingCard={<PendingBankNotificationsCard t={t} money={(amount: number) => t(`\u2066${amount.toLocaleString("ar-EG-u-nu-latn")}\u2069 ج.م`, `${amount.toLocaleString("en-US")} EGP`)} onResolve={resolveBankNotification} />}
          t={t}
    subs={subs}
    onDelete={confirmRecurringFinanceDeletion}
    onEditExpense={openTransactionEditor}
    onAddExpense={openDailyExpenseComposer}
    onAddRecurring={openRecurringFinanceEditor}
    onEditRecurring={editRecurringFinance}
    onToggleRecurringReminder={toggleRecurringFinanceReminder}
    onEditCategory={(id) => {
      const entry = subs.find((item) => item.id === id);
      if (!entry) return;
      setCategoryTargetId(id);
      setDraft(entry.category);
      setComposer("category");
    }}
    budgets={categoryBudgets}
    onBudgetChange={updateCategoryBudget}
    smsTracker={{ enabled: smsTrackerEnabled, dailyLimit: smsDailyLimit, scanning: isSmsScanRunning, onToggle: toggleBankSmsTracker, onDailyLimitChange: setSmsDailyLimit, onScan: () => { void importBankSmsTransactions(); }, summary: smsScanSummary }}
  />;

  // Five places only: everything that used to sit here moved inside «أنا» or «الصحة».
  const navItems: { key: Exclude<Screen, "notifications" | "admin" | "tunnel">; label: string; icon: any }[] = [
    { key: "dashboard", label: t("اليوم", "Today"), icon: "dashboard" },
    ...(showsReligiousFeatures(religionChoice) ? [{ key: "prayer" as const, label: t("العبادة", "Worship"), icon: "mosque" as const }] : []),
    { key: "year", label: t("السنة", "Year"), icon: "event-note" },
    { key: "projects", label: t("الأهداف", "Goals"), icon: "flag" },
    { key: "finance", label: t("الفلوس", "Money"), icon: "account-balance-wallet" },
    { key: "health", label: t("الصحة", "Health"), icon: "favorite" },
    { key: "me", label: t("أنا", "Me"), icon: "person-outline" },
  ];
  const tabBottomInset = Math.max(insets.bottom, 14);

  return (
    <DirectionProvider isArabic={isArabic}>
      <TextScaleProvider scale={textScale}>
    <ScreenContainer edges={["top", "left", "right"]} containerClassName="bg-background" safeAreaClassName="bg-background">
      <OmniNotificationRoutingBridge onTarget={routeFromNotification} onAction={(action) => {
        if (action.kind === "habit") { completeHabit(action.id); setToast(t("اتسجلت العادة من الإشعار.", "Habit logged from the notification.")); }
        else { toggleTask(action.id); setToast(t("اتقفلت المهمة من الإشعار.", "Task completed from the notification.")); }
      }} onCampaignLinkClick={trackCampaignLinkClick} onCampaignCard={markCampaignCard} onCampaignSection={openCampaignSection} onCampaignScreen={openCampaignScreen} />
      <View style={[styles.app, isWebDesktop && websiteStyles.app]}>
        <View style={[styles.header, isSmallPhone && compactShellStyles.header, isWebDesktop && websiteStyles.header, isArabic && { flexDirection: "row-reverse" }]}>
          <Pressable onPress={() => setScreen("dashboard")} style={({ pressed }) => [styles.brand, pressed && styles.pressed]}>
            <Image source={require("@/assets/images/icon.png")} style={styles.avatar} resizeMode="cover" />
            <View style={{ flexShrink: 1, minWidth: 0 }}>
              <Text style={[styles.brandTitle, width < 400 && { letterSpacing: 0.6 }]} numberOfLines={1}>OMNI LIFE</Text>
              <Text style={[styles.brandSub, width < 430 && { fontSize: 9, letterSpacing: 0.2 }]} numberOfLines={1}>CENTER · LIFE OS</Text>
            </View>
            {width >= 400 ? <View style={styles.brandBadge}><Icon name="check" size={13} color={palette.canvas} /></View> : null}
          </Pressable>
          <View style={[styles.headerActions, isSmallPhone && compactShellStyles.headerActions]}>
            <View style={[gamificationStyles.xpPill, isSmallPhone && compactShellStyles.xpPill]}><Icon name="military-tech" size={15} color={palette.amber} /><Text style={gamificationStyles.xpText}>{`Lv.${gamification.level}`}</Text></View>
            <Pressable accessibilityRole="button" accessibilityLabel={t("الإشعارات", "Notifications")} onPress={() => { setPromotionInbox((current) => markPromotionInboxRead(current)); setScreen("notifications"); }} style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
              <Icon name="notifications-none" size={21} color={palette.ink} />
              {unreadCount > 0 ? <View style={styles.badge}><Text style={styles.badgeText}>{unreadCount}</Text></View> : null}
            </Pressable>
            <AssistantFab isArabic={isArabic} variant="header" kind={screen === "habits" ? "habit" : screen === "projects" || screen === "year" ? "goal" : "task"} />
            <Pressable accessibilityRole="button" accessibilityLabel={t("البحث في كل شيء", "Search everything")} accessibilityHint={t("ابحث في المهام والعادات وجهات الاتصال والمصروفات", "Search tasks, habits, contacts and expenses")} onPress={() => setScreen("search")} style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}><Icon name="search" size={23} color={D.ink} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel={t("المراجعة الأسبوعية", "Weekly review")} accessibilityHint={t("افتح ملخص إنجازاتك الأسبوعي", "Open your weekly progress summary")} onPress={() => setScreen("weeklyReport")} style={({ pressed }) => [styles.iconButton, weeklyReviewButtonStyles.button, pressed && styles.pressed]}><Icon name="insights" size={24} color="#E2DAFF" /><View pointerEvents="none" style={weeklyReviewButtonStyles.dot} /></Pressable>
          </View>
        </View>

        <View style={[websiteStyles.content, isWebDesktop && websiteStyles.contentDesktop]}>
          {isWebDesktop ? <View style={websiteStyles.sidebar}><Text style={websiteStyles.sidebarLabel}>{t("مساحة الحياة", "Life workspace")}</Text>{(isArabic ? [...navItems].reverse() : navItems).map((item) => { const active = screen === item.key; return <Pressable key={item.key} onPress={() => setScreen(item.key)} style={({ pressed }) => [websiteStyles.sidebarItem, active && websiteStyles.sidebarItemActive, pressed && styles.pressed]}><Icon name={item.icon} size={19} color={active ? palette.cyan : palette.muted} /><Text style={[websiteStyles.sidebarText, active && websiteStyles.sidebarTextActive]}>{item.label}</Text></Pressable>; })}<View style={websiteStyles.sidebarNote}><Icon name="desktop-windows" size={16} color={palette.purple} /><Text style={websiteStyles.sidebarNoteText}>{t("نسخة الويب المتجاوبة", "Responsive web version")}</Text></View></View> : null}
          <View style={[styles.main, isWebDesktop && websiteStyles.main]}>
            {connectivity === "offline" ? <View style={styles.offlineBanner} accessibilityRole="alert"><Icon name="cloud-off" size={16} color={palette.amber} /><Text style={styles.offlineText}>{t("مش متصل — شغلك محفوظ على الجهاز وهيتزامن أول ما النت يرجع.", "Offline — your work is saved on this device and will sync as soon as you are back online.")}</Text></View> : null}
            {content}
            <AssistantProfileQuestions visible={assistantProfileOpen} isArabic={isArabic} onClose={() => setAssistantProfileOpen(false)} />
            {!entitlementQuery.isLoading && !hasPlanningPremium && (screen === "dashboard" || screen === "tasks" || screen === "habits" || screen === "finance") ? <InAppAdSlot placement={screen === "dashboard" ? "home" : screen} isArabic={isArabic} /> : null}
          </View>
        </View>


        {!isWebDesktop && screen !== "notifications" ? <View style={[styles.tabBar, isSmallPhone && compactShellStyles.tabBar, { paddingBottom: tabBottomInset, minHeight: 59 + tabBottomInset }]}>
          {(isArabic ? [...navItems].reverse() : navItems).map((item) => {
            const active = screen === item.key;
            return <Pressable key={item.key} onPress={() => setScreen(item.key)} style={({ pressed }) => [styles.navItem, isSmallPhone && compactShellStyles.navItem, active && styles.navItemActive, pressed && styles.pressed]}>
              <Icon name={item.icon} size={isSmallPhone ? 18 : 20} color={active ? palette.cyan : palette.muted} />
              <Text numberOfLines={1} style={[styles.navLabel, isSmallPhone && compactShellStyles.navLabel, active && { color: palette.cyan }]}>{item.label}</Text>
            </Pressable>;
          })}
        </View> : null}

        <SubscriptionPaywall visible={paywallVisible} isArabic={isArabic} onClose={() => setPaywallVisible(false)} onCheckout={(tier) => { setCheckoutPlan(tier); setPaywallVisible(false); setScreen("community"); }} />
        <Modal transparent visible={clearExpensesOpen} animationType="fade" onRequestClose={() => setClearExpensesOpen(false)}>
          <Pressable style={styles.modalBackdrop} onPress={() => setClearExpensesOpen(false)}>
            <Pressable style={styles.composerCard} onPress={() => undefined}>
              <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 9 }}>
                <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(239,83,80,0.16)" }}><Icon name="delete-forever" size={19} color={palette.coral} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardHeading}>{t("حذف كل المصاريف؟", "Delete every expense?")}</Text>
                  <Text style={styles.cardCaption}>{t("هيتشال كل المصاريف المسجلة نهائي من على الموبايل. مفيش رجوع.", "Every recorded expense is removed from this device for good. This cannot be undone.")}</Text>
                </View>
              </View>
              <Pressable onPress={clearAllExpenses} style={({ pressed }) => [{ marginTop: 14, minHeight: 46, borderRadius: 12, backgroundColor: palette.coral, alignItems: "center", justifyContent: "center", flexDirection: "row-reverse", gap: 7 }, pressed && { opacity: 0.8 }]}>
                <Icon name="delete-forever" size={17} color={D.white} />
                <Text style={{ color: D.white, fontSize: 14, fontWeight: "900" }}>{t("حذف كل المصاريف نهائي", "Delete all expenses for good")}</Text>
              </Pressable>
              <Pressable onPress={() => setClearExpensesOpen(false)} style={({ pressed }) => [{ marginTop: 10, minHeight: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" }, pressed && { opacity: 0.7 }]}>
                <Text style={{ color: palette.muted, fontSize: 12, fontWeight: "800" }}>{t("إلغاء", "Cancel")}</Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </Modal>
        <Modal visible={cloudPanel} transparent animationType="fade" onRequestClose={closeCloudPanel}>
          <KeyboardAvoidingView style={{ flex: 1, backgroundColor: palette.canvas }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, padding: 20, paddingTop: Math.max(24, insets.top), paddingBottom: Math.max(35, insets.bottom), alignItems: "center", justifyContent: "center" }}>
          <View style={backupStyles.shell}>
            <View style={backupStyles.heading}>
              <View style={backupStyles.glyph}><Icon name="cloud-sync" size={24} color={palette.cyan} /></View>
              <Text style={backupStyles.title}>{t("مزامنة الحساب والنسخ الاحتياطية", "Account sync and backups")}</Text>
              <Text style={backupStyles.account}>{snapshotScope}</Text>
            </View>
            <Text style={backupStyles.status}>{cloudState === "session" ? t("الجلسة انتهت. سجّل دخول بنفس الإيميل. بياناتك لسه على التليفون.", "Your session ended. Sign in with the same email. Your data is still on this device.") : cloudState === "conflict" ? t("النسخة السحابية اتغيرت؛ بيانات تليفونك زي ما هي وما اترفعتش.", "The cloud copy changed. Your device copy was kept and was not uploaded.") : cloudState === "synced" ? t("بياناتك اترفعت للحساب.", "Your data is synced to your account.") : cloudState === "syncing" ? t("جاري رفع التغييرات…", "Uploading changes…") : cloudState === "error" ? t("تعذّر رفع التغييرات. بيانات التليفون محفوظة. جرّب تاني.", "Could not upload changes. Device data is kept. Try again.") : t("في بيانات لسه ما اترفعتش للحساب.", "Some data has not been uploaded to your account yet.")}</Text>
            {cloudState === "conflict" ? (
              <View style={{ gap: 8, width: "100%" }}>
                <Text style={[styles.cardCaption, { textAlign: "center" }]}>{t("النسخة السحابية اتغيّرت من جهاز تاني. اختار أنهي نسخة تكمل بيها — النسختين بيتحفظوا محليًا قبل أي استبدال.", "The cloud copy changed on another device. Pick which copy to continue with — both are saved on this device before anything is replaced.")}</Text>
                <ActionButton label={t("خلّي نسخة التليفون هي الأساس", "Keep this device’s copy")} icon="phone-android" tone="cyan" disabled={cloudBusy || cloudRenewing} onPress={() => { void resolveConflictWithDevice(); }} />
                <ActionButton label={t("استخدم النسخة السحابية", "Use the cloud copy")} icon="cloud-done" tone="ghost" disabled={cloudBusy || cloudRenewing} onPress={() => { void resolveConflictWithCloud(); }} />
              </View>
            ) : null}
            <ActionButton label={manualBackup === "working" ? t("جاري حفظ النسخة…", "Saving backup…") : t("نسخة احتياطية الآن", "Back up now")} icon="cloud-upload" tone="cyan" disabled={manualBackup === "working" || cloudBusy || cloudRenewing} onPress={requestManualBackup} />
            {manualBackup === "done" && <Text accessibilityLiveRegion="polite" style={[styles.cardCaption, { color: palette.cyan }]}>{t("النسخة الاحتياطية اتحفظت.", "Backup saved.")}</Text>}
            {manualBackup === "recent" && <Text accessibilityLiveRegion="polite" style={[styles.cardCaption, { color: palette.cyan }]}>{t("آخر نسخة من أقل من دقيقة. مفيش تغييرات جديدة.", "Last backup was less than a minute ago. No new changes.")}</Text>}
            {manualBackup === "error" && <Text accessibilityRole="alert" style={[styles.cardCaption, { textAlign: "center" }]}>{t("النسخة الجديدة ما اتحفظتش. بيانات التليفون محفوظة.", "The new backup was not saved. Device data is kept.")}</Text>}
            <ActionButton label={t("تصدير نسخة محلية (JSON)", "Export local backup (JSON)")} icon="save-alt" onPress={() => {
              const snapshot = baseline.current;
              if (snapshot?.scope === snapshotScope) void exportAccountData({ schemaVersion: 1, exportedAt: new Date().toISOString(), data: snapshot.snapshot }).catch(() => setCloudPanelError("export"));
            }} />
            <ActionButton label={t("استيراد نسخة محلية (JSON)", "Import local backup (JSON)")} icon="file-upload" tone="ghost" disabled={cloudBusy || importStatus === "reading"} onPress={() => { void chooseImport(); }} />
            {Platform.OS === "web" && <input ref={importWebInput} type="file" accept=".json,application/json" aria-label={t("ملف النسخة المحلية", "Local backup file")} style={{ display: "none" }} onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (!file) return;
              setImportStatus("reading");
              if (file.size > 4_000_000) { setImportStatus("invalid"); return; }
              void file.text().then(showImportPreview).catch(() => { if (currentScope.current === snapshotScope) setImportStatus("invalid"); });
            }} />}
            {importStatus === "reading" && <Text style={backupStyles.status}>{t("جاري تجهيز الملف…", "Preparing the file…")}</Text>}
            {importStatus === "invalid" && <Text accessibilityRole="alert" style={backupStyles.status}>{t("الملف ما اتفتحش. اختار نسخة JSON من OMNI LIFE أقل من 4 ميجابايت. ما اتغيرش أي شيء.", "Choose an OMNI LIFE JSON backup under 4 MB. Nothing was changed.")}</Text>}
            {importStatus === "done" && <Text accessibilityLiveRegion="polite" style={backupStyles.status}>{t("البيانات الجديدة اتضافت، والسجلات الموجودة زي ما هي.", "New records were added. Existing records were kept.")}</Text>}
            {importStatus === "nothing" && <Text style={backupStyles.status}>{t("الملف مفيهوش سجلات جديدة.", "There are no new records in this file.")}</Text>}
            {importPreview && <View style={backupStyles.card}>
              <Text style={backupStyles.title}>{t("معاينة الاستيراد", "Import preview")}</Text>
              <Text style={backupStyles.status}>{t(`${formatBackupNumber(importPreview.counts.tasks)} مهام · ${formatBackupNumber(importPreview.counts.habits)} عادات · ${formatBackupNumber(importPreview.counts.subscriptions)} بنود مالية`, `${importPreview.counts.tasks} tasks · ${importPreview.counts.habits} habits · ${importPreview.counts.subscriptions} money entries`)}</Text>
              <Text style={backupStyles.status}>{t(`${formatBackupNumber(importPreview.total)} سجل جديد. الموجود عندك مش هيتبدّل.`, `${importPreview.total} new records. Existing records won’t be replaced.`)}</Text>
              <ActionButton label={t("إضافة البيانات الجديدة", "Add new records")} icon="check" disabled={importStatus === "reading"} onPress={() => { void confirmImport(); }} />
              <ActionButton label={t("إلغاء الاستيراد", "Cancel import")} icon="close" tone="ghost" onPress={() => { setImportReview(null); setImportStatus("idle"); }} />
            </View>}
            {hasRestoreUndo && <ActionButton label={t("تراجع عن آخر استرجاع", "Undo last restore")} icon="undo" tone="ghost" disabled={cloudBusy || manualBackup === "working"} onPress={() => { void undoCloudRestore(); }} />}
            {cloudRestoreBlocked && <Text accessibilityRole="alert" style={backupStyles.status}>{t("الاسترجاع اتوقف لحماية التغييرات اللي لسه على التليفون. استنى المزامنة أو صدّر نسخة محلية الأول.", "Restore stopped to protect changes on this device. Wait for sync or export a local copy first.")}</Text>}
            {cloudPanelError ? <Text accessibilityRole="alert" style={styles.cardCaption}>{cloudPanelError === "renew" ? t("تعذّر تجديد الجلسة. اتأكد من كلمة السر والإنترنت وحاول تاني. بيانات التليفون ما اتغيرتش.", "Could not renew the session. Check your password and connection. Your device data was not changed.") : cloudPanelError === "restore" ? t("تعذّر استرجاع النسخة. ما تعملش استرجاع تاني قبل مراجعة حالة المزامنة.", "Could not restore the backup. Check your sync status before trying again.") : cloudPanelError === "conflict-device" ? t("تعذّر رفع نسخة التليفون. بياناتك زي ما هي على الجهاز — جرّب تاني.", "Could not upload the device copy. Your data is unchanged on this device — try again.") : cloudPanelError === "conflict-cloud" ? t("تعذّر استخدام النسخة السحابية. بيانات التليفون زي ما هي.", "Could not use the cloud copy. Your device data is unchanged.") : t("تعذّر تصدير الملف المحلي. حاول تاني.", "Could not export the local file. Try again.")}</Text> : null}
            {backupList.status === "loading" && <Text accessibilityLiveRegion="polite" style={styles.cardCaption}>{t("جاري تحميل النسخ…", "Loading backups…")}</Text>}
            {backupList.status === "error" && <>
              <Text accessibilityRole="alert" style={[styles.cardCaption, { textAlign: "center" }]}>{backupList.issue === "session" ? t("السيرفر ما قبلش جلسة الدخول. بيانات تليفونك لسه محفوظة.", "The server did not accept your sign-in. Your device data is still saved.") : backupList.issue === "timeout" ? t("سيرفر النسخ اتأخر في الرد. حاول تاني.", "The backup server took too long to respond. Try again.") : backupList.issue === "network" ? t("تعذّر الاتصال بسيرفر النسخ. اتأكد من الإنترنت.", "Could not connect to the backup server. Check your internet connection.") : backupList.issue === "response" ? t("ردّ سيرفر النسخ ما اتقراش. حاول تاني.", "Could not read the backup server response. Try again.") : t("خدمة النسخ مش متاحة دلوقتي. حاول تاني بعد شوية.", "The backup service is unavailable. Try again shortly.")}</Text>
              <ActionButton label={t("إعادة تحميل النسخ", "Retry loading backups")} icon="refresh" onPress={() => { setBackupListRetry((value) => value + 1); setCloudRetry((value) => value + 1); }} />
            </>}
            {(cloudState === "session" || (backupList.status === "error" && backupList.issue === "session")) && manualProfile && !cloudReauthOpen && <ActionButton label={t("سجّل دخول بنفس الإيميل", "Sign in with the same email")} icon="lock-outline" onPress={() => setCloudReauthOpen(true)} />}
            {cloudReauthOpen && <>
              <TextInput accessibilityLabel={t("كلمة سر نفس الحساب", "Password for the same account")} placeholder={t("كلمة سر نفس الحساب", "Password for the same account")} placeholderTextColor={palette.muted} value={cloudPin} onChangeText={setCloudPin} editable={!cloudRenewing} secureTextEntry autoCapitalize="none" autoCorrect={false} style={[styles.composerInput, { maxWidth: 340, textAlign: isArabic ? "right" : "left" }]} onSubmitEditing={() => { void renewCloudSession(); }} />
              {cloudRenewing ? <ActivityIndicator color={palette.cyan} /> : <ActionButton label={t("تأكيد وتجديد الدخول", "Confirm and renew sign-in")} icon="check" onPress={() => { void renewCloudSession(); }} />}
            </>}
            {latestBackup ? <View style={backupStyles.card}>
              <View style={[backupStyles.cardLine, isArabic && backupStyles.rtl]}>
                <View style={{ flex: 1, gap: 5, alignItems: isArabic ? "flex-end" : "flex-start" }}>
                  <Text style={backupStyles.kicker}>{selectedBackup?.id === latestBackup.id ? t("أحدث نسخة", "Latest backup") : t("النسخة المختارة", "Selected backup")}</Text>
                  <Text style={backupStyles.date}>{backupDate(selectedBackup ?? latestBackup)}</Text>
                  <Text style={backupStyles.meta}>{backupTime(selectedBackup ?? latestBackup)}{backupSize(selectedBackup ?? latestBackup)}</Text>
                </View>
                <ActionButton label={t("استرجاع", "Restore")} icon="restore" compact={true} disabled={cloudBusy || manualBackup === "working"} onPress={() => { if (selectedBackup) confirmCloudRestore(selectedBackup); }} />
              </View>
              {backupRows.length > 1 && <>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: backupHistoryOpen }} style={[backupStyles.historyToggle, isArabic && backupStyles.rtl]} onPress={() => { if (backupHistoryOpen) setSelectedBackupId(null); setBackupHistoryOpen(!backupHistoryOpen); }}>
                  <Text style={backupStyles.historyLabel}>{t(`كل النسخ (${formatBackupNumber(backupRows.length)})`, `All backups (${formatBackupNumber(backupRows.length)})`)}</Text><Icon name={backupHistoryOpen ? "expand-less" : "expand-more"} size={21} color={palette.cyan} />
                </Pressable>
                {backupHistoryOpen && <View accessibilityRole="radiogroup" style={{ gap: 3 }}>
                  {backupRows.map((row) => <Pressable key={row.id} accessibilityRole="radio" accessibilityState={{ checked: selectedBackup?.id === row.id }} style={[backupStyles.historyRow, isArabic && backupStyles.rtl, selectedBackup?.id === row.id && backupStyles.selected]} onPress={() => setSelectedBackupId(row.id)}>
                    <Icon name={selectedBackup?.id === row.id ? "radio-button-checked" : "radio-button-unchecked"} size={17} color={selectedBackup?.id === row.id ? palette.cyan : palette.muted} />
                    <Text style={backupStyles.historyDate}>{backupDate(row)} · {backupTime(row)}{backupSize(row)}</Text>
                  </Pressable>)}
                </View>}
              </>}
            </View> : backupList.status === "ready" ? <View style={backupStyles.card}><Text style={backupStyles.status}>{t("مفيش نسخ سابقة لسه", "No previous backups yet")}</Text></View> : null}
            <ActionButton label={t("إغلاق", "Close")} icon="close" tone="ghost" onPress={closeCloudPanel} />
          </View>
          </ScrollView>
          </KeyboardAvoidingView>
        </Modal>
        <Modal visible={editingTransactionId !== null} transparent animationType="slide" onRequestClose={() => setEditingTransactionId(null)}>
          <View style={styles.editSheetBackdrop}>
            <View style={styles.editSheet}>
              <View style={styles.editSheetHead}>
                <Icon name="edit" size={19} color={palette.cyan} />
                <Text style={styles.editSheetTitle}>{t("تعديل المعاملة", "Edit transaction")}</Text>
                <Pressable onPress={() => setEditingTransactionId(null)} accessibilityRole="button" accessibilityLabel={t("إغلاق", "Close")} style={styles.editSheetClose}><Icon name="close" size={18} color={palette.muted} /></Pressable>
              </View>
              <ScrollView contentContainerStyle={styles.editSheetBody} keyboardShouldPersistTaps="handled">
                <Text style={styles.editFieldLabel}>{t("المبلغ (ج.م)", "Amount (EGP)")}</Text>
                <TextInput value={transactionDraft.amount} onChangeText={(value) => setTransactionDraft((draft) => ({ ...draft, amount: value }))} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={palette.muted} style={styles.editInput} />
                <Text style={styles.editFieldLabel}>{t("الوصف", "Description")}</Text>
                <TextInput value={transactionDraft.title} onChangeText={(value) => setTransactionDraft((draft) => ({ ...draft, title: value }))} placeholder={t("مثال: قهوة", "e.g. Coffee")} placeholderTextColor={palette.muted} style={styles.editInput} />
                <Text style={styles.editFieldLabel}>{t("التصنيف", "Category")}</Text>
                <TextInput value={transactionDraft.category} onChangeText={(value) => setTransactionDraft((draft) => ({ ...draft, category: value }))} placeholder={t("طعام، مواصلات…", "Food, transport…")} placeholderTextColor={palette.muted} style={styles.editInput} />
                <Text style={styles.editFieldLabel}>{t("التاريخ", "Date")}</Text>
                <TextInput value={transactionDraft.date} onChangeText={(value) => setTransactionDraft((draft) => ({ ...draft, date: value }))} placeholder="YYYY-MM-DD" placeholderTextColor={palette.muted} style={styles.editInput} />
                <Text style={styles.editFieldLabel}>{t("النوع", "Type")}</Text>
                <View style={styles.editRow}>
                  {([["expense", t("مصروف", "Expense")], ["income", t("دخل", "Income")]] as const).map(([value, label]) => <Pressable key={value} onPress={() => setTransactionDraft((draft) => ({ ...draft, direction: value }))} style={[styles.editChip, transactionDraft.direction === value && styles.editChipOn]}><Text style={[styles.editChipText, transactionDraft.direction === value && styles.editChipTextOn]}>{label}</Text></Pressable>)}
                </View>
                <Pressable onPress={saveTransactionDraft} accessibilityRole="button" accessibilityLabel={t("حفظ التعديلات", "Save changes")} style={styles.editSave}><Text style={styles.editSaveText}>{t("حفظ التعديلات", "Save changes")}</Text></Pressable>
              </ScrollView>
            </View>
          </View>
        </Modal>
        <Modal visible={editingContactId !== null} transparent animationType="slide" onRequestClose={() => setEditingContactId(null)}>
          <View style={styles.editSheetBackdrop}>
            <View style={styles.editSheet}>
              <View style={styles.editSheetHead}>
                <Icon name="edit" size={19} color={palette.cyan} />
                <Text style={styles.editSheetTitle}>{t("تعديل بيانات الشخص", "Edit contact")}</Text>
                <Pressable onPress={() => setEditingContactId(null)} accessibilityRole="button" accessibilityLabel={t("إغلاق", "Close")} style={styles.editSheetClose}><Icon name="close" size={18} color={palette.muted} /></Pressable>
              </View>
              <ScrollView contentContainerStyle={styles.editSheetBody} keyboardShouldPersistTaps="handled">
                <Text style={styles.editFieldLabel}>{t("الاسم", "Name")}</Text>
                <TextInput value={contactDraft.name} onChangeText={(value) => setContactDraft((draft) => ({ ...draft, name: value }))} placeholder={t("اسم الشخص", "Contact name")} placeholderTextColor={palette.muted} style={styles.editInput} />
                <Text style={styles.editFieldLabel}>{t("التليفون", "Phone")}</Text>
                <TextInput value={contactDraft.phone} onChangeText={(value) => setContactDraft((draft) => ({ ...draft, phone: value }))} keyboardType="phone-pad" placeholder="+20…" placeholderTextColor={palette.muted} style={styles.editInput} />
                <Text style={styles.editFieldLabel}>{t("العلاقة", "Relationship")}</Text>
                <TextInput value={contactDraft.relation} onChangeText={(value) => setContactDraft((draft) => ({ ...draft, relation: value }))} placeholder={t("صديق، أخ، زميل…", "Friend, brother, colleague…")} placeholderTextColor={palette.muted} style={styles.editInput} />
                <Text style={styles.editFieldLabel}>{t("ملاحظة", "Note")}</Text>
                <TextInput value={contactDraft.note} onChangeText={(value) => setContactDraft((draft) => ({ ...draft, note: value }))} multiline placeholder={t("حاجة تحب تفتكرها عنه", "Something to remember")} placeholderTextColor={palette.muted} style={[styles.editInput, { minHeight: 76, textAlignVertical: "top", paddingTop: 10 }]} />
                <Pressable onPress={saveContactDraft} accessibilityRole="button" accessibilityLabel={t("حفظ التعديلات", "Save changes")} style={styles.editSave}><Text style={styles.editSaveText}>{t("حفظ التعديلات", "Save changes")}</Text></Pressable>
              </ScrollView>
            </View>
          </View>
        </Modal>
        <TaskHabitEditor mode={plannerMode} isArabic={isArabic} isPremium={hasPlanningPremium} reminderTier={reminderTier} onClose={() => { setPlannerMode(null); setSubtaskParentId(null); setEditingTaskId(null); setEditingHabitId(null); }} onCreateTask={createPlannedTask} onCreateHabit={createPlannedHabit} onCaptureTaskLocation={captureTaskLocation} initialTask={editingTask ? { title: editingTask.title, detail: editingTask.detail, dueAt: editingTask.scheduledAt ?? new Date(Date.now() + 3600000).toISOString(), priority: normalizeTaskPriority(editingTask.priority), repeat: editingTask.repeat, reminderOffsets: editingTask.reminderOffsets?.length ? editingTask.reminderOffsets : ["at_time"], estimatedPomodoros: editingTask.estimatedPomodoros ?? 1, project: editingTask.project, tags: editingTask.tags, ifThenPlan: editingTask.ifThenPlan, location: editingTask.location } : null} initialHabit={editingHabit ? { title: editingHabit.title, detail: editingHabit.detail, frequency: editingHabit.frequency, reminderTimes: editingHabit.reminderTimes, ifThenPlan: editingHabit.ifThenPlan } : null} />
        <BulkCaptureReview drafts={bulkDrafts} isArabic={isArabic} onClose={() => setBulkDrafts(null)} onConfirm={(items) => { createQuickTasks(items, t("من الإضافة السريعة", "From quick add")); setBulkDrafts(null); }} />
        <RecurringFinanceEditor visible={recurringFinanceEditorVisible} isArabic={isArabic} initialDraft={editingRecurringDraft} onClose={() => { setRecurringFinanceEditorVisible(false); setEditingRecurringEntryId(null); }} onSave={createRecurringFinance} />
        <ContactReminderEditor visible={reminderEditorContact !== null} isArabic={isArabic} contactName={reminderEditorContact?.name ?? ""} initialReminder={reminderEditorContact?.reminder} onClose={() => setContactReminderEditorId(null)} onSave={(draft: ContactReminderDraft) => { if (reminderEditorContact) { void saveContactRelationshipReminder(reminderEditorContact.id, draft); setContactReminderEditorId(null); } }} />
        <EveningBrainDumpModal visible={brainDumpVisible} isArabic={isArabic} onClose={() => setBrainDumpVisible(false)} onSave={saveBrainDump} />
        <HintsTour visible={hintsOpen} isArabic={isArabic} onDone={closeHints} />
        <EnergyImpactFeedback visible={energyFeedbackTaskId !== null} isArabic={isArabic} onSelect={recordEnergyImpact} onDismiss={() => setEnergyFeedbackTaskId(null)} />
        <GoalEditorSheet
          visible={goalSheetOpen}
          t={t}
          goal={goalEditingId ? projects.find((project) => project.id === goalEditingId) ?? null : null}
          habits={habits.map((habit) => ({ id: habit.id, title: habit.title }))}
          year={currentGoalYear}
          coachAvailable={goalCoachAvailability.available}
          autoCoach={goalCoachMode}
          onClose={() => { setGoalSheetOpen(false); setGoalEditingId(null); setGoalCoachMode(null); }}
          onSave={saveGoalDraft}
          onCreateHabits={createHabitsFromCoach}
        />
        <ZeroGuiltRecoveryModal visible={recoveryTaskId !== null || recoveryHabitId !== null} isArabic={isArabic} taskTitle={tasks.find((task) => task.id === recoveryTaskId)?.title ?? habits.find((habit) => habit.id === recoveryHabitId)?.title ?? ""} onRecover={applyFlexibleRecovery} onDismiss={() => { markRecoveryHandled(recoveryTaskId ?? recoveryHabitId); setRecoveryTaskId(null); setRecoveryHabitId(null); }} />
        {toast ? <View style={[styles.toast, isSmallPhone && compactShellStyles.toast]}><Icon name="check-circle" size={17} color={palette.emerald} /><Text style={styles.toastText}>{toast}</Text></View> : null}

        <Modal transparent visible={composer !== null} animationType="fade" onRequestClose={() => setComposer(null)}>
          <Pressable style={[styles.modalBackdrop, isSmallPhone && compactShellStyles.modalBackdrop]} onPress={() => setComposer(null)}>
            <Pressable style={[styles.composerCard, isSmallPhone && compactShellStyles.composerCard]} onPress={() => undefined}>
              <View style={styles.composerGlyph}><Icon name={composer === "task" ? "task-alt" : composer === "habit" ? "local-fire-department" : composer === "idea" ? "lightbulb" : composer === "contact" ? "person-add" : composer === "category" ? "sell" : "receipt-long"} size={23} color={palette.cyan} /></View>
              <Text style={styles.composerTitle}>{composer === "task" ? t("مهمة جديدة", "New task") : composer === "habit" ? t("عادة جديدة", "New habit") : composer === "idea" ? t("فكرة جديدة", "New idea") : composer === "contact" ? t("جهة اتصال جديدة", "New contact") : composer === "category" ? t("تصحيح تصنيف المعاملة", "Correct transaction category") : t("مصروف يومي جديد", "New daily expense")}</Text>
              <Text style={styles.composerSub}>{composer === "expense" ? t("ابدأ بالمبلغ فقط. اسم المصروف اختياري ويمكن اختياره لاحقًا.", "Start with the amount only. The expense name is optional and can be refined later.") : composer === "category" ? t("اكتب التصنيف المناسب، مثل طعام ومشروبات أو مواصلات أو فواتير.", "Enter a suitable category, such as Food & drinks, Transport, or Bills.") : t("اكتب الفكرة كما خطرت لك؛ التفاصيل دائمًا اختيارية.", "Write the idea as it arrives; details are always optional.")}</Text>
              {composer === "expense" ? <TextInput value={expenseAmount} onChangeText={setExpenseAmount} autoFocus placeholder={t("المبلغ بالجنيه المصري", "Amount in EGP")} placeholderTextColor={palette.muted} style={styles.composerInput} keyboardType="decimal-pad" textAlign={isArabic ? "right" : "left"} returnKeyType="done" onSubmitEditing={submitComposer} /> : null}
              {composer === "expense" ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void (async () => {
                      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync().catch(() => null);
                      if (permission && !permission.granted) {
                        setToast(t("محتاج إذن الصور عشان تعلّق الفاتورة.", "Photo permission is needed to attach a receipt."));
                        return;
                      }
                      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.7, allowsMultipleSelection: false }).catch(() => null);
                      const uri = picked && !picked.canceled ? picked.assets?.[0]?.uri ?? null : null;
                      if (uri) setReceiptUri(uri);
                    })();
                  }}
                  style={({ pressed }) => [{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: 12, borderWidth: 1, borderColor: receiptUri ? "rgba(45,212,191,0.5)" : "rgba(255,255,255,0.14)", backgroundColor: receiptUri ? "rgba(45,212,191,0.12)" : "transparent", paddingVertical: 10, marginTop: 8 }, pressed && { opacity: 0.8 }]}
                >
                  <MaterialIcons name={receiptUri ? "check-circle" : "photo-camera"} size={16} color={receiptUri ? palette.cyan : palette.muted} />
                  <Text style={{ color: receiptUri ? palette.cyan : palette.muted, fontSize: 12, fontWeight: "800" }}>
                    {receiptUri ? t("الفاتورة اتعلقت", "Receipt attached") : t("علّق صورة الفاتورة", "Attach a receipt")}
                  </Text>
                </Pressable>
              ) : null}
              <TextInput value={draft} onChangeText={setDraft} autoFocus={composer !== "expense"} placeholder={composer === "category" ? t("التصنيف", "Category") : composer === "expense" ? t("اسم المصروف اختياري: قهوة، مواصلات…", "Optional name: coffee, transport…") : t("اكتب هنا…", "Type here…")} placeholderTextColor={palette.muted} style={styles.composerInput} textAlign={isArabic ? "right" : "left"} returnKeyType="done" onSubmitEditing={submitComposer} />
              {composer === "expense" ? <View style={expenseComposerStyles.categories}>{(isArabic ? [{ key: "expense" as const, label: "مصروف" }, { key: "income" as const, label: "دخل" }] : [{ key: "expense" as const, label: "Expense" }, { key: "income" as const, label: "Income" }]).map((chip) => <Pressable key={chip.key} onPress={() => setExpenseDirection(chip.key)} style={({ pressed }) => [expenseComposerStyles.category, expenseDirection === chip.key && expenseComposerStyles.categoryActive, pressed && styles.pressed]}><Text style={[expenseComposerStyles.categoryText, expenseDirection === chip.key && expenseComposerStyles.categoryTextActive]}>{chip.label}</Text></Pressable>)}</View> : null}
              {composer === "expense" ? <><View style={expenseComposerStyles.categories}>{[...(isArabic ? ["مصروف يومي", "طعام", "مواصلات", "فواتير", "تسوق"] : ["Daily expense", "Food", "Transport", "Bills", "Shopping"]), ...customCategories].map((category) => <Pressable key={category} onLongPress={() => customCategories.includes(category) ? persistCustomCategories(removeCustomCategory(customCategories, category)) : undefined} onPress={() => setExpenseCategory(category)} style={({ pressed }) => [expenseComposerStyles.category, expenseCategory === category && expenseComposerStyles.categoryActive, pressed && styles.pressed]}><Text style={[expenseComposerStyles.categoryText, expenseCategory === category && expenseComposerStyles.categoryTextActive]}>{category}</Text></Pressable>)}<Pressable onPress={() => setNewCategoryOpen((value) => !value)} style={({ pressed }) => [expenseComposerStyles.category, pressed && styles.pressed]}><Text style={expenseComposerStyles.categoryText}>{t("+ تصنيف", "+ Category")}</Text></Pressable></View>{newCategoryOpen ? <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 8, marginTop: 8 }}><TextInput value={newCategoryName} onChangeText={setNewCategoryName} placeholder={t("اسم التصنيف", "Category name")} placeholderTextColor={palette.muted} style={[styles.composerInput, { flex: 1, marginTop: 0 }]} textAlign="right" /><ActionButton label={t("إضافة", "Add")} icon="add" tone="cyan" compact onPress={() => { const next = addCustomCategory(customCategories, newCategoryName); persistCustomCategories(next); if (next.length !== customCategories.length) setExpenseCategory(newCategoryName.trim()); setNewCategoryName(""); setNewCategoryOpen(false); }} /></View> : null}</> : null}
              <View style={styles.composerActions}>
                <ActionButton label={t("إلغاء", "Cancel")} icon="close" tone="ghost" onPress={() => setComposer(null)} compact />
                <ActionButton label={composer === "category" ? t("حفظ التصنيف", "Save category") : composer === "expense" ? (expenseDirection === "income" ? t("حفظ الدخل", "Save income") : t("حفظ المصروف", "Save expense")) : t("حفظ سريع", "Quick save")} icon={composer === "category" ? "check" : composer === "expense" ? "receipt-long" : "add"} tone="emerald" onPress={submitComposer} compact />
              </View>
            </Pressable>
          </Pressable>
        </Modal>
        <Modal transparent visible={taskToSchedule !== null} animationType="fade" onRequestClose={() => setTaskToSchedule(null)}>
          <Pressable style={styles.modalBackdrop} onPress={() => setTaskToSchedule(null)}>
            <Pressable style={taskScheduleStyles.card} onPress={() => undefined}>
              <View style={styles.composerGlyph}><Icon name="event" size={23} color={palette.cyan} /></View>
              <Text style={styles.composerTitle}>{t("تحديد موعد المهمة", "Schedule task")}</Text>
              <Text style={styles.composerSub}>{t("اختر التاريخ من التقويم والوقت من قرص الساعة.", "Choose the date from the calendar and time from the clock.")}</Text>
              <NativeDateTimePicker label={t("التاريخ", "Date")} value={taskScheduledAt} mode="date" onChange={setTaskScheduledAt} minimumDate={new Date()} isArabic={isArabic} />
              <NativeDateTimePicker label={t("الوقت", "Time")} value={taskScheduledAt} mode="time" onChange={setTaskScheduledAt} isArabic={isArabic} />
              <View style={styles.composerActions}>
                <ActionButton label={t("إلغاء", "Cancel")} icon="close" tone="ghost" onPress={() => setTaskToSchedule(null)} compact />
                <ActionButton label={t("حفظ الموعد", "Save schedule")} icon="event-available" tone="emerald" onPress={confirmTaskSchedule} compact />
              </View>
            </Pressable>
          </Pressable>
        </Modal>
      </View>
    </ScreenContainer>
          <SharingView
            visible={sharingOpen}
            isArabic={isArabic}
            myEmail={snapshotScope}
            myIdentity={shareIdentityFor(shareUserId)}
            onClose={() => setSharingOpen(false)}
            onCreate={async (input) => (await shareService.create(shareUserId, input)) as never}
            onList={async () => (await shareService.list(shareUserId)) as never}
            onRespond={async (input) => (await shareService.respond(shareUserId, input)) as never}
            /* القوايم المشتركة جاهزة في التطبيق، لكن جداولها على السيرفر لسه ما اتنفذتش —
               فبنعرضها بس لما الخدمة تبقى جاهزة، عشان محدش يشوف شاشة بتفشل. */
          />
          <InstallmentsView
            visible={installmentsOpen}
            isArabic={isArabic}
            onClose={() => setInstallmentsOpen(false)}
            onRecordExpense={(entry) => {
              setSubs((current) => [{ id: `inst-exp-${Date.now()}`, title: entry.title, amount: entry.amount, category: entry.category, wasteful: false, kind: "daily_expense", recordedAt: new Date().toISOString(), source: "manual", transactionDirection: "expense" }, ...current]);
              setToast(t("اتسجل القسط كمصروف في الفلوس.", "The installment was recorded as an expense."));
            }}
          />
          <MonthCompareView visible={monthCompareOpen} isArabic={isArabic} onClose={() => setMonthCompareOpen(false)} current={monthEntries(subs, new Date(), 0)} previous={monthEntries(subs, new Date(), -1)} />
          {/* الشاشتين دول بيتعملوا بس لما حد يفتحهم، عشان أول فتح للتطبيق يبقى أخف ومفيهوش أي كود بنكي. */}
          {bankSettingsOpen ? <BankTrackingSettingsView visible isArabic={isArabic} trackingEnabled={smsTrackerEnabled} onToggleTracking={(value) => setSmsTrackerEnabled(value)} onClose={() => setBankSettingsOpen(false)} /> : null}
          {autoCapturedOpen ? <AutoCapturedView visible isArabic={isArabic} entries={subs} onClose={() => setAutoCapturedOpen(false)} onCorrect={correctCapturedCategory} onOpenSettings={() => setBankSettingsOpen(true)} /> : null}
          <AdhkarView visible={adhkarOpen} isArabic={isArabic} onClose={() => setAdhkarOpen(false)} />
          <WeeklyReviewTextView visible={weeklyVoiceOpen} isArabic={isArabic} onClose={() => setWeeklyVoiceOpen(false)} input={weeklyVoiceInput} />
          <Modal visible={Boolean(noteHabitId)} transparent animationType="fade" onRequestClose={() => setNoteHabitId(null)}>
            <Pressable style={{ flex: 1, backgroundColor: "rgba(3,10,18,0.75)", justifyContent: "center", padding: 22 }} onPress={() => setNoteHabitId(null)}>
              <Pressable style={{ backgroundColor: palette.card, borderRadius: 20, borderWidth: 1, borderColor: palette.border, padding: 16, gap: 12 }} onPress={() => undefined}>
                <Text style={{ color: palette.ink, fontSize: 16, fontWeight: "900", textAlign: "right" }}>{t("ملاحظة على العادة", "Note on the habit")}</Text>
                <TextInput value={noteDraft} onChangeText={setNoteDraft} placeholder={t("مثال: صليت في المسجد", "For example: prayed at the mosque")} placeholderTextColor={palette.muted} style={[styles.composerInput, { textAlign: "right" }]} maxLength={80} autoFocus />
                <View style={{ flexDirection: "row-reverse", gap: 8 }}>
                  <ActionButton label={t("حفظ", "Save")} icon="check" tone="emerald" compact onPress={saveHabitNote} />
                  <ActionButton label={t("إلغاء", "Cancel")} icon="close" tone="ghost" compact onPress={() => setNoteHabitId(null)} />
                </View>
              </Pressable>
            </Pressable>
          </Modal>
          <Modal visible={templatesOpen} transparent animationType="fade" onRequestClose={() => setTemplatesOpen(false)}>
            <Pressable style={{ flex: 1, backgroundColor: "rgba(3,10,18,0.78)", justifyContent: "flex-end" }} onPress={() => setTemplatesOpen(false)}>
              <Pressable style={{ backgroundColor: palette.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: palette.border, padding: 16, gap: 12, maxHeight: "86%" }} onPress={() => undefined}>
                <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 8 }}>
                  <Icon name="auto-awesome" size={20} color={palette.cyan} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: palette.ink, fontSize: 16, fontWeight: "900", textAlign: "right" }}>{t("عادات جاهزة", "Ready-made habits")}</Text>
                    <Text style={{ color: palette.muted, fontSize: 10, textAlign: "right", marginTop: 2 }}>{t("دوس على اللي يناسبك وهيتضاف على طول — من غير كتابة.", "Tap what fits and it is added instantly, no typing.")}</Text>
                  </View>
                  <Pressable onPress={() => setTemplatesOpen(false)} accessibilityRole="button" accessibilityLabel={t("إغلاق", "Close")} style={({ pressed }) => [styles.smallIcon, pressed && styles.pressed]}><Icon name="close" size={18} color={palette.muted} /></Pressable>
                </View>
                <View style={{ flexDirection: "row-reverse", gap: 7 }}>
                  {HABIT_TEMPLATE_GROUPS.map((group) => <Pressable key={group.id} onPress={() => setTemplateGroup(group.id)} style={({ pressed }) => [{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 11, borderWidth: 1, borderColor: templateGroup === group.id ? palette.cyan : "rgba(255,255,255,0.12)", backgroundColor: templateGroup === group.id ? "rgba(45,212,191,0.14)" : "transparent" }, pressed && styles.pressed]}><Text style={{ color: templateGroup === group.id ? palette.cyan : palette.muted, fontSize: 12, fontWeight: "800" }}>{isArabic ? group.ar : group.en}</Text></Pressable>)}
                </View>
                <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 8, paddingBottom: 8 }} showsVerticalScrollIndicator={false}>
                  {templatesForGroup(templateGroup).map((template) => {
                    const added = habits.some((habit) => habit.title.trim() === template.title.trim());
                    return <Pressable key={template.id} onPress={() => addHabitFromTemplate(template)} accessibilityRole="button" accessibilityLabel={template.title} style={({ pressed }) => [{ flexDirection: "row-reverse", alignItems: "center", gap: 12, padding: 11, borderRadius: 13, borderWidth: 1, borderColor: added ? "rgba(94,234,212,0.5)" : palette.border, backgroundColor: added ? "rgba(45,212,191,0.10)" : "rgba(255,255,255,0.03)" }, pressed && styles.pressed]}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: palette.ink, fontSize: 12, fontWeight: "900", textAlign: "right" }}>{template.title}</Text>
                        <Text style={{ color: palette.muted, fontSize: 10, textAlign: "right", marginTop: 2 }}>{template.detail}</Text>
                      </View>
                      <Icon name={added ? "check-circle" : "add-circle-outline"} size={22} color={added ? palette.emerald : palette.cyan} />
                    </Pressable>;
                  })}
                </ScrollView>
                <Pressable onPress={() => { setTemplatesOpen(false); setPlannerMode("habit"); }} accessibilityRole="button" accessibilityLabel={t("أضف عادة مخصصة", "Add a custom habit")} style={({ pressed }) => [{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)" }, pressed && styles.pressed]}><Icon name="edit" size={16} color={palette.muted} /><Text style={{ color: palette.muted, fontSize: 12, fontWeight: "800" }}>{t("أضف عادة مخصصة", "Add a custom habit")}</Text></Pressable>
              </Pressable>
            </Pressable>
          </Modal>
          <TrashView visible={trashOpen} isArabic={isArabic} onClose={() => setTrashOpen(false)} items={trash} onRestore={restoreFromTrash} />
          <TaskCalendarView visible={taskCalendarOpen} isArabic={isArabic} onClose={() => setTaskCalendarOpen(false)} tasks={tasks.map((task) => ({ id: task.id, title: task.title, done: task.done, scheduledAt: task.scheduledAt ?? null }))} />
          <CalendarSyncView visible={calendarSyncOpen} isArabic={isArabic} onClose={() => setCalendarSyncOpen(false)} tasks={tasks.map((task) => ({ id: task.id, title: task.title, done: task.done, scheduledAt: task.scheduledAt ?? null }))} plans={installmentSyncPlans} />
      </TextScaleProvider>
    </DirectionProvider>
  );
}

function WeeklyReportView({ t, report, preview, persona, onPersonaChange, loading, onOpenVoice }: { t: (ar: string, en: string) => string; report: { score: number; summary: string; metrics: string; persona: "gentle" | "strict" } | null; preview: ReturnType<typeof buildWeeklyReport>; persona: WeeklyPersona; onPersonaChange: (persona: WeeklyPersona) => void; loading: boolean; onOpenVoice?: () => void }) {
  const metrics = report ? (() => { try { return JSON.parse(report.metrics) as ReturnType<typeof buildWeeklyReport>; } catch { return preview; } })() : preview;
  const summary = report?.summary ?? preview.summary;
  const score = report?.score ?? preview.score;
  const recharge = metrics.energyRecharge ?? 0;
  const balanced = metrics.energyBalanced ?? 0;
  const drain = metrics.energyDrain ?? 0;
  const energyTotal = recharge + balanced + drain;
  const energyRows = [
    { key: "recharge", icon: "bolt", label: t("شحنت طاقتي", "Recharged"), value: recharge, color: palette.emerald },
    { key: "balanced", icon: "self-improvement", label: t("متوازن", "Balanced"), value: balanced, color: palette.cyan },
    { key: "drain", icon: "coffee", label: t("استنزفت طاقتي", "Drained"), value: drain, color: palette.coral },
  ];
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.listContent}>
    <ScreenTitle title={t("مراجعتك الأسبوعية", "Weekly retrospective")} subtitle={t("ملخص هادئ وواضح لما أنجزته وما يحتاج انتباهك.", "A calm, clear summary of progress and what needs attention.")} />
    <View style={weeklyReportStyles.hero}><View><Text style={weeklyReportStyles.eyebrow}>{t("درجة الأسبوع", "Weekly score")}</Text><Text style={weeklyReportStyles.score}>{score}<Text style={weeklyReportStyles.scoreSuffix}>/100</Text></Text></View><View style={weeklyReportStyles.scoreRing}><Icon name="auto-awesome" size={25} color={palette.purple} /></View></View>
    {onOpenVoice ? <Pressable onPress={onOpenVoice} accessibilityRole="button" accessibilityLabel={t("اقرا مراجعة الأسبوع", "Read the weekly review")} hitSlop={12} style={({ pressed }) => [weeklyReportStyles.summary, { flexDirection: "row-reverse", alignItems: "center", gap: 10, minHeight: 56 }, pressed && styles.pressed]}><Icon name="description" size={20} color={palette.cyan} /><View style={{ flex: 1 }}><Text style={weeklyReportStyles.summaryText}>{t("اقرا مراجعة الأسبوع", "Read the weekly review")}</Text><Text style={weeklyReportStyles.footnote}>{t("أرقام الأسبوع مكتوبة وواضحة.", "Your week, written out clearly.")}</Text></View></Pressable> : null}
    <View style={weeklyReportStyles.personaRow}>{(["gentle", "strict"] as const).map((item) => <Pressable key={item} onPress={() => onPersonaChange(item)} style={({ pressed }) => [weeklyReportStyles.persona, persona === item && weeklyReportStyles.personaActive, pressed && styles.pressed]}><Icon name={item === "gentle" ? "self-improvement" : "bolt"} size={16} color={persona === item ? palette.canvas : palette.purple} /><Text style={[weeklyReportStyles.personaText, persona === item && { color: palette.canvas }]}>{item === "gentle" ? t("مرشد رحيم", "Gentle coach") : t("مرشد صارم", "Strict coach")}</Text></Pressable>)}</View>
    <View style={weeklyReportStyles.summary}><Icon name="psychology" size={21} color={palette.cyan} /><Text style={weeklyReportStyles.summaryText}>{loading ? t("جارٍ تحميل تقريرك…", "Loading your report…") : summary}</Text></View>
    <View style={weeklyReportStyles.metricGrid}>{[["task-alt", t("المهام المنجزة", "Tasks done"), metrics.completedTasks], ["local-fire-department", t("الالتزام بالعادات", "Habit consistency"), `${metrics.habitRate}%`], ["account-balance-wallet", t("مصروفات الأسبوع", "Weekly spending"), t(`${Number(metrics.expensesEgp ?? 0).toLocaleString("ar-EG-u-nu-latn")} ج.م`, `${Number(metrics.expensesEgp ?? 0).toLocaleString("en-US")} EGP`)], ["star", t("نقاط الخبرة", "Total XP"), `${metrics.xpEarned}`]].map(([icon, label, value]) => <View key={String(label)} style={weeklyReportStyles.metric}><Icon name={String(icon)} size={18} color={palette.emerald} /><Text style={weeklyReportStyles.metricValue}>{String(value)}</Text><Text style={weeklyReportStyles.metricLabel}>{String(label)}</Text></View>)}</View>
    <View style={energyMatrixStyles.card}><View style={energyMatrixStyles.head}><View style={energyMatrixStyles.icon}><Icon name="battery-charging-full" size={19} color={palette.amber} /></View><View style={{ flex: 1 }}><Text style={energyMatrixStyles.title}>{t("مصفوفة الطاقة", "Energy matrix")}</Text><Text style={energyMatrixStyles.subtitle}>{t("كيف أثّرت المهام الكبيرة على طاقتك هذا الأسبوع.", "How major tasks affected your energy this week.")}</Text></View></View>{energyRows.map((row) => <View key={row.key} style={energyMatrixStyles.row}><View style={energyMatrixStyles.labelRow}><View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}><Icon name={row.icon} size={14} color={row.color} /><Text style={energyMatrixStyles.label}>{row.label}</Text></View><Text style={[energyMatrixStyles.value, { color: row.color }]}>{row.value}</Text></View><View style={energyMatrixStyles.track}><View style={[energyMatrixStyles.fill, { backgroundColor: row.color, width: `${energyTotal ? Math.max(4, Math.round((row.value / energyTotal) * 100)) : 4}%` }]} /></View></View>)}</View>
    <Text style={weeklyReportStyles.footnote}>{t("يُنشأ التقرير تلقائيًا كل ليلة جمعة الساعة 9:00 مساءً ويصل تنبيه عند جاهزيته.", "The report is generated every Friday at 9:00 PM, with a notification when it is ready.")}</Text>
  </ScrollView>;
}

function TinyStat({ label, value, color }: { label: string; value: string; color: string }) {
  return <View style={styles.tinyStat}><Text style={styles.tinyLabel}>{label}</Text><Text style={[styles.tinyValue, { color }]}>{value}</Text></View>;
}



function ltrText(value: string) {
  return `\u2066${value}\u2069`;
}

function QuickSummary({ t, stats, actions }: { t: (ar: string, en: string) => string; stats: { label: string; value: string; color?: string }[]; actions: { label: string; icon: keyof typeof MaterialIcons.glyphMap; onPress: () => void }[] }) {
  const allZero = stats.length > 0 && stats.every((stat) => !/[1-9١-٩]/.test(stat.value));
  return (
    <View style={styles.quickSummaryCard}>
      <Text style={styles.quickSummaryTitle}>{t("ملخص سريع", "Quick summary")}</Text>
      {allZero ? <Text style={styles.quickSummaryEmpty}>{t("لسه في أول الطريق — خطوة واحدة النهاردة أحسن من خطة كاملة بكرة.", "You are just starting: one small step today beats a perfect plan tomorrow.")}</Text> : null}
      {allZero ? null : <View style={[styles.quickSummaryStats, { flexDirection: "row-reverse" }]}>
        {stats.map((stat) => (
          <View key={stat.label} style={styles.quickSummaryStat}>
            <Text style={[styles.quickSummaryValue, stat.color ? { color: stat.color } : null]}>{stat.value}</Text>
            <Text style={styles.quickSummaryLabel}>{stat.label}</Text>
          </View>
        ))}
      </View>}
      <View style={styles.quickSummaryActions}>
        {actions.map((action) => (
          <Pressable key={action.label} onPress={action.onPress} style={({ pressed }) => [styles.quickSummaryAction, pressed && styles.pressed]}>
            <MaterialIcons name={action.icon} size={16} color={palette.cyan} />
            <Text style={styles.quickSummaryActionText}>{action.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function TasksView({ t, tasks, filter, setFilter, onEditTask, onAddSubtask, onToggleCollapse, onMoveSubtask, generatingTaskId, onToggle, onBreak, onApplyFallback, onToggleStep, onReschedule, onDelete, onAdd, onOpenTunnel, onStartFocus, calendar, onAddToCalendar, onOpenCalendar, trackingTaskId, liveSeconds, onToggleTaskTimer }: { t: (ar: string, en: string) => string; tasks: Task[]; calendar: { status: CalendarAccess | "idle"; events: DeviceCalendarEvent[]; loading: boolean; onConnect: () => void }; onAddToCalendar: (id: string) => void; filter: string; setFilter: (filter: string) => void; generatingTaskId: string | null; onToggle: (id: string) => void; onBreak: (id: string) => void; onApplyFallback: (id: string) => void; onToggleStep: (taskId: string, stepId: string) => void; onReschedule: (id: string) => void; onDelete: (id: string) => void; onAdd: () => void; onOpenTunnel: () => void; onStartFocus: (id: string) => void; onOpenCalendar: () => void; trackingTaskId: string | null; liveSeconds: number; onToggleTaskTimer: (id: string) => void; onEditTask: (id: string) => void; onAddSubtask: (parentId: string) => void; onToggleCollapse: (parentId: string) => void; onMoveSubtask: (parentId: string, id: string, direction: -1 | 1) => void }) {
  // القايمة بتعرض المهام الكبيرة بس؛ الصغار بيظهروا تحت أبوهم.
  const topLevelTasks = useMemo(() => tasks.filter((task) => !task.parentId), [tasks]);
  const filtered = useMemo(() => sortTasksByPriority(filterLifeTasks(topLevelTasks, filter)), [topLevelTasks, filter]);
  const pending = topLevelTasks.filter((task) => !task.done).length;
  const filters = [["all", t("الكل", "All")], ["pending", t("قيد التنفيذ", "Pending")], ["high", t("طاقة عالية", "High energy")], ["low", t("طاقة خفيفة", "Low energy")], ["done", t("المكتملة", "Done")]];
  return <FlatList data={filtered} keyExtractor={(item) => item.id} contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false} ListHeaderComponent={<>
    <ScreenTitle title={t("المهام", "Tasks")} subtitle={t(`${pending} مهام متبقية · ${topLevelTasks.length - pending} منجزة`, `${pending} pending · ${topLevelTasks.length - pending} complete`)} action={<Pressable onPress={onAdd} accessibilityRole="button" accessibilityLabel={t("أضف مهمة", "Add a task")} style={({ pressed }) => [styles.fab, pressed && styles.pressed]}><Icon name="add" size={23} color={palette.canvas} /></Pressable>} />
    <Pressable onPress={onOpenCalendar} accessibilityRole="button" accessibilityLabel={t("كالندر المهام", "Task calendar")} style={({ pressed }) => [{ flexDirection: "row-reverse", alignItems: "center", gap: 12, backgroundColor: palette.card, borderWidth: 1, borderColor: "rgba(45,212,191,0.28)", borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12 }, pressed && styles.pressed]}>
      <Icon name="calendar-month" size={19} color={palette.cyan} />
      <View style={{ flex: 1 }}>
        <Text style={styles.taskTitle}>{t("كالندر المهام", "Task calendar")}</Text>
        <Text style={styles.taskDetail}>{t("شهر كامل، واضغط اليوم تشوف مهامه", "A whole month; tap a day for its tasks")}</Text>
      </View>
      <Icon name="chevron-left" size={18} color={palette.muted} />
    </Pressable>
    <CalendarTodayCard calendar={calendar} t={t} />
    <Pressable onPress={onOpenTunnel} style={({ pressed }) => [behaviorStyles.tunnelEntry, pressed && styles.pressed]}><View style={behaviorStyles.tunnelEntryIcon}><Icon name="center-focus-strong" size={20} color={palette.cyan} /></View><View style={{ flex: 1 }}><Text style={behaviorStyles.tunnelEntryTitle}>{t("وضع الرؤية النفقية", "Tunnel Vision mode")}</Text><Text style={behaviorStyles.tunnelEntryCopy}>{t("مهمة واحدة فقط، بلا قائمة ولا تشتيت.", "One task only, with no list and no distraction.")}</Text></View><Icon name="arrow-back" size={18} color={palette.cyan} /></Pressable>
    <View style={styles.schedulerCard}><View style={styles.schedulerHead}><Icon name="bolt" color={palette.emerald} size={20} /><Text style={styles.schedulerTitle}>{t("مجدول الطاقة الحيوية", "Energy-aware task balancer")}</Text><Switch value onValueChange={() => undefined} trackColor={{ false: palette.track, true: "#235E51" }} thumbColor={palette.emerald} /></View><Text style={styles.cardCaption}>{t("طاقة عالية: المهمة الاستراتيجية تظهر أولًا، والمهام الخفيفة تنتظر الوقت الأقل نشاطًا.", "High energy: strategic work rises first, light tasks wait for a lower-energy window.")}</Text></View>
    <View style={[styles.filterRow, { flexWrap: "wrap", flexDirection: t("ar", "en") === "ar" ? "row-reverse" : "row" }]}>{filters.map(([key, label]) => <Pressable key={key} onPress={() => setFilter(key)} style={({ pressed }) => [styles.filterChip, filter === key && styles.filterChipActive, pressed && styles.pressed]}><Text style={[styles.filterText, filter === key && styles.filterTextActive]}>{label}</Text></Pressable>)}</View>
  </>} renderItem={({ item }) => <TaskCard task={item} t={t} subtasks={tasks.filter((child) => child.parentId === item.id)} onAddSubtask={onAddSubtask} onToggleCollapse={onToggleCollapse} onMoveSubtask={onMoveSubtask} isGenerating={generatingTaskId === item.id} onToggle={onToggle} onBreak={onBreak} onApplyFallback={onApplyFallback} onToggleStep={onToggleStep} onReschedule={onReschedule} onDelete={onDelete} onStartFocus={onStartFocus} onAddToCalendar={onAddToCalendar} liveSeconds={liveSeconds} isTracking={trackingTaskId === item.id} onToggleTimer={onToggleTaskTimer} onEdit={onEditTask} />} ListEmptyComponent={<View style={styles.emptyState}><Icon name="task-alt" size={40} color={palette.muted} /><Text style={styles.emptyTitle}>{t("لا توجد مهام هنا", "No tasks here")}</Text><Text style={styles.cardCaption}>{t("جرّب فلترًا مختلفًا أو أضف مهمة جديدة.", "Try another filter or add a task.")}</Text><ActionButton label={t("أضف مهمة", "Add a task")} icon="add-task" tone="cyan" compact onPress={onAdd} /></View>} ListFooterComponent={<QuickSummary t={t} stats={[{ label: t("متبقية", "pending"), value: `${pending}`, color: palette.cyan }, { label: t("منجزة", "done"), value: `${topLevelTasks.filter((task) => task.done).length}`, color: palette.emerald }, { label: t("مؤجلة", "rescheduled"), value: `${tasks.filter((task) => task.reschedules > 0).length}`, color: palette.amber }]} actions={[{ label: t("مهمة جديدة", "New task"), icon: "add-task", onPress: onAdd }, { label: t("وضع التركيز", "Focus mode"), icon: "center-focus-strong", onPress: onOpenTunnel }]} />} />;
}

function TaskCard({ task, t, subtasks, onAddSubtask, onToggleCollapse, onMoveSubtask, isGenerating, onToggle, onBreak, onApplyFallback, onToggleStep, onReschedule, onDelete, onStartFocus, onAddToCalendar, liveSeconds, isTracking, onToggleTimer, onEdit }: { task: Task; t: (ar: string, en: string) => string; subtasks?: Task[]; onEdit?: (id: string) => void; onAddSubtask?: (parentId: string) => void; onToggleCollapse?: (parentId: string) => void; onMoveSubtask?: (parentId: string, id: string, direction: -1 | 1) => void; isGenerating: boolean; onToggle: (id: string) => void; onBreak: (id: string) => void; onApplyFallback: (id: string) => void; onToggleStep: (taskId: string, stepId: string) => void; onReschedule: (id: string) => void; onDelete: (id: string) => void; onStartFocus: (id: string) => void; onAddToCalendar: (id: string) => void; liveSeconds: number; isTracking: boolean; onToggleTimer: (id: string) => void }) {
  const energyColor = task.energy === "high" ? palette.coral : task.energy === "low" ? palette.cyan : palette.amber;
  const energyLabel = task.energy === "high" ? t("طاقة عالية", "High energy") : task.energy === "low" ? t("طاقة خفيفة", "Low energy") : t("طاقة متوسطة", "Medium energy");
  const priorityMeta = TASK_PRIORITY_META[normalizeTaskPriority(task.priority)];
  // «متوسط» لوحدها كانت جنب شريحة الطاقة «طاقة متوسطة» فتبان تكرار؛ بنوضّح إن دي أولوية.
  // «متوسط» لوحدها كانت جنب شريحة الطاقة «طاقة متوسطة» فتبان تكرار؛ بنوضّح إن دي أولوية بصيغة المؤنث.
  const priorityTagAr = normalizeTaskPriority(task.priority) === "urgent" ? "أولوية عاجلة" : normalizeTaskPriority(task.priority) === "high" ? "أولوية مهمة" : normalizeTaskPriority(task.priority) === "low" ? "أولوية عادية" : "أولوية متوسطة";
  const priorityLabel = t(priorityTagAr, `${priorityMeta.labelEn} priority`);
  const repeatLabel = describeTaskRepeat(task.repeat, true);
  const scheduledLabel = task.scheduledAt ? (() => {
    const when = new Date(task.scheduledAt);
    const day = when.toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric" });
    const month = when.toLocaleDateString("ar-EG-u-nu-latn", { month: "long" });
    const time = when.toLocaleTimeString("ar-EG-u-nu-latn", { hour: "numeric", minute: "2-digit" });
    return `${day} ${month} · ${time}`;
  })() : null;
  const reminderLabel = task.reminderOffsets?.length ? task.reminderOffsets.map((offset) => TASK_REMINDER_OPTIONS.find((option) => option.id === offset)?.labelAr).filter(Boolean).join(" · ") : null;
  return <View style={[styles.taskCard, task.done && styles.taskDone]}><View style={styles.taskTop}><Pressable onPress={() => onToggle(task.id)} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: task.done }} accessibilityLabel={task.title} accessibilityHint={t("علّم المهمة كمنجزة أو أرجعها", "Mark the task done or reopen it")} style={({ pressed }) => [styles.checkBox, task.done && styles.checkBoxDone, pressed && styles.pressed]}><Icon name={task.done ? "check" : ""} size={17} color={palette.canvas} /></Pressable><Pressable onLongPress={() => onToggle(task.id)} delayLongPress={350} accessibilityRole="button" accessibilityLabel={task.title} accessibilityHint={t("اضغط مطولًا لتعليم المهمة كمنجزة", "Long press to mark the task done")} style={styles.taskBody}><Text style={[styles.taskTitle, task.done && styles.strike]}>{task.title}</Text>{task.detail ? <Text style={styles.taskDetail}>{task.detail}</Text> : task.project ? <Text style={[styles.taskDetail, { color: palette.purple, fontWeight: "800" }]}>{task.project}</Text> : null}{task.tags?.length ? <Text style={[styles.taskDetail, { color: palette.cyan }]}>{task.tags.map((tag) => `#${tag}`).join(" · ")}</Text> : null}{scheduledLabel ? <Text style={styles.taskDetail} numberOfLines={1}>{t(`⏰ ${scheduledLabel}`, `⏰ ${scheduledLabel}`)}</Text> : null}{reminderLabel ? <Text style={[styles.taskDetail, { color: palette.cyan }]}>{t(`تذكير: ${reminderLabel}`, `Reminders: ${reminderLabel}`)}</Text> : null}{task.repeat && repeatLabel ? <Text style={[styles.taskDetail, { color: palette.purple }]}>{t(`يتكرر: ${repeatLabel}`, `Repeats: ${repeatLabel}`)}</Text> : null}<Text style={[styles.taskDetail, { color: (task.completedPomodoros ?? 0) > 0 ? palette.emerald : palette.muted, fontWeight: "800" }]}>🍅 {Math.min(task.completedPomodoros ?? 0, task.estimatedPomodoros ?? 1)}/{task.estimatedPomodoros ?? 1} {t("جلسات مكتملة", "sessions complete")}</Text></Pressable><Tag label={priorityLabel} color={priorityMeta.color} /><Tag label={energyLabel} color={energyColor} /></View>
    {task.ifThenPlan && !task.done ? <View style={behaviorStyles.fallbackCard}><Icon name="shield" size={15} color={palette.amber} /><Text style={behaviorStyles.fallbackCopy}>{t(`إذا ${task.ifThenPlan.ifCondition}، ${task.ifThenPlan.thenAction}`, `If ${task.ifThenPlan.ifCondition}, ${task.ifThenPlan.thenAction}`)}</Text></View> : null}
    {task.steps && !task.done ? <View style={styles.microCard}><View style={styles.microHead}><Icon name="bolt" size={16} color={palette.cyan} /><Text style={styles.microTitle}>{t("خطوات كسر التسويف", "Friction-breaker steps")}</Text></View>{isGenerating ? <View style={frictionLoadingStyles.container}><ActivityIndicator size="small" color={palette.cyan} /><Text style={frictionLoadingStyles.text}>{t("الذكاء الاصطناعي يخصص الخطوات لهذه المهمة…", "AI is tailoring these steps to this task…")}</Text></View> : null}{task.steps.map((step) => <Pressable key={step.id} onPress={() => onToggleStep(task.id, step.id)} style={({ pressed }) => [styles.microStep, pressed && styles.pressed]}><Icon name={step.done ? "check-circle" : "radio-button-unchecked"} size={17} color={step.done ? palette.emerald : palette.muted} /><Text style={[styles.microCopy, step.done && styles.strike]}>{step.title}</Text></Pressable>)}</View> : null}
        {(() => {
      const kids = subtasks ?? [];
      const doneKids = kids.filter((kid) => kid.done).length;
      const pct = kids.length ? Math.round((doneKids / kids.length) * 100) : 0;
      const open = !task.collapsed;
      return (
        <View style={styles.subtaskWrap}>
          {kids.length ? (
            <View style={styles.subtaskHead}>
              <Pressable onPress={() => onToggleCollapse?.(task.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t(open ? "اقفل المهام الفرعية" : "افتح المهام الفرعية", open ? "Collapse subtasks" : "Expand subtasks")}>
                <Icon name={open ? "expand-less" : "expand-more"} size={20} color={palette.muted} />
              </Pressable>
              <View style={styles.subtaskBarTrack}>
                <View style={[styles.subtaskBarFill, { width: `${pct}%` }]} />
              </View>
              <Text style={styles.subtaskProgress}>{task.done ? t("خلصت", "Done") : t(`${doneKids} من ${kids.length} · ${pct}%`, `${doneKids} of ${kids.length} · ${pct}%`)}</Text>
            </View>
          ) : null}
          {kids.length && !open ? null : (
            <View>
              {kids.map((kid, index) => (
                <View key={kid.id} style={styles.subtaskRow}>
                  <Pressable onPress={() => onToggle(kid.id)} hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked: kid.done }} accessibilityLabel={kid.title} style={[styles.subtaskCheck, kid.done && styles.subtaskCheckDone]}>
                    {kid.done ? <Icon name="check" size={12} color={palette.canvas} /> : null}
                  </Pressable>
                  <View style={{ flex: 1 }}>
                    <Pressable onPress={() => onEdit?.(kid.id)} accessibilityRole="button" accessibilityLabel={t("تعديل المهمة الفرعية", "Edit subtask")}><Text style={[styles.subtaskTitle, kid.done && styles.strike]}>{kid.title}</Text></Pressable>
                    {kid.detail ? <Text style={styles.taskDetail} numberOfLines={1}>{kid.detail}</Text> : null}
                  </View>
                  <View style={styles.subtaskOrder}>
                    <Pressable onPress={() => onMoveSubtask?.(task.id, kid.id, -1)} disabled={index === 0} hitSlop={6} accessibilityRole="button" accessibilityLabel={t("اطلع", "Move up")} style={index === 0 ? { opacity: 0.25 } : undefined}>
                      <Icon name="keyboard-arrow-up" size={16} color={palette.muted} />
                    </Pressable>
                    <Pressable onPress={() => onMoveSubtask?.(task.id, kid.id, 1)} disabled={index === kids.length - 1} hitSlop={6} accessibilityRole="button" accessibilityLabel={t("انزل", "Move down")} style={index === kids.length - 1 ? { opacity: 0.25 } : undefined}>
                      <Icon name="keyboard-arrow-down" size={16} color={palette.muted} />
                    </Pressable>
                  </View>
                </View>
              ))}
              <Pressable onPress={() => onAddSubtask?.(task.id)} accessibilityRole="button" accessibilityLabel={t("أضف مهمة فرعية", "Add a subtask")} style={({ pressed }) => [styles.subtaskAdd, pressed && styles.pressed]}>
                <Icon name="add" size={15} color={palette.cyan} />
                <Text style={styles.subtaskAddText}>{t("أضف مهمة فرعية", "Add a subtask")}</Text>
              </Pressable>
            </View>
          )}
        </View>
      );
    })()}
    <View style={styles.taskActions}>{!task.done ? <ActionButton label={t("ابدأ بومودورو", "Start Pomodoro")} icon="timer" tone="cyan" onPress={() => onStartFocus(task.id)} compact /> : <View />}{!task.done && !task.steps ? <ActionButton label={t("فكّك التسويف", "Break friction")} icon="auto-awesome" onPress={() => onBreak(task.id)} compact /> : null}{task.ifThenPlan && !task.done ? <ActionButton label={t("نفّذ البديل", "Use fallback")} icon="shield" tone="emerald" onPress={() => onApplyFallback(task.id)} compact /> : null}{task.reschedules ? <Tag label={t(`مؤجلة ${task.reschedules}×`, `rescheduled ${task.reschedules}×`)} color={palette.amber} /> : null}<View style={styles.taskIcons}>{task.done ? null : <Pressable onPress={() => onToggleTimer(task.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={isTracking ? t("إيقاف مؤقت الوقت", "Stop the timer") : t("ابدأ تتبع الوقت", "Start tracking time")} style={({ pressed }) => [{ flexDirection: "row-reverse", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 9, borderWidth: 1, borderColor: isTracking ? "rgba(94,234,212,0.6)" : "rgba(255,255,255,0.12)", backgroundColor: isTracking ? "rgba(45,212,191,0.16)" : "transparent" }, pressed && styles.pressed]}><Icon name={isTracking ? "stop" : "play-arrow"} size={15} color={isTracking ? palette.emerald : palette.muted} /><Text style={{ color: isTracking ? palette.emerald : palette.muted, fontSize: 10, fontWeight: "900" }}>{formatTrackedTime((task.timeSpentSeconds ?? 0) + (isTracking ? liveSeconds : 0))}</Text></Pressable>}{task.scheduledAt ? <Pressable onPress={() => onAddToCalendar(task.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("أضف للتقويم", "Add to calendar")} style={({ pressed }) => [styles.smallIcon, pressed && styles.pressed]}><Icon name="event-available" size={18} color={palette.cyan} /></Pressable> : null}<Pressable onPress={() => onReschedule(task.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("تأجيل المهمة", "Reschedule task")} style={({ pressed }) => [styles.smallIcon, pressed && styles.pressed]}><Icon name="update" size={18} color={palette.amber} /></Pressable><Pressable onPress={() => onEdit?.(task.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("تعديل المهمة", "Edit task")} style={({ pressed }) => [styles.smallIcon, pressed && styles.pressed]}><Icon name="edit" size={18} color={palette.purple} /></Pressable><Pressable onPress={() => onDelete(task.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("حذف المهمة", "Delete task")} style={({ pressed }) => [styles.smallIcon, pressed && styles.pressed]}><Icon name="delete-outline" size={18} color={palette.coral} /></Pressable></View></View>
  </View>;
}

function FinanceSectionNav({ t, onOpenWealth, onOpenAsk, onOpenReport, onOpenInstallments, onOpenMonthCompare }: { t: (ar: string, en: string) => string; onOpenWealth: () => void; onOpenAsk: () => void; onOpenReport: () => void; onOpenInstallments?: () => void; onOpenMonthCompare?: () => void }) {
  const items = [
    { key: "wealth", icon: "savings" as const, label: t("الثروة والأهداف", "Wealth & goals"), onPress: onOpenWealth },
    { key: "ask", icon: "query-stats" as const, label: t("اسأل عن فلوسك", "Ask about money"), onPress: onOpenAsk },
    { key: "report", icon: "insights" as const, label: t("التقرير الشهري", "Monthly report"), onPress: onOpenReport },
    { key: "installments", icon: "credit-card" as const, label: t("الأقساط", "Installments"), onPress: onOpenInstallments },
    { key: "compare", icon: "compare-arrows" as const, label: t("مقارنة الشهور", "Compare months"), onPress: onOpenMonthCompare },
  ].filter((item) => Boolean(item.onPress));
  const compare = items.find((item) => item.key === "compare");
  const grid = items.filter((item) => item.key !== "compare");
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 9 }}>
      <TileGrid items={grid.map((item, index) => ({ id: item.key, label: item.label, icon: item.icon, color: [palette.cyan, palette.amber, palette.purple, palette.emerald][index % 4], onPress: item.onPress ?? (() => undefined) }))} />
      {compare ? (
        <View style={{ borderWidth: 1, borderColor: palette.border, backgroundColor: palette.card, borderRadius: 16, overflow: "hidden" }}>
          <CompactRow first icon={compare.icon} color={palette.emerald} title={compare.label} note={t("شوف صرف كل شهر جنب اللي قبله وتفرق إيه اللي زاد", "See each month next to the one before and what changed")} onPress={compare.onPress} />
        </View>
      ) : null}
    </View>
  );
}

function CalendarTodayCard({ calendar, t }: { calendar: { status: CalendarAccess | "idle"; events: DeviceCalendarEvent[]; loading: boolean; onConnect: () => void }; t: (ar: string, en: string) => string }) {
  const time = (value: string) => new Date(value).toLocaleTimeString("ar-EG-u-nu-latn", { hour: "2-digit", minute: "2-digit" });
  return <View style={styles.calendarCard}>
    <View style={styles.calendarHead}>
      <Icon name="event" size={19} color={palette.cyan} />
      <View style={{ flex: 1 }}>
        <Text style={styles.schedulerTitle}>{t("مواعيد النهاردة من تقويم تليفونك", "Today's events from your phone calendar")}</Text>
        <Text style={styles.cardCaption}>{calendar.status === "granted" ? t(`${calendar.events.length} موعد مرتبط بالتقويم.`, `${calendar.events.length} events linked to the calendar.`) : t("مش مقروء لحد ما توافق. الإذن بيتطلب لما تضغط الزرار بس.", "Not read until you agree. Permission is asked only when you tap the button.")}</Text>
      </View>
      {calendar.status === "granted" ? null : <ActionButton label={calendar.loading ? t("جارٍ الربط…", "Linking…") : t("اربط التقويم", "Link calendar")} icon="event-available" tone="cyan" compact onPress={calendar.onConnect} />}
    </View>
    {calendar.status === "granted" ? (calendar.events.length ? calendar.events.slice(0, 4).map((event) => <View key={event.id} style={styles.calendarRow}><Text style={styles.calendarTime}>{event.allDay ? t("طوال اليوم", "All day") : time(event.startsAt)}</Text><Text style={styles.calendarTitle} numberOfLines={1}>{event.title}</Text></View>) : <Text style={styles.cardCaption}>{t("مفيش مواعيد مسجلة في تقويم التليفون النهاردة.", "No events in your phone calendar today.")}</Text>) : null}
  </View>;
}

function HabitsView({ t, isArabic, week, todayDone, todayTotal, section, setSection, habits, habitCounts, habitNotesFor, onAddHabitNote, completionCounts, isPremium, wheel, setWheel, average, zenRunning, zenSeconds, onToggleZen, onResetZen, onComplete, onEmergency, onDelete, onEdit, onAdd, onOpenTemplates }: { t: (ar: string, en: string) => string; isArabic: boolean; week: { label: string; key: string; done: boolean; today: boolean }[]; todayDone: number; todayTotal: number; section: "streaks" | "wheel" | "zen"; setSection: (section: "streaks" | "wheel" | "zen") => void; habits: Habit[]; habitCounts: Record<string, number>; habitNotesFor: (id: string) => HabitNote[]; onAddHabitNote: (id: string) => void; completionCounts: Record<string, number>; isPremium: boolean; wheel: Record<string, number>; setWheel: (value: Record<string, number>) => void; average: number; zenRunning: boolean; zenSeconds: number; onToggleZen: () => void; onResetZen: () => void; onComplete: (id: string) => void; onEmergency: (id: string) => void; onDelete: (id: string) => void; onEdit: (id: string) => void; onAdd: () => void; onOpenTemplates: () => void }) {
  const labels = { streaks: t("السلاسل", "Streaks"), wheel: t("عجلة الحياة", "Life wheel"), zen: t("وضع Zen", "Zen mode") };
  const time = `${String(Math.floor(zenSeconds / 60)).padStart(2, "0")}:${String(zenSeconds % 60).padStart(2, "0")}`;
  if (section === "wheel") return <FlatList data={Object.entries(wheel)} keyExtractor={([key]) => key} contentContainerStyle={styles.listContent} ListHeaderComponent={<><ScreenTitle title={t("عجلة الحياة المتوازنة", "Wheel of life")} subtitle={t("اضبط البوصلة عبر ستة أبعاد أساسية.", "Tune the compass across six essential dimensions.")} /><View style={styles.wheelHero}><View><Text style={styles.cardHeading}>{t("مؤشر التوازن الشامل", "Whole-life balance")}</Text><Text style={styles.cardCaption}>{t("التقييم المحلي لمعادلة أيامك.", "A local check-in for your days.")}</Text></View><View style={styles.wheelScore}><Text style={styles.scoreNumber}>{average}%</Text></View></View></>} renderItem={({ item: [key, value] }) => <View style={styles.wheelRow}><View style={styles.wheelLabelRow}><Text style={styles.taskTitle}>{key}</Text><Text style={[styles.wheelValue, { color: palette.cyan }]}>{value}/100</Text></View><View style={styles.wheelControl}><Pressable onPress={() => setWheel({ ...wheel, [key]: Math.max(0, value - 5) })} hitSlop={8} accessibilityRole="button" accessibilityLabel={t(`تقليل ${key}`, `Decrease ${key}`)} style={styles.wheelButton}><Icon name="remove" size={17} color={palette.muted} /></Pressable><View style={{ flex: 1 }}><ProgressBar value={value} color={palette.cyan} /></View><Pressable onPress={() => setWheel({ ...wheel, [key]: Math.min(100, value + 5) })} hitSlop={8} accessibilityRole="button" accessibilityLabel={t(`زيادة ${key}`, `Increase ${key}`)} style={styles.wheelButton}><Icon name="add" size={17} color={palette.cyan} /></Pressable></View></View>} ListFooterComponent={<><HabitSectionTabs labels={labels} section={section} setSection={setSection} /><QuickSummary t={t} stats={[{ label: t("عادات نشطة", "active"), value: `${habits.length}`, color: palette.cyan }, { label: t("أطول سلسلة", "best streak"), value: `${Math.max(0, ...habits.map((habit) => habit.streak))}`, color: palette.amber }, { label: t("أيام طوارئ", "passes"), value: `${habits.filter((habit) => habit.emergency).length}`, color: palette.purple }]} actions={[{ label: t("عادة جديدة", "New habit"), icon: "add-circle-outline", onPress: onAdd }, { label: t("جلسة تركيز", "Focus session"), icon: "self-improvement", onPress: () => setSection("zen") }]} /></>} />;
  if (section === "zen") return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scrollContent}><HabitSectionTabs labels={labels} section={section} setSection={setSection} /><View style={styles.zenCard}><Tag label={t("مساحة بلا مقاطعات", "Distraction-free space")} color={palette.purple} /><Text style={[styles.screenTitle, { textAlign: "center", marginTop: 14 }]}>{t("جلسة تركيز عميق", "Deep focus session")}</Text><Text style={[styles.cardCaption, { textAlign: "center" }]}>{t("اختر مهمة واحدة واترك الباقي لوقت لاحق.", "Choose one task and release the rest for later.")}</Text><View style={[styles.zenRing, zenRunning && { borderColor: palette.cyan }]}><Text style={[styles.zenTime, zenRunning && { color: palette.cyan }]}>{time}</Text><Text style={styles.cardCaption}>{zenRunning ? t("جلسة نشطة", "Session active") : t("جاهز للانطلاق", "Ready when you are")}</Text></View><View style={styles.zenActions}><ActionButton label={zenRunning ? t("إيقاف مؤقت", "Pause") : t("بدء 25 دقيقة", "Start 25 min")} icon={zenRunning ? "pause" : "play-arrow"} onPress={onToggleZen} tone={zenRunning ? "coral" : "cyan"} /><Pressable onPress={onResetZen} style={({ pressed }) => [styles.zenReset, pressed && styles.pressed]}><Icon name="restart-alt" size={20} color={palette.muted} /></Pressable></View><Text style={styles.ambientText}>{t("الصوت المحيط: أمطار خفيفة", "Ambient: light rain")}</Text></View></ScrollView>;
  return <FlatList data={habits} keyExtractor={(item) => item.id} contentContainerStyle={styles.listContent} ListHeaderComponent={<><ScreenTitle title={t("العادات وسلاسل الالتزام", "Habits & streaks")} subtitle={t("يوم الطوارئ يحمي سلسلتك عند الحاجة.", "Emergency Pass protects a streak when needed.")} action={<Pressable onPress={onAdd} accessibilityRole="button" accessibilityLabel={t("أضف عادة", "Add a habit")} style={({ pressed }) => [styles.fab, pressed && styles.pressed]}><Icon name="add" size={23} color={palette.canvas} /></Pressable>} /><HabitTodayHero t={t} week={week} done={todayDone} total={todayTotal} /><Pressable onPress={onOpenTemplates} accessibilityRole="button" accessibilityLabel={t("عادات جاهزة", "Ready-made habits")} style={({ pressed }) => [{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 46, borderRadius: 13, borderWidth: 1, borderColor: "rgba(45,212,191,0.4)", backgroundColor: "rgba(45,212,191,0.12)", marginBottom: 8 }, pressed && styles.pressed]}><Icon name="auto-awesome" size={17} color={palette.cyan} /><Text style={{ color: palette.cyan, fontSize: 12, fontWeight: "900" }}>{t("عادات جاهزة — ضغطة واحدة", "Ready-made habits — one tap")}</Text></Pressable><HabitSectionTabs labels={labels} section={section} setSection={setSection} />{section === "streaks" ? <HabitPsychologyCard t={t} isArabic={isArabic} habits={habits} onComplete={onComplete} /> : null}{section === "streaks" ? <HabitHeatmapCard isArabic={isArabic} habits={habits.map((habit) => ({ id: habit.id, title: habit.title, reminderTimes: habit.reminderTimes }))} counts={habitCounts} isPremium={isPremium} /> : null}</>} renderItem={({ item }) => { const target = habitDailyTarget(item.reminderTimes, isPremium); const completed = completionCounts[item.id] ?? 0; const recurrence = item.frequency === "daily" ? t("يومي", "Daily") : item.frequency === "weekly" ? t("أسبوعي", "Weekly") : item.frequency === "monthly" ? t("شهري", "Monthly") : t("سنوي", "Yearly"); return <View style={styles.habitCard}><View style={styles.habitHead}><Pressable onPress={() => onComplete(item.id)} accessibilityRole="button" accessibilityLabel={t("تسجيل العادة", "Log the habit")} hitSlop={6}><View style={[yearStyles.tick, completed >= target && yearStyles.tickDone]}>{completed >= target ? <Icon name="check" size={15} color={palette.canvas} /> : null}</View></Pressable><View style={{ flex: 1 }}><Text style={styles.taskTitle}>{item.title}</Text><Text style={styles.taskDetail}>{item.detail}</Text><Text style={[styles.taskDetail, { color: palette.cyan }]}>{recurrence} · {completed}/{target} {t("اليوم", "today")}</Text>{habitNotesFor(item.id)[0] ? <Text style={[styles.taskDetail, { color: palette.purple }]} numberOfLines={1}>📝 {habitNotesFor(item.id)[0].text}</Text> : null}</View><View style={{ alignItems: "center", minWidth: 54 }}><Text style={yearStyles.streakNumber}>{item.streak}</Text><Text style={yearStyles.streakCaption}>{t("يوم متواصل", "day streak")}</Text></View></View><View style={styles.habitDotsRow}><View style={styles.habitDots}>{Array.from({ length: 7 }).map((_, index) => <View key={index} style={[styles.habitDot, index < Math.min(7, Math.max(completed, item.streak)) && styles.habitDotFilled]} />)}</View><View style={styles.habitTrack}><View style={[styles.habitFill, { width: `${Math.round((Math.min(7, item.streak) / 7) * 100)}%` }]} /></View></View><View style={styles.habitActions}><Pressable onPress={() => onEmergency(item.id)} accessibilityRole="button" accessibilityLabel={t("يوم طوارئ", "Emergency pass")} accessibilityState={{ selected: item.emergency }} style={({ pressed }) => [styles.passButton, item.emergency && styles.passButtonActive, pressed && styles.pressed]}><Icon name="shield" size={16} color={item.emergency ? palette.purple : palette.muted} /><Text style={[styles.passText, item.emergency && { color: palette.purple }]}>{item.emergency ? t("يوم طوارئ مُفعّل", "Pass active") : t("تفعيل يوم طوارئ", "Use emergency pass")}</Text></Pressable><Pressable onPress={() => onAddHabitNote(item.id)} accessibilityRole="button" accessibilityLabel={t("ملاحظة على العادة", "Note on the habit")} style={({ pressed }) => [styles.passButton, pressed && styles.pressed]}><Icon name="edit-note" size={16} color={palette.purple} /><Text style={[styles.passText, { color: palette.purple }]}>{t("ملاحظة", "Note")}</Text></Pressable><ActionButton label={completed >= target ? t("اكتملت", "Complete") : t("تسجيل مرة", "Log once")} icon="check" tone="emerald" compact onPress={() => onComplete(item.id)} /><Pressable onPress={() => onEdit(item.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("تعديل العادة", "Edit habit")} style={({ pressed }) => [styles.smallIcon, pressed && styles.pressed]}><Icon name="edit" size={18} color={palette.purple} /></Pressable><Pressable onPress={() => onDelete(item.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("حذف العادة", "Delete habit")} style={({ pressed }) => [styles.smallIcon, pressed && styles.pressed]}><Icon name="delete-outline" size={18} color={palette.coral} /></Pressable></View></View>; }} ListEmptyComponent={<View style={styles.emptyState}><Icon name="local-fire-department" size={40} color={palette.muted} /><Text style={styles.emptyTitle}>{t("لا توجد عادات بعد", "No habits yet")}</Text><Text style={styles.cardCaption}>{t("ابدأ بعادة واحدة صغيرة تكملها كل يوم.", "Start with one small habit you can finish daily.")}</Text><ActionButton label={t("أضف عادة", "Add a habit")} icon="add-circle-outline" tone="cyan" compact onPress={onAdd} /></View>}ListFooterComponent={<QuickSummary t={t} stats={[{ label: t("عادات نشطة", "active"), value: `${habits.length}`, color: palette.cyan }, { label: t("أطول سلسلة", "best streak"), value: `${Math.max(0, ...habits.map((habit) => habit.streak))}`, color: palette.amber }, { label: t("أيام طوارئ", "passes"), value: `${habits.filter((habit) => habit.emergency).length}`, color: palette.purple }]} actions={[{ label: t("عادة جديدة", "New habit"), icon: "add-circle-outline", onPress: onAdd }, { label: t("جلسة تركيز", "Focus session"), icon: "self-improvement", onPress: () => setSection("zen") }]} />} />;
}

function HabitSectionTabs({ labels, section, setSection }: { labels: Record<"streaks" | "wheel" | "zen", string>; section: "streaks" | "wheel" | "zen"; setSection: (section: "streaks" | "wheel" | "zen") => void }) {
  return <View style={styles.segmented}>{(["streaks", "wheel", "zen"] as const).map((key) => <Pressable key={key} onPress={() => setSection(key)} style={({ pressed }) => [styles.segment, section === key && styles.segmentActive, pressed && styles.pressed]}><Text style={[styles.segmentText, section === key && styles.segmentTextActive]}>{labels[key]}</Text></Pressable>)}</View>;
}

function BankSmsTrackerPanel({ t, enabled, dailyLimit, scanning, summary, onToggle, onDailyLimitChange, onScan }: { t: (ar: string, en: string) => string; enabled: boolean; dailyLimit: number; scanning: boolean; summary?: { scanned: number; imported: number; at: number } | null; onToggle: (value: boolean) => void; onDailyLimitChange: (value: number) => void; onScan: () => void }) {
  const [bigSpendLimit, setBigSpendLimit] = useState(DEFAULT_BIG_SPEND_THRESHOLD);
  useEffect(() => { void getBigSpendThreshold().then(setBigSpendLimit); }, []);
  return <View style={financeStyles.smsCard}><View style={financeStyles.smsHead}><View style={financeStyles.smsIcon}><Icon name="sms" size={19} color={palette.cyan} /></View><View style={{ flex: 1 }}><Text style={styles.taskTitle}>{t("تتبع المصروفات التلقائي عبر الرسائل البنكية", "Automatic bank SMS expense tracker")}</Text><Text style={styles.taskDetail}>{t("تحليل محلي للرسائل البنكية فقط، دون إرسال أو حذف رسائل.", "Local parsing of bank messages only; no messages are sent or deleted.")}</Text></View><Switch value={enabled} onValueChange={onToggle} trackColor={{ false: palette.track, true: "#2B9FBA" }} thumbColor={enabled ? palette.cyan : palette.muted} /></View>{enabled ? <><Text style={styles.cardCaption}>{t("حد الإنفاق اليومي", "Daily spending limit")}</Text><View style={[financeStyles.smsControls, { marginTop: 5 }]}><TextInput value={String(dailyLimit)} onChangeText={(value) => { const amount = parsePositiveEgpAmount(value); if (amount !== null) onDailyLimitChange(amount); }} keyboardType="number-pad" style={[financeStyles.smsLimitInput, { flex: 1, marginTop: 0 }]} placeholder="1000" placeholderTextColor={palette.muted} textAlign="right" /><ActionButton label={scanning ? t("جارٍ الفحص…", "Scanning…") : t("فحص الآن", "Scan now")} icon={scanning ? "hourglass-top" : "sync"} tone="cyan" compact onPress={onScan} /></View><View style={{ marginTop: 10 }}><Text style={styles.cardCaption}>{t("تنبيه المصروف الكبير (ج.م)", "Large payment alert (EGP)")}</Text><TextInput value={String(bigSpendLimit)} onChangeText={(value) => { const amount = parsePositiveEgpAmount(value); if (amount !== null) { setBigSpendLimit(amount); void setBigSpendThreshold(amount); } }} keyboardType="number-pad" style={financeStyles.smsLimitInput} placeholder="2000" placeholderTextColor={palette.muted} textAlign="right" /><Text style={financeStyles.smsPrivacy}>{t("إشعار أندرويد لما رسالة بنك تقول إنك دفعت المبلغ ده أو أكتر — بيوصل حتى لو التطبيق مقفول.", "An Android notification when a bank message shows a payment at or above this amount, even while the app is closed.")}</Text></View>{summary ? <Text style={financeStyles.smsPrivacy}>{t(`آخر فحص: قرأ ${summary.scanned} رسالة بنكية واستورد ${summary.imported} معاملة · ${new Date(summary.at).toLocaleTimeString("ar-EG-u-nu-latn", { hour: "2-digit", minute: "2-digit" })}`, `Last scan: ${summary.scanned} bank messages read, ${summary.imported} imported · ${new Date(summary.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`)}</Text> : null}<Text style={financeStyles.smsPrivacy}>{t("يتطلب نسخة Android مخصّصة وموافقة صريحة على إذن قراءة الرسائل.", "Requires a custom Android build and explicit SMS-read permission.")}</Text></> : <Text style={financeStyles.smsPrivacy}>{t("فعّل الميزة لطلب إذن Android وبدء فحص محلي للرسائل البنكية الحديثة.", "Turn this on to request Android permission and locally scan recent bank messages.")}</Text>}</View>;
}

function MonthlyCategoryReport({ t, report, money, sources }: { t: (ar: string, en: string) => string; report: ReturnType<typeof buildMonthlyCategoryReport>; money: (amount: number) => string; sources?: string }) {
  return <View style={financeStyles.reportCard}><View style={financeStyles.reportHead}><View style={{ flex: 1 }}><Text style={styles.cardHeading}>{t("تقرير مصروفات الشهر", "Monthly spending by category")}</Text><Text style={styles.cardCaption}>{t("المصروفات المسجلة في الشهر الحالي فقط.", "Only expenses recorded in the current month.")}</Text></View><Icon name="pie-chart-outline" size={22} color={palette.purple} /></View>{report.length ? report.map((item) => <View key={item.category} style={financeStyles.reportRow}><View style={{ flex: 1 }}><View style={financeStyles.reportLabelRow}><Text style={financeStyles.reportLabel}>{item.category}</Text><Text style={financeStyles.reportShare}>{item.share}%</Text></View><ProgressBar value={item.share} color={palette.purple} /></View><Text style={financeStyles.reportAmount}>{money(item.amount)}</Text></View>) : <Text style={styles.taskDetail}>{t("لا توجد مصروفات مسجلة لهذا الشهر بعد.", "No recorded expenses for this month yet.")}</Text>}{sources ? <Text style={financeStyles.reportSource}>{sources}</Text> : null}</View>;
}

function FinanceBudgetPanel({ t, report, budgets, money, onChange }: { t: (ar: string, en: string) => string; report: ReturnType<typeof buildMonthlyCategoryReport>; budgets: Record<string, number>; money: (amount: number) => string; onChange: (category: string, amount: number) => void }) {
  const [expanded, setExpanded] = useState(false);
  const defaultCategories = [t("طعام ومشروبات", "Food & drinks"), t("مواصلات", "Transport"), t("فواتير وخدمات", "Bills & utilities"), t("تسوق", "Shopping"), t("صحة", "Health"), t("تعليم", "Education"), t("ترفيه", "Entertainment"), t("سحب نقدي", "Cash withdrawal"), t("تحويلات", "Transfers"), t("أخرى", "Other")];
  const categories = [...new Set([...defaultCategories, ...report.map((item) => item.category), ...Object.keys(budgets)])];
  const statusByCategory = new Map(buildCategoryBudgetStatuses(report, budgets).map((status) => [status.category, status]));
  return <View style={financeStyles.budgetPanel}><Pressable onPress={() => setExpanded((value) => !value)} accessibilityRole="button" accessibilityState={{ expanded }} style={({ pressed }) => [financeStyles.budgetHead, pressed && styles.pressed]}><View style={{ flex: 1 }}><Text style={styles.cardHeading}>{t("ميزانيات التصنيفات", "Category budgets")}</Text><Text style={styles.cardCaption}>{expanded ? t("اضغط مرة أخرى لإخفاء قائمة الميزانيات.", "Tap again to hide category budgets.") : t("اضغط لعرض ميزانية كل تصنيف وتعديلها.", "Tap to view and edit each category budget.")}</Text></View><View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Icon name="account-balance-wallet" size={22} color={palette.cyan} /><Icon name={expanded ? "keyboard-arrow-up" : "keyboard-arrow-down"} size={20} color={palette.muted} /></View></Pressable>{expanded ? <View style={financeStyles.budgetGrid}>{categories.map((category) => { const status = statusByCategory.get(category); const exceeded = Boolean(status?.exceeded); return <View key={category} style={[financeStyles.budgetItem, exceeded && financeStyles.budgetItemExceeded]}><Text style={financeStyles.budgetCategory}>{category}</Text><TextInput value={budgets[category] ? String(budgets[category]) : ""} onChangeText={(value) => { const parsed = parsePositiveEgpAmount(value); onChange(category, value.trim() ? parsed ?? 0 : 0); }} placeholder={t("حد ج.م", "EGP limit")} placeholderTextColor={palette.muted} keyboardType="decimal-pad" style={financeStyles.budgetInput} textAlign="right" />{status?.budget ? <Text style={[financeStyles.budgetStatus, exceeded && { color: palette.coral }]}>{exceeded ? t(`تجاوزت بـ ${money(Math.abs(status.remaining))}`, `Over by ${money(Math.abs(status.remaining))}`) : t(`المتبقي ${money(status.remaining)}`, `${money(status.remaining)} left`)}</Text> : <Text style={financeStyles.budgetStatus}>{t("بدون حد", "No limit")}</Text>}</View>; })}</View> : null}</View>;
}

function FinanceCashflowV2({ t, subs, navCard, onDelete, onEditExpense, onAddExpense, onAddRecurring, onEditRecurring, onToggleRecurringReminder, onEditCategory, budgets, onBudgetChange, smsTracker, pendingCard, onClearExpenses }: { navCard?: React.ReactNode; t: (ar: string, en: string) => string; subs: Subscription[]; pendingCard?: React.ReactNode; onDelete: (id: string) => void; onEditExpense?: (id: string) => void; onAddExpense: () => void; onAddRecurring: () => void; onEditRecurring: (id: string) => void; onToggleRecurringReminder: (id: string) => void; onEditCategory: (id: string) => void; budgets: Record<string, number>; onBudgetChange: (category: string, amount: number) => void; smsTracker?: { enabled: boolean; dailyLimit: number; scanning: boolean; onToggle: (value: boolean) => void; onDailyLimitChange: (value: number) => void; onScan: () => void; summary?: { scanned: number; imported: number; at: number } | null }; onClearExpenses?: () => void }) {
  const today = new Date();
  const money = (amount: number) => t(formatMoney(amount, true), formatMoney(amount, false));
  const dailyExpenses = subs.filter((entry) => entry.kind === "daily_expense").sort((left, right) => Date.parse(right.recordedAt ?? "") - Date.parse(left.recordedAt ?? ""));
  const recurringEntries = subs.filter((entry) => entry.kind !== "daily_expense");
  // Cards and wallets read from bank messages, so the numbers on this tab come from the bank itself.
  const bankAccounts = collectBankAccounts(subs);
  const monthlyReport = buildMonthlyCategoryReport(subs.filter((entry) => entry.kind === "daily_expense"), today);
  const todayTotal = sumSpending(dailyExpenses.filter((entry) => isRecordedOnDate(entry.recordedAt, today)));
  const activeRecurringEntries = recurringEntries.filter((entry) => !entry.endsAt || new Date(entry.endsAt).getTime() >= today.getTime());
  const monthlyUpcomingTotal = activeRecurringEntries.reduce((total, entry) => total + entry.amount, 0);
  // بحث وفلترة في المعاملات، والفلتر الواحد بيورّي إجمالي اللي داخل واللي خارج للي على الشاشة.
  const [query, setQuery] = useState("");
  const [direction, setDirection] = useState<"all" | "in" | "out">("all");
  const directionChips: { key: "all" | "in" | "out"; label: string }[] = [
    { key: "all", label: t("الكل", "All") },
    { key: "in", label: t("داخل", "In") },
    { key: "out", label: t("خارج", "Out") },
  ];
  const matchesFilter = (entry: Subscription) => {
    const isIncome = entry.transactionDirection === "income";
    if (direction === "in" && !isIncome) return false;
    if (direction === "out" && isIncome) return false;
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return `${entry.title} ${entry.category ?? ""} ${entry.amount}`.toLowerCase().includes(needle);
  };
  const visibleExpenses = dailyExpenses.filter(matchesFilter);
  const visibleRecurring = recurringEntries.filter(matchesFilter);
  const visibleInTotal = visibleExpenses.filter((entry) => entry.transactionDirection === "income").reduce((total, entry) => total + entry.amount, 0);
  const visibleOutTotal = visibleExpenses.filter((entry) => entry.transactionDirection !== "income").reduce((total, entry) => total + entry.amount, 0);
  const data: ({ type: "expense"; entry: Subscription } | { type: "recurring"; entry: Subscription })[] = [...visibleExpenses.map((entry) => ({ type: "expense" as const, entry })), ...visibleRecurring.map((entry) => ({ type: "recurring" as const, entry }))];
  return <FlatList data={data} keyExtractor={(item) => `${item.type}-${item.entry.id}`} contentContainerStyle={styles.listContent}
    ListHeaderComponent={<><ScreenTitle title={t("المال", "Finance")} subtitle={t("سجّل مصروفاتك اليومية ثم صحّح تصنيفها وراجع ملخص الشهر.", "Record daily expenses, correct their categories, and review the month.")} /><WeekSpendChart t={t} expenses={subs} limit={smsTracker?.dailyLimit ?? DEFAULT_DAILY_SPENDING_LIMIT_EGP} money={money} />{navCard}{pendingCard}<View style={financeStyles.todayCard}><View style={financeStyles.todayHead}><View style={financeStyles.todayIcon}><Icon name="receipt-long" size={20} color={palette.cyan} /></View><View style={{ flex: 1 }}><Text style={styles.cardCaption}>{t("إجمالي مصروفات اليوم", "Today’s expenses")}</Text><Text style={financeStyles.todayTotal}>{money(todayTotal)}</Text></View></View><ActionButton label={t("إضافة مصروف يومي", "Add daily expense")} icon="add" tone="cyan" onPress={onAddExpense} /></View><SpendGuardianCard t={t} />{smsTracker ? <BankSmsTrackerPanel t={t} summary={smsTracker.summary} enabled={smsTracker.enabled} dailyLimit={smsTracker.dailyLimit} scanning={smsTracker.scanning} onToggle={smsTracker.onToggle} onDailyLimitChange={smsTracker.onDailyLimitChange} onScan={smsTracker.onScan} /> : null}<MonthlyCategoryReport t={t} report={monthlyReport} money={money} sources={sourceSummaryLine(summarizeSources(subs, today), t("ar", "en") === "ar")} /><FinanceBudgetPanel t={t} report={monthlyReport} budgets={budgets} money={money} onChange={onBudgetChange} /><View style={financeStyles.monthlyCard}><View><Text style={styles.cardCaption}>{t("الالتزامات النشطة هذا الشهر", "Active commitments this month")}</Text><Text style={financeStyles.monthlyTotal}>{money(monthlyUpcomingTotal)}</Text></View><View style={financeStyles.monthlyCount}><Text style={financeStyles.monthlyCountText}>{t(`${activeRecurringEntries.length} التزامات`, `${activeRecurringEntries.length} active`)}</Text></View></View><View style={financeStyles.sectionHead}><Icon name="receipt" size={18} color={palette.coral} /><Text style={styles.sectionTitle}>{t("معاملات اليوم", "Today’s transactions")}</Text><View style={{ flex: 1 }} /><Text style={financeStyles.countLabel}>{t(`${visibleExpenses.length} عملية`, `${visibleExpenses.length} entries`)}</Text>{onClearExpenses && visibleExpenses.length > 0 ? <Pressable onPress={onClearExpenses} accessibilityRole="button" accessibilityLabel={t("حذف كل المصاريف", "Delete all expenses")} style={({ pressed }) => [{ flexDirection: "row-reverse", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 9, borderWidth: 1, borderColor: "rgba(239,83,80,0.45)" }, pressed && { opacity: 0.75 }]}><Icon name="delete-sweep" size={14} color={palette.coral} /><Text style={{ color: palette.coral, fontSize: 10, fontWeight: "800" }}>{t("حذف الكل", "Delete all")}</Text></Pressable> : null}</View><View style={financeStyles.smsCard}><View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Icon name="search" size={16} color={palette.muted} /><TextInput value={query} onChangeText={setQuery} placeholder={t("دوّر على معاملة أو تصنيف", "Search a transaction or category")} placeholderTextColor={palette.muted} style={[financeStyles.smsLimitInput, { flex: 1, marginTop: 0 }]} textAlign="right" /></View><View style={[styles.filterRow, { flexDirection: "row-reverse", marginTop: 9 }]}>{directionChips.map((chip) => <Pressable key={chip.key} onPress={() => setDirection(chip.key)} style={({ pressed }) => [styles.filterChip, direction === chip.key && styles.filterChipActive, pressed && styles.pressed]}><Text style={[styles.filterText, direction === chip.key && styles.filterTextActive]}>{chip.label}</Text></Pressable>)}</View><View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 12, marginTop: 9 }}><Text style={styles.cardCaption}>{t(`داخل \u2066${visibleInTotal.toLocaleString("ar-EG-u-nu-latn")}\u2069 ج.م`, `In ${visibleInTotal.toLocaleString("en-US")} EGP`)}</Text><Text style={styles.cardCaption}>{t(`خارج \u2066${visibleOutTotal.toLocaleString("ar-EG-u-nu-latn")}\u2069 ج.م`, `Out ${visibleOutTotal.toLocaleString("en-US")} EGP`)}</Text><View style={{ flex: 1 }} /><Text style={styles.cardCaption}>{t(`${data.length} نتيجة`, `${data.length} results`)}</Text></View></View></>}
    ListEmptyComponent={<Empty text={t("لا توجد مصروفات يومية أو التزامات مسجّلة بعد.", "No daily expenses or recurring commitments recorded yet.")} />}
    ListFooterComponent={<View style={financeStyles.recurringFooter}><View style={financeStyles.sectionHead}><Icon name="autorenew" size={18} color={palette.amber} /><Text style={styles.sectionTitle}>{t("الالتزامات الدورية", "Recurring commitments")}</Text></View><Text style={styles.cardCaption}>{t("أضف الأقساط والجمعيات والاشتراكات بشكل مستقل عن مصروفاتك اليومية.", "Keep installments, savings circles, and subscriptions separate from daily expenses.")}</Text><View style={{ flexDirection: "row", gap: 8 }}><ActionButton label={t("إضافة التزام دوري", "Add recurring entry")} icon="add-card" tone="ghost" compact onPress={onAddRecurring} /><ActionButton label={t("تصدير CSV", "Export CSV")} icon="file-download" tone="ghost" compact onPress={() => { void exportTransactionsCsv(subs.map((entry) => ({ date: (entry.recordedAt ?? new Date().toISOString()).slice(0, 10), title: entry.title, category: entry.category, amount: entry.amount, direction: entry.transactionDirection === "income" ? "income" : "expense", source: entry.source === "sms" ? "SMS" : entry.kind ?? "manual" }))); }} /></View></View>}
    renderItem={({ item }) => {
      if (item.type === "expense") {
        const isIncome = item.entry.transactionDirection === "income";
        const sourceLabel = item.entry.source === "sms"
          ? t(isIncome ? "إيراد تلقائي عبر SMS" : "مصروف تلقائي عبر SMS", isIncome ? "Automatic SMS income" : "Automatic SMS expense")
          : t(isIncome ? "إيراد مسجل" : "مصروف يومي", isIncome ? "Recorded income" : "Daily expense");
        const recordedLabel = item.entry.recordedAt ? new Date(item.entry.recordedAt).toLocaleDateString(t("ar-EG-u-nu-latn", "en-CA")) : null;
        return <Pressable onPress={() => onEditExpense?.(item.entry.id)} onLongPress={() => onDelete(item.entry.id)} delayLongPress={400} accessibilityRole="button" accessibilityLabel={t("تعديل المعاملة", "Edit transaction")} accessibilityHint={t("اضغط لتعديل المعاملة، واضغط مطولًا لحذفها", "Tap to edit the transaction; long press to delete it")} style={financeStyles.expenseRow}><View style={financeStyles.expenseIcon}><Icon name={isIncome ? "south-west" : "shopping-bag"} size={17} color={isIncome ? palette.emerald : palette.coral} /></View><View style={{ flex: 1 }}><Text style={styles.taskTitle}>{item.entry.title}</Text><Text style={styles.taskDetail}>{item.entry.category || t("أخرى", "Other")}</Text><Text style={[styles.taskDetail, { color: isIncome ? palette.emerald : item.entry.source === "sms" ? palette.cyan : palette.muted }]}>{sourceLabel}{recordedLabel ? ` · ${recordedLabel}` : ""}{item.entry.accountLast4 ? ` · \u2066•• ${item.entry.accountLast4}\u2069` : ""}</Text></View><View style={financeStyles.expenseActions}><Text style={[styles.subAmount, { color: isIncome ? palette.emerald : palette.coral }]}>{isIncome ? "+" : "−"}{money(item.entry.amount)}</Text><View style={financeStyles.recurringActionRow}><Pressable onPress={() => onEditCategory(item.entry.id)} style={({ pressed }) => [styles.smallIcon, pressed && styles.pressed]}><Icon name="edit" size={16} color={palette.cyan} /></Pressable><Pressable onPress={() => onDelete(item.entry.id)} style={({ pressed }) => [styles.smallIcon, pressed && styles.pressed]}><Icon name="delete-outline" size={16} color={palette.coral} /></Pressable></View></View></Pressable>;
      }
      return <View style={financeStyles.recurringRow}><View style={{ flex: 1 }}><Text style={styles.taskTitle}>{item.entry.title}</Text><Text style={styles.taskDetail}>{item.entry.category}</Text></View><View style={financeStyles.recurringActions}><Text style={[styles.subAmount, { color: palette.amber }]}>{money(item.entry.amount)}</Text><View style={financeStyles.recurringActionRow}><Pressable onPress={() => onEditRecurring(item.entry.id)} style={({ pressed }) => [styles.smallIcon, pressed && styles.pressed]}><Icon name="edit" size={16} color={palette.cyan} /></Pressable><Pressable onPress={() => onToggleRecurringReminder(item.entry.id)} style={({ pressed }) => [styles.smallIcon, pressed && styles.pressed]}><Icon name={item.entry.reminderEnabled === false ? "notifications-off" : "notifications-active"} size={16} color={item.entry.reminderEnabled === false ? palette.amber : palette.emerald} /></Pressable><Pressable onPress={() => onDelete(item.entry.id)} style={({ pressed }) => [styles.smallIcon, pressed && styles.pressed]}><Icon name="delete-outline" size={16} color={palette.coral} /></Pressable></View></View></View>;
    }}
  />;
}


function WeekSpendChart({ t, expenses, limit, money }: { t: (ar: string, en: string) => string; expenses: Subscription[]; limit: number; money: (amount: number) => string }) {
  const days = Array.from({ length: 7 }).map((_, index) => {
    const day = new Date();
    day.setDate(day.getDate() - (6 - index));
    const key = day.toDateString();
    const total = expenses
      .filter((entry) => entry.recordedAt && new Date(entry.recordedAt).toDateString() === key && entry.transactionDirection !== "income")
      .reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0);
    return { label: day.toLocaleDateString("ar-EG-u-nu-latn", { weekday: "short" }), total };
  });
  const peak = Math.max(limit, ...days.map((day) => day.total), 1);
  const weekTotal = days.reduce((sum, day) => sum + day.total, 0);
  return (
    <View style={financeStyles.weekChartCard}>
      <View style={financeStyles.weekChartHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardHeading}>{t("إنفاق الأسبوع مقابل الحد", "This week vs your limit")}</Text>
          <Text style={styles.cardCaption}>{t("الأعمدة هي الإنفاق الفعلي، والخط الذهبي هو الحد اليومي.", "Bars are actual spend; the gold line is your daily limit.")}</Text>
        </View>
        <View style={financeStyles.weekChartBadge}><Text style={financeStyles.weekChartBadgeText}>{money(weekTotal)}</Text><Text style={financeStyles.weekChartBadgeLabel}>{t("هذا الأسبوع", "this week")}</Text></View>
      </View>
      {weekTotal === 0 ? (
        <View style={financeStyles.weekEmpty}>
          <Icon name="insights" size={26} color={palette.muted} />
          <Text style={financeStyles.weekEmptyText}>{t("مفيش مصروفات مسجّلة الأسبوع ده. أول معاملة هتظهر هنا كعمود.", "No spending recorded this week yet. Your first transaction appears here.")}</Text>
        </View>
      ) : (
      <View style={financeStyles.weekBarsArea}>
        <View style={[financeStyles.weekLimitLine, { bottom: `${Math.min(96, Math.round((limit / peak) * 100))}%` }]} />
        <View style={[financeStyles.weekBars, { flexDirection: "row-reverse" }]}>
          {days.map((day, index) => {
            const over = day.total > limit;
            return (
              <View key={index} style={financeStyles.weekBarSlot}>
                <View style={[financeStyles.weekBar, { height: `${Math.max(4, Math.round((day.total / peak) * 100))}%` }, over ? { backgroundColor: palette.coral } : null]} />
                <Text style={financeStyles.weekBarLabel}>{day.label}</Text>
              </View>
            );
          })}
        </View>
      </View>
      )}
      <View style={financeStyles.weekLegend}>
        <View style={financeStyles.weekLegendItem}><View style={[financeStyles.weekLegendDot, { backgroundColor: palette.cyan }]} /><Text style={financeStyles.weekLegendText}>{t("داخل الحد", "Within limit")}</Text></View>
        <View style={financeStyles.weekLegendItem}><View style={[financeStyles.weekLegendDot, { backgroundColor: palette.coral }]} /><Text style={financeStyles.weekLegendText}>{t("تجاوز الحد", "Over limit")}</Text></View>
        <View style={financeStyles.weekLegendItem}><View style={[financeStyles.weekLegendDot, { backgroundColor: palette.amber }]} /><Text style={financeStyles.weekLegendText}>{t("الحد اليومي", "Daily limit")}</Text></View>
      </View>
    </View>
  );
}

function FinanceView({ t, tab, setTab, subs, ideas, contacts, pendingCard, selectedContactId = null, onSelectContact, onDeleteContact, onEditContact, onOpenContactReminder, onToggleContactReminder, onOpenIdeas, onOpenRelationships, onImportContact, importingContact, onToggleWaste, onDelete, onEditExpense, onAddRecurring, onEditRecurring, onToggleRecurringReminder, onConvert, onArchive, onAdd, smsTracker }: { t: (ar: string, en: string) => string; tab: "cashflow" | "ideas" | "contacts"; setTab: (tab: "cashflow" | "ideas" | "contacts") => void; subs: Subscription[]; ideas: Idea[]; contacts: Contact[]; selectedContactId?: string | null; onSelectContact?: (id: string) => void; onDeleteContact?: (id: string) => void; onEditContact?: (id: string) => void; onOpenContactReminder?: (id: string) => void; onToggleContactReminder?: (id: string, enabled: boolean) => void; onOpenIdeas: () => void; onOpenRelationships: () => void; onImportContact: () => void; importingContact: boolean; onToggleWaste: (id: string) => void; onDelete: (id: string) => void; onEditExpense?: (id: string) => void; onAddRecurring: () => void; onEditRecurring?: (id: string) => void; onToggleRecurringReminder?: (id: string) => void; onConvert: (idea: Idea) => void; onArchive: (id: string) => void; onAdd: () => void; pendingCard?: React.ReactNode; smsTracker?: { enabled: boolean; dailyLimit: number; scanning: boolean; onToggle: (value: boolean) => void; onDailyLimitChange: (value: number) => void; onScan: () => void; summary?: { scanned: number; imported: number; at: number } | null } }) {
  const money = (amount: number) => t(formatMoney(amount, true), formatMoney(amount, false));
  const remainingTab = tab as "cashflow" | "ideas" | "contacts";
  const title = remainingTab === "cashflow" ? t("المال", "Finance") : remainingTab === "ideas" ? t("الأفكار", "Ideas") : t("العلاقات", "Relationships");
  const subtitle = remainingTab === "cashflow" ? t("التدفق والالتزامات الدورية بالجنيه المصري.", "Cashflow and recurring obligations in EGP.") : remainingTab === "ideas" ? t("مساحة مستقلة للأفكار وتحويلها إلى مهام.", "A dedicated space for ideas and execution.") : t("جهات الاتصال والعلاقات المهمة في مكان مستقل.", "Important contacts and relationships in a dedicated place.");
  const header = <ScreenTitle title={title} subtitle={subtitle} action={<Pressable onPress={remainingTab === "cashflow" ? onAddRecurring : onAdd} style={({ pressed }) => [styles.fab, pressed && styles.pressed]}><Icon name="add" size={23} color={palette.canvas} /></Pressable>} />;
  if (tab === "ideas") return <FlatList data={ideas.filter((item) => !item.archived)} keyExtractor={(item) => item.id} contentContainerStyle={styles.listContent} ListHeaderComponent={header} renderItem={({ item }) => <View style={[styles.ideaCard, item.old && { borderColor: palette.amber + "88" }]}><View style={styles.ideaHead}><Text style={styles.taskTitle}>{item.title}</Text>{item.old ? <Tag label={t("رادار 90+ يوم", "90+ day radar")} color={palette.amber} /> : null}</View><Text style={styles.taskDetail}>{item.detail}</Text><View style={styles.ideaActions}><ActionButton label={t("تحويل لمهمة", "Execute")} icon="play-arrow" compact onPress={() => onConvert(item)} /><Pressable onPress={() => onArchive(item.id)} style={({ pressed }) => [styles.smallIcon, pressed && styles.pressed]}><Icon name="archive" size={18} color={palette.muted} /></Pressable></View></View>} ListEmptyComponent={<Empty text={t("كل الأفكار مرتبة الآن.", "Your idea bank is clear.")} />} />;
  if (tab === "contacts") return (
    <FlatList
      data={contacts}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.listContent}
      ListHeaderComponent={<>
        {header}
        <View style={[styles.contactCard, { backgroundColor: "rgba(45,212,191,0.08)", borderColor: "rgba(45,212,191,0.32)" }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.taskTitle}>{t("اختيار من جهات اتصال الهاتف", "Pick from phone contacts")}</Text>
            <Text style={styles.taskDetail}>{t("اختر شخصًا واحدًا فقط؛ لا ننسخ دفتر الهاتف كاملًا.", "Pick one person only; OMNI LIFE never copies your whole address book.")}</Text>
          </View>
          <ActionButton label={importingContact ? t("جارٍ الفتح…", "Opening…") : t("اختيار", "Pick")} icon="contacts" tone="cyan" compact onPress={onImportContact} />
        </View>
      </>}
      ListFooterComponent={<><QuickSummary t={t} stats={[{ label: t("جهات محفوظة", "contacts"), value: `${contacts.length}`, color: palette.cyan }, { label: t("فيها تذكير", "with reminder"), value: `${contacts.filter((contact) => contact.reminder).length}`, color: palette.emerald }, { label: t("بدون تذكير", "no reminder"), value: `${contacts.filter((contact) => !contact.reminder).length}`, color: palette.amber }]} actions={[{ label: t("استيراد جهة", "Import contact"), icon: "person-add", onPress: onImportContact }]} /></>}
      renderItem={({ item }) => {
        const selected = selectedContactId === item.id;
        return (
          <View style={[styles.contactCard, selected && { borderColor: palette.cyan, backgroundColor: "rgba(45,212,191,0.08)" }]}>
            <View style={[styles.contactAvatar, selected && { backgroundColor: "rgba(45,212,191,0.26)" }]}><Text style={styles.contactInitial}>{item.name.slice(0, 1)}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.taskTitle}>{item.name}</Text>
              <Text style={[styles.cardCaption, { color: palette.cyan }]}>{ltrText(item.phone)} · {item.relation}</Text>
              <Text style={styles.taskDetail}>{item.note}</Text><Text style={[styles.taskDetail, { color: item.reminder?.enabled ? palette.emerald : palette.amber, fontWeight: "800" }]}>{item.reminder?.enabled ? t(`تذكير ${(item.reminder.cadence === "once" ? t("مرة واحدة", "One time") : item.reminder.cadence === "daily" ? t("يومي", "Daily") : item.reminder.cadence === "weekly" ? t("أسبوعي", "Weekly") : t("شهري", "Monthly"))} مفعّل`, "Reminder on") : t("بدون تذكير", "No reminder")}</Text>
              {selected ? <View style={relationshipReminderStyles.summary}><View style={relationshipReminderStyles.copy}><Icon name={item.reminder?.enabled ? "notifications-active" : "notifications-none"} size={15} color={item.reminder?.enabled ? palette.emerald : palette.muted} /><View style={{ flex: 1 }}><Text style={relationshipReminderStyles.title}>{item.reminder ? (item.reminder.enabled ? t("تذكير التواصل مفعّل", "Connection reminder active") : t("تذكير التواصل متوقف", "Connection reminder paused")) : t("لا يوجد تذكير للتواصل", "No connection reminder")}</Text><Text style={relationshipReminderStyles.detail}>{item.reminder ? `${item.reminder.purpose} · ${(item.reminder.cadence === "once" ? t("مرة واحدة", "One time") : item.reminder.cadence === "daily" ? t("يومي", "Daily") : item.reminder.cadence === "weekly" ? t("أسبوعي", "Weekly") : t("شهري", "Monthly"))}` : t("أضف سبب التواصل وموعدًا مناسبًا.", "Add a purpose and a suitable time.")}</Text></View></View><View style={relationshipReminderStyles.actions}><Pressable onPress={() => onOpenContactReminder?.(item.id)} style={({ pressed }) => [relationshipReminderStyles.button, pressed && styles.pressed]}><Icon name={item.reminder ? "edit-notifications" : "add-alert"} size={16} color={palette.cyan} /><Text style={relationshipReminderStyles.buttonText}>{item.reminder ? t("تعديل", "Edit") : t("ضبط", "Set")}</Text></Pressable>{item.reminder ? <Pressable onPress={() => onToggleContactReminder?.(item.id, !item.reminder?.enabled)} style={({ pressed }) => [relationshipReminderStyles.button, pressed && styles.pressed]}><Icon name={item.reminder.enabled ? "pause-circle-outline" : "play-circle-outline"} size={16} color={item.reminder.enabled ? palette.amber : palette.emerald} /><Text style={[relationshipReminderStyles.buttonText, { color: item.reminder.enabled ? palette.amber : palette.emerald }]}>{item.reminder.enabled ? t("إيقاف", "Pause") : t("تشغيل", "Resume")}</Text></Pressable> : null}</View></View> : null}
            </View>
            <View style={{ alignItems: "flex-end", gap: 6 }}>
              <ActionButton label={selected ? t("مُختار", "Selected") : t("اختيار", "Select")} icon={selected ? "check" : "person"} tone={selected ? "emerald" : "ghost"} compact onPress={() => onSelectContact?.(item.id)} />
              <Pressable accessibilityLabel={t("تعديل بيانات الشخص", "Edit contact")} onPress={() => onEditContact?.(item.id)} style={({ pressed }) => [styles.smallIcon, pressed && styles.pressed]}><Icon name="edit" size={17} color={palette.purple} /></Pressable><Pressable accessibilityLabel={t("حذف جهة الاتصال", "Delete contact")} onPress={() => onDeleteContact?.(item.id)} style={({ pressed }) => [styles.smallIcon, pressed && styles.pressed]}><Icon name="delete-outline" size={18} color={palette.coral} /></Pressable>
            </View>
          </View>
        );
      }}
      ListEmptyComponent={<Empty text={t("أضف أو اختر جهة اتصال لتظهر هنا.", "Add or pick a contact to see it here.")} />}
    />
  );
}

const relationshipReminderStyles = StyleSheet.create({
  summary: { marginTop: 9, gap: 7, padding: 9, borderRadius: 10, backgroundColor: "rgba(45,212,191,0.07)", borderWidth: 1, borderColor: "rgba(45,212,191,0.18)" },
  copy: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  title: { color: palette.ink, fontSize: 10, fontWeight: "900", textAlign: "right" },
  detail: { color: palette.muted, fontSize: 10, lineHeight: 12, marginTop: 2, textAlign: "right" },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 6 },
  button: { minHeight: 29, paddingHorizontal: 7, borderRadius: 8, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3, backgroundColor: "rgba(7,17,31,0.56)", borderWidth: 1, borderColor: "rgba(45,212,191,0.20)" },
  buttonText: { color: palette.cyan, fontSize: 10, fontWeight: "900" },
});

function MonthlyReportView({ t, entries, cashWithdrawals, money, onOpenFinance }: { t: (ar: string, en: string) => string; entries: Subscription[]; cashWithdrawals: Subscription[]; money: (amount: number) => string; onOpenFinance: () => void }) {
  const now = new Date();
  const monthEntries = entries.filter((entry) => {
    const recorded = new Date(entry.recordedAt ?? now.toISOString());
    return recorded.getMonth() === now.getMonth() && recorded.getFullYear() === now.getFullYear();
  });
  const expenses = monthEntries.filter((entry) => entry.transactionDirection !== "income");
  const income = monthEntries.filter((entry) => entry.transactionDirection === "income");
  const spent = expenses.reduce((total, entry) => total + entry.amount, 0);
  const earned = income.reduce((total, entry) => total + entry.amount, 0);
  const report = buildMonthlyCategoryReport(expenses, now);
  const monthCash = cashWithdrawals.filter((entry) => {
    const recorded = new Date(entry.recordedAt ?? now.toISOString());
    return recorded.getMonth() === now.getMonth() && recorded.getFullYear() === now.getFullYear();
  });
  const cashTotal = monthCash.reduce((total, entry) => total + entry.amount, 0);
  const monthLabel = now.toLocaleDateString(t("ar-EG-u-nu-latn", "en-GB"), { month: "long", year: "numeric" });
  const daysSoFar = Math.max(1, now.getDate());
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const forecast = monthForecast({ spent, dayOfMonth: daysSoFar, daysInMonth, budget: 0 });
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfNote, setPdfNote] = useState("");
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scrollContent}>
      <ScreenTitle title={t("التقرير الشهري", "Monthly report")} subtitle={monthLabel} />
      <View style={monthlyReportStyles.cashCard}>
        <View style={monthlyReportStyles.cashHead}>
          <MaterialIcons name="insights" size={18} color={D.accent} />
          <Text style={monthlyReportStyles.cashTitle}>{t("توقع آخر الشهر", "End-of-month forecast")}</Text>
        </View>
        <Text style={monthlyReportStyles.cashValue}>{money(forecast.projectedTotal)}</Text>
        <Text style={styles.cardCaption}>{monthForecastAr(forecast, money)}</Text>
        <Text style={styles.cardCaption}>{t(`باقي ${forecast.remainingDays} يوم في الشهر.`, `${forecast.remainingDays} days left in the month.`)}</Text>
      </View>
      <Pressable
        onPress={() => {
          void (async () => {
            setPdfBusy(true);
            setPdfNote("");
            try {
              await exportFinancePdf({
                monthLabel,
                income: earned,
                expenses: spent,
                topCategories: report.map((item) => ({ name: item.category, amount: item.amount, share: item.share })),
                recurring: entries.filter((entry) => entry.kind === "subscription" || entry.kind === "installment").slice(0, 12).map((entry) => ({ name: entry.title, amount: entry.amount, day: new Date(entry.recordedAt ?? now.toISOString()).getDate() })),
                budget: 0,
                projected: forecast.projectedTotal,
              });
              setPdfNote(t("الملف اتجهّز — اختار تطبيق تبعته منه.", "The file is ready — pick an app to send it with."));
            } catch {
              setPdfNote(t("التصدير مش متاح على الجهاز ده.", "Export is not available on this device."));
            } finally {
              setPdfBusy(false);
            }
          })();
        }}
        disabled={pdfBusy}
        style={({ pressed }) => [monthlyReportStyles.cashCard, { alignItems: "center", flexDirection: "row-reverse", gap: 8 }, pressed && styles.pressed]}
      >
        <MaterialIcons name="picture-as-pdf" size={18} color={D.accent} />
        <Text style={[monthlyReportStyles.cashTitle, { flex: 1 }]}>{pdfBusy ? t("بيتجهّز…", "Preparing…") : t("تقرير فلوس PDF", "Money PDF report")}</Text>
      </Pressable>
      {pdfNote ? <Text style={styles.cardCaption}>{pdfNote}</Text> : null}
      <View style={monthlyReportStyles.hero}>
        <View>
          <Text style={styles.cardCaption}>{t("إجمالي مصروفات الشهر", "Spent this month")}</Text>
          <Text style={monthlyReportStyles.total}>{money(spent)}</Text>
        </View>
        <View style={monthlyReportStyles.side}>
          <Text style={styles.cardCaption}>{t("متوسط اليوم", "Per day")}</Text>
          <Text style={monthlyReportStyles.sideValue}>{money(Math.round(spent / daysSoFar))}</Text>
        </View>
      </View>
      <View style={monthlyReportStyles.cashCard}>
        <View style={monthlyReportStyles.cashHead}>
          <MaterialIcons name="local-atm" size={18} color={D.gold} />
          <Text style={monthlyReportStyles.cashTitle}>{t("سحب كاش (مش محسوب كمصروف)", "Cash withdrawals (not spending)")}</Text>
        </View>
        <Text style={monthlyReportStyles.cashValue}>{money(cashTotal)}</Text>
        <Text style={styles.cardCaption}>{monthCash.length ? t(`${monthCash.length} عملية سحب من ماكينة. الفلوس دي اتحولت لكاش، مش اتصرقت.`, `${monthCash.length} ATM withdrawals. The money moved to cash, it was not spent.`) : t("مفيش سحب كاش الشهر ده.", "No cash withdrawals this month.")}</Text>
      </View>
      <QuickSummary t={t} stats={[{ label: t("عمليات", "entries"), value: `${expenses.length}`, color: palette.cyan }, { label: t("دخل", "income"), value: money(earned), color: palette.emerald }, { label: t("صافي", "net"), value: money(earned - spent), color: earned - spent >= 0 ? palette.emerald : palette.coral }]} actions={[{ label: t("افتح المال", "Open finance"), icon: "account-balance-wallet", onPress: onOpenFinance }]} />
      {report.length ? report.map((item) => (
        <View key={item.category} style={monthlyReportStyles.row}>
          <View style={{ flex: 1 }}>
            <View style={monthlyReportStyles.rowHead}>
              <Text style={styles.taskTitle}>{item.category}</Text>
              <Text style={monthlyReportStyles.share}>{item.share}%</Text>
            </View>
            <ProgressBar value={item.share} color={palette.cyan} />
          </View>
          <Text style={monthlyReportStyles.amount}>{money(item.amount)}</Text>
        </View>
      )) : <Empty text={t("مفيش مصروفات مسجّلة الشهر ده.", "No expenses recorded this month.")} actionLabel={t("أضف مصروف", "Add an expense")} onAction={onOpenFinance} />}
    </ScrollView>
  );
}

const monthlyReportStyles = StyleSheet.create({
  cashCard: { backgroundColor: palette.card, borderRadius: 16, borderWidth: 1, borderColor: "rgba(242,193,78,0.35)", padding: 16, gap: 5 },
  cashHead: { flexDirection: "row-reverse", alignItems: "center", gap: 7 },
  cashTitle: { flex: 1, color: palette.ink, fontSize: 12, fontWeight: "800", textAlign: "right" },
  cashValue: { color: palette.amber, fontSize: 20, fontWeight: "900", textAlign: "right" },
  hero: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: palette.card, borderRadius: 22, borderWidth: 1, borderColor: palette.border, padding: 16 },
  total: { color: palette.cyan, fontSize: 28, fontWeight: "900", marginTop: 6 },
  side: { alignItems: "flex-end" },
  sideValue: { color: palette.ink, fontSize: 16, fontWeight: "800", marginTop: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: palette.card, borderRadius: 18, borderWidth: 1, borderColor: palette.border, padding: 16, marginTop: 10 },
  rowHead: { flexDirection: "row", justifyContent: "space-between", marginBottom: 8 },
  share: { color: palette.muted, fontSize: 12, fontWeight: "700" },
  amount: { color: palette.ink, fontSize: 14, fontWeight: "800" },
});

function SearchView({ t, query, setQuery, tasks, habits, contacts, finance, medications, notes, onOpen }: { t: (ar: string, en: string) => string; query: string; setQuery: (value: string) => void; tasks: Task[]; habits: Habit[]; contacts: Contact[]; finance: Subscription[]; medications: { id: string; name: string; times?: string[] }[]; notes: Idea[]; onOpen: (screen: "tasks" | "habits" | "relationships" | "finance" | "health" | "ideas") => void }) {
  const needle = query.trim().toLowerCase();
  const match = (value: string | undefined) => Boolean(needle) && (value ?? "").toLowerCase().includes(needle);
  const taskHits = needle ? tasks.filter((task) => match(task.title) || match(task.detail)).slice(0, 8) : [];
  const habitHits = needle ? habits.filter((habit) => match(habit.title) || match(habit.detail)).slice(0, 8) : [];
  const contactHits = needle ? contacts.filter((contact) => match(contact.name) || match(contact.relation) || match(contact.note) || match(contact.phone)).slice(0, 8) : [];
  const financeHits = needle ? finance.filter((entry) => match(entry.title) || match(entry.category)).slice(0, 8) : [];
  const medicationHits = needle ? medications.filter((medication) => match(medication.name)).slice(0, 8) : [];
  const noteHits = needle ? notes.filter((note) => match(note.title) || match(note.detail)).slice(0, 8) : [];
  const total = taskHits.length + habitHits.length + contactHits.length + financeHits.length + medicationHits.length + noteHits.length;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scrollContent}>
      <ScreenTitle title={t("البحث الموحّد", "Unified search")} subtitle={t("ابحث في المهام والعادات والمصروفات والأدوية والملاحظات وجهات الاتصال من مكان واحد.", "Search tasks, habits, money, medications, notes and contacts in one place.")} />
      <View style={searchStyles.bar}>
        <Icon name="search" size={20} color={palette.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t("اكتب كلمة…", "Type a word…")}
          placeholderTextColor={palette.muted}
          style={searchStyles.input}
          textAlign={t("ar", "en") === "ar" ? "right" : "left"}
          accessibilityLabel={t("خانة البحث", "Search field")}
          autoCorrect={false}
        />
        {query ? <Pressable accessibilityRole="button" accessibilityLabel={t("مسح البحث", "Clear search")} onPress={() => setQuery("")} style={({ pressed }) => [searchStyles.clear, pressed && styles.pressed]}><Icon name="close" size={18} color={palette.muted} /></Pressable> : null}
      </View>
      {!needle ? <Text style={styles.cardCaption}>{t("اكتب حرفين على الأقل للبحث.", "Type at least two characters to search.")}</Text> : null}
      {needle && total === 0 ? <Empty text={t("مفيش نتائج مطابقة.", "No matching results.")} /> : null}
      {taskHits.length ? <><Text style={styles.sectionTitle}>{t("المهام", "Tasks")}</Text>{taskHits.map((task) => <Pressable key={task.id} accessibilityRole="button" accessibilityLabel={task.title} onPress={() => onOpen("tasks")} style={({ pressed }) => [searchStyles.row, pressed && styles.pressed]}><Icon name="task-alt" size={18} color={palette.cyan} /><Text style={searchStyles.rowText} numberOfLines={2}>{task.title}</Text></Pressable>)}</> : null}
      {habitHits.length ? <><Text style={styles.sectionTitle}>{t("العادات", "Habits")}</Text>{habitHits.map((habit) => <Pressable key={habit.id} accessibilityRole="button" accessibilityLabel={habit.title} onPress={() => onOpen("habits")} style={({ pressed }) => [searchStyles.row, pressed && styles.pressed]}><Icon name="local-fire-department" size={18} color={palette.amber} /><Text style={searchStyles.rowText} numberOfLines={2}>{habit.title}</Text></Pressable>)}</> : null}
      {contactHits.length ? <><Text style={styles.sectionTitle}>{t("جهات الاتصال", "Contacts")}</Text>{contactHits.map((contact) => <Pressable key={contact.id} accessibilityRole="button" accessibilityLabel={contact.name} onPress={() => onOpen("relationships")} style={({ pressed }) => [searchStyles.row, pressed && styles.pressed]}><Icon name="person" size={18} color={palette.purple} /><Text style={searchStyles.rowText} numberOfLines={2}>{contact.name}</Text></Pressable>)}</> : null}
      {medicationHits.length ? <><Text style={styles.sectionTitle}>{t("الأدوية", "Medications")}</Text>{medicationHits.map((medication) => <Pressable key={medication.id} accessibilityRole="button" accessibilityLabel={medication.name} onPress={() => onOpen("health")} style={({ pressed }) => [searchStyles.row, pressed && styles.pressed]}><Icon name="medication" size={18} color={palette.cyan} /><Text style={searchStyles.rowText} numberOfLines={2}>{medication.name}</Text>{medication.times?.length ? <Text style={searchStyles.rowAmount}>{medication.times.join(" · ")}</Text> : null}</Pressable>)}</> : null}
      {noteHits.length ? <><Text style={styles.sectionTitle}>{t("الملاحظات والأفكار", "Notes and ideas")}</Text>{noteHits.map((note) => <Pressable key={note.id} accessibilityRole="button" accessibilityLabel={note.title} onPress={() => onOpen("ideas")} style={({ pressed }) => [searchStyles.row, pressed && styles.pressed]}><Icon name="lightbulb-outline" size={18} color={palette.amber} /><Text style={searchStyles.rowText} numberOfLines={2}>{note.title}</Text></Pressable>)}</> : null}
      {financeHits.length ? <><Text style={styles.sectionTitle}>{t("المال", "Money")}</Text>{financeHits.map((entry) => <Pressable key={entry.id} accessibilityRole="button" accessibilityLabel={entry.title} onPress={() => onOpen("finance")} style={({ pressed }) => [searchStyles.row, pressed && styles.pressed]}><Icon name="payments" size={18} color={palette.emerald} /><Text style={searchStyles.rowText} numberOfLines={2}>{entry.title}</Text><Text style={searchStyles.rowAmount}>{entry.amount.toLocaleString(t("ar-EG-u-nu-latn", "en-US"))}</Text></Pressable>)}</> : null}
    </ScrollView>
  );
}

const searchStyles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: palette.raised, borderRadius: 18, borderWidth: 1, borderColor: palette.border, paddingHorizontal: 14, minHeight: 52 },
  input: { flex: 1, color: palette.ink, fontSize: 16, minHeight: 48 },
  clear: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: palette.card, borderRadius: 16, borderWidth: 1, borderColor: palette.border, paddingHorizontal: 14, minHeight: 52, marginTop: 8 },
  rowText: { flex: 1, color: palette.ink, fontSize: 14, fontWeight: "600" },
  rowAmount: { color: palette.cyan, fontSize: 14, fontWeight: "800" },
});

function AdvisorView({ t, messages, input, setInput, onSend, onPrompt, isLoading }: { t: (ar: string, en: string) => string; messages: ChatMessage[]; input: string; setInput: (value: string) => void; onSend: () => void; onPrompt: (text: string) => void; isLoading: boolean }) {
  const prompts = [t("ساعدني على كسر التسويف", "Help me break procrastination"), t("كيف أرتب طاقتي اليوم؟", "How should I manage my energy?"), t("راجع رادار المال", "Review my money radar")];
  return <View style={{ flex: 1 }}><FlatList data={messages} keyExtractor={(item) => item.id} contentContainerStyle={[styles.chatContent, { flexGrow: 1 }]} showsVerticalScrollIndicator={false} ListEmptyComponent={<View style={styles.advisorEmptyCard}><Icon name="forum" size={24} color={palette.cyan} /><Text style={styles.cardHeading}>{t("مفيش رسائل لسه", "No messages yet")}</Text><Text style={[styles.cardCaption, { textAlign: "center" }]}>{t("اختار سؤال من الاقتراحات فوق أو اكتب سؤالك تحت، وأنا أجاوبك بخطوة واحدة عملية.", "Pick a prompt above or type your question below, and I will answer with one practical step.")}</Text></View>} ListHeaderComponent={<><ScreenTitle title={t("المستشار الذكي", "AI advisor")} subtitle={t("نصيحة عملية قصيرة لخطوتك التالية.", "A short, practical next-step insight.")} /><View style={styles.advisorHero}><View style={styles.advisorOrb}><Icon name="psychology" size={27} color={palette.cyan} /></View><View style={{ flex: 1 }}><Text style={styles.cardHeading}>{t("مرحبًا، أنا Omni Advisor", "Welcome, I’m Omni Advisor")}</Text><Text style={styles.cardCaption}>{t("أقرأ سياقك الحالي وأساعدك على اختيار أقل خطوة مقاومة.", "I read your context and help you choose the least-resistant next step.")}</Text></View></View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.promptRow}>{prompts.map((prompt) => <Pressable key={prompt} disabled={isLoading} onPress={() => onPrompt(prompt)} style={({ pressed }) => [styles.promptChip, isLoading && { opacity: 0.5 }, pressed && styles.pressed]}><Text style={styles.promptText}>{prompt}</Text></Pressable>)}</ScrollView></>} ListFooterComponent={<View style={styles.advisorSuggCard}><View style={styles.advisorSuggHead}><Icon name="tips-and-updates" size={18} color={palette.cyan} /><Text style={styles.cardHeading}>{t("ابدأ من هنا", "Start here")}</Text></View>{prompts.map((prompt) => <Pressable key={prompt} disabled={isLoading} onPress={() => onPrompt(prompt)} style={({ pressed }) => [styles.advisorSuggRow, pressed && styles.pressed]}><Icon name="auto-awesome" size={15} color={palette.cyan} /><Text style={styles.advisorSuggText}>{prompt}</Text><Icon name="chevron-left" size={17} color={palette.muted} /></Pressable>)}<Text style={styles.cardCaption}>{t("كل إجابة جاية من بياناتك المحفوظة على الجهاز.", "Every answer comes from data saved on your device.")}</Text></View>} renderItem={({ item }) => <View style={[styles.messageRow, item.from === "user" && styles.messageRowUser]}><View style={[styles.messageBubble, item.from === "user" ? styles.userBubble : styles.aiBubble]}>{item.from === "ai" ? <Icon name="auto-awesome" size={15} color={palette.cyan} /> : null}<Text style={[styles.messageText, item.from === "user" && { color: palette.canvas }]}>{item.text}</Text></View></View>} />
    <View style={styles.chatComposer}><TextInput editable={!isLoading} style={styles.chatInput} value={input} onChangeText={setInput} placeholder={isLoading ? t("المساعد يفكر…", "The assistant is thinking…") : t("اكتب سؤالك…", "Ask your question…")} placeholderTextColor={palette.muted} textAlign="right" onSubmitEditing={onSend} returnKeyType="send" /><Pressable disabled={isLoading} onPress={onSend} style={({ pressed }) => [styles.sendButton, isLoading && { opacity: 0.55 }, pressed && styles.pressed]}><Icon name={isLoading ? "hourglass-top" : "arrow-upward"} size={20} color={palette.canvas} /></Pressable></View>
  </View>;
}

function NotificationsView({ t, isArabic, notifications, promotions, onBack, onMarkAll, onToggle, onRemovePromotion, onOpenPromotion, notificationScope, onMutedChange }: { t: (ar: string, en: string) => string; isArabic: boolean; notifications: typeof seedNotifications; promotions: PromotionInboxItem[]; onBack: () => void; onMarkAll: () => void; onToggle: (id: string) => void; onRemovePromotion: (campaignId: number) => void; onOpenPromotion: (item: PromotionInboxItem) => void; notificationScope: string; onMutedChange: (muted: NotificationSection[]) => void }) {
  const [notificationStatus, setNotificationStatus] = useState("");
  return <FlatList data={notifications} keyExtractor={(item) => item.id} contentContainerStyle={styles.listContent} ListHeaderComponent={<><View style={styles.notificationHeader}><Pressable onPress={onBack} style={({ pressed }) => [styles.smallIcon, pressed && styles.pressed]}><Icon name="arrow-forward" size={21} color={palette.ink} /></Pressable><View style={{ flex: 1 }}><Text style={styles.screenTitle}>{t("الإشعارات الذكية", "Smart alerts")}</Text><Text style={styles.screenSubtitle}>{t("رسائل تحافظ على إيقاع يومك.", "Messages that protect your rhythm.")}</Text></View><ActionButton label={t("قراءة الكل", "Read all")} icon="done-all" compact onPress={onMarkAll} /></View><NotificationControlPanel t={t} onStatus={setNotificationStatus} scope={notificationScope} isArabic={isArabic} onMutedChange={onMutedChange} />{notificationStatus ? <Text style={styles.cardCaption}>{notificationStatus}</Text> : null}<View style={styles.pulseCard}><Icon name="notifications-active" size={22} color={palette.cyan} /><View style={{ flex: 1 }}><Text style={styles.cardHeading}>{t("نبضات الانتباه اليومية", "Daily engagement pulses")}</Text><Text style={styles.cardCaption}>{t("تنبيهات التركيز والترطيب مفعّلة محليًا.", "Focus and hydration alerts are locally enabled.")}</Text></View></View>{promotions.length > 0 ? <View style={promotionInboxStyles.section}><View style={promotionInboxStyles.heading}><Icon name="campaign" size={19} color={palette.amber} /><View style={{ flex: 1 }}><Text style={styles.cardHeading}>{t("تنبيهات الإدارة", "Admin notifications")}</Text><Text style={styles.cardCaption}>{t("نفس التنبيه بيوصلك هنا وعلى الهاتف — والضغط بيفتح اللينك أو القسم.", "The same alert arrives here and on your phone; a tap opens its link or its section.")}</Text></View></View>{promotions.map((promotion) => <Pressable key={promotion.campaignId} onPress={() => onOpenPromotion(promotion)} style={({ pressed }) => [styles.notificationCard, promotionInboxStyles.card, !promotion.read && styles.notificationUnread, pressed && styles.pressed]}><View style={[styles.notificationIcon, { backgroundColor: palette.amber + "22" }]}><Icon name="campaign" size={20} color={palette.amber} /></View><View style={{ flex: 1 }}><Text style={[styles.notificationTime, { color: palette.cyan }]}>{notificationSectionLabel(promotion.section ?? "other", isArabic)}</Text><Text style={[styles.taskTitle, promotion.read && { color: palette.muted }]}>{promotion.title}</Text>{promotion.body ? <Text style={styles.taskDetail}>{promotion.body}</Text> : null}<Text style={styles.notificationTime}>{`${t("وصل", "Received")} · ${formatPromotionReceivedAt(promotion.receivedAt, isArabic)}`}</Text></View><View style={promotionInboxStyles.actions}>{!promotion.read ? <View style={[styles.unreadDot, { backgroundColor: palette.amber }]} /> : null}<Pressable accessibilityRole="button" accessibilityLabel={t("حذف الإشعار الترويجي", "Delete promotional alert")} onPress={() => onRemovePromotion(promotion.campaignId)} style={({ pressed }) => [promotionInboxStyles.deleteButton, pressed && styles.pressed]}><Icon name="close" size={17} color={palette.coral} /></Pressable></View></Pressable>)}</View> : null}</>} renderItem={({ item }) => <Pressable onPress={() => onToggle(item.id)} style={({ pressed }) => [styles.notificationCard, !item.read && styles.notificationUnread, pressed && styles.pressed]}><View style={[styles.notificationIcon, { backgroundColor: item.read ? palette.raised : palette.cyan + "22" }]}><Icon name={item.icon} size={20} color={item.read ? palette.muted : palette.cyan} /></View><View style={{ flex: 1 }}><Text style={[styles.taskTitle, item.read && { color: palette.muted }]}>{item.title}</Text><Text style={styles.taskDetail}>{item.body}</Text><Text style={styles.notificationTime}>{item.read ? t("تمت القراءة", "Read") : t("اضغط للتعليم كمقروء", "Tap to mark read")}</Text></View>{!item.read ? <View style={styles.unreadDot} /> : null}</Pressable>} />;
}

function Empty({ text, actionLabel, onAction }: { text: string; actionLabel?: string; onAction?: () => void }) { return <View style={styles.emptyState}><Icon name="check-circle-outline" size={40} color={palette.muted} /><Text style={styles.emptyTitle}>{text}</Text>{actionLabel && onAction ? <ActionButton label={actionLabel} icon="add" tone="cyan" compact onPress={onAction} /> : null}</View>; }

const taskScheduleStyles = StyleSheet.create({
  card: { width: "100%", maxWidth: 410, gap: 12, backgroundColor: "#0E2438", borderRadius: 22, borderWidth: 1, borderColor: palette.border, padding: 16, alignItems: "center" },
});

const financeShortcutStyles = StyleSheet.create({
  row: { flexDirection: "row", gap: 8, marginBottom: 2 },
});


const financeStyles = StyleSheet.create({
  bankAccountsCard: { backgroundColor: "rgba(13,32,51,0.92)", borderRadius: 18, borderWidth: 1, borderColor: "rgba(45,212,191,0.28)", padding: 16, marginBottom: 12 },
  bankAccountsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  bankAccountChip: { backgroundColor: "rgba(8,24,43,0.9)", borderRadius: 14, borderWidth: 1, borderColor: "rgba(45,212,191,0.22)", paddingHorizontal: 12, paddingVertical: 8 },
  bankAccountTail: { color: D.accent, fontSize: 12 },
  bankAccountBalance: { color: D.white, fontSize: 16, fontWeight: "700", marginTop: 2 },

  weekEmpty: { alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 26, borderRadius: 14, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(45,212,191,0.22)", backgroundColor: "rgba(4,14,26,0.35)" },
  weekEmptyText: { color: palette.muted, fontSize: 10, textAlign: "center", lineHeight: 16, maxWidth: 250 },
  weekChartCard: { backgroundColor: palette.card, borderRadius: 20, borderWidth: 1, borderColor: "rgba(45,212,191,0.16)", padding: 16, gap: 12 },
  weekChartHead: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  weekChartBadge: { alignItems: "center", paddingHorizontal: 10, paddingVertical: 7, borderRadius: 11, backgroundColor: "rgba(45,212,191,0.10)", borderWidth: 1, borderColor: "rgba(45,212,191,0.24)" },
  weekChartBadgeText: { color: palette.cyan, fontSize: 12, fontWeight: "900" },
  weekChartBadgeLabel: { color: palette.muted, fontSize: 10, marginTop: 2 },
  weekBarsArea: { height: 150, justifyContent: "flex-end", position: "relative", marginTop: 4 },
  weekLimitLine: { position: "absolute", left: 0, right: 0, height: 1, backgroundColor: palette.amber, opacity: 0.75 },
  weekBars: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", height: "100%", gap: 8 },
  weekBarSlot: { flex: 1, alignItems: "center", justifyContent: "flex-end", height: "100%", gap: 6 },
  weekBar: { width: "78%", borderRadius: 7, backgroundColor: palette.cyan },
  weekBarLabel: { color: palette.muted, fontSize: 10, fontWeight: "700" },
  weekLegend: { flexDirection: "row", justifyContent: "flex-end", gap: 12, marginTop: 2 },
  weekLegendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  weekLegendDot: { width: 8, height: 8, borderRadius: 4 },
  weekLegendText: { color: palette.muted, fontSize: 10 },
  todayCard: { backgroundColor: palette.card, borderWidth: 1, borderColor: "rgba(45,212,191,0.16)", borderRadius: 18, padding: 16, gap: 12, marginTop: 2 },
  todayHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  todayIcon: { width: 39, height: 39, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.13)" },
  todayTotal: { color: palette.ink, fontSize: 28, lineHeight: 31, fontWeight: "900", marginTop: 2 },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 5 },
  countLabel: { color: palette.muted, fontSize: 10, fontWeight: "800" },
  expenseRow: { backgroundColor: palette.card, borderWidth: 1, borderColor: "rgba(239,83,80,0.24)", borderRadius: 16, padding: 16, flexDirection: "row", alignItems: "center", gap: 9 },
  expenseIcon: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(239,83,80,0.13)" },
  recurringRow: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, borderRadius: 16, padding: 16, flexDirection: "row", alignItems: "center", gap: 9 },
  recurringActions: { alignItems: "flex-end", gap: 7 },
  recurringActionRow: { flexDirection: "row", gap: 3 },
  recurringFooter: { marginTop: 4, gap: 8, backgroundColor: "rgba(242,193,78,0.06)", borderWidth: 1, borderColor: "rgba(242,193,78,0.22)", borderRadius: 16, padding: 16 },
  monthlyCard: { backgroundColor: "rgba(94,234,212,0.08)", borderWidth: 1, borderColor: "rgba(94,234,212,0.30)", borderRadius: 16, padding: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  monthlyTotal: { color: palette.emerald, fontSize: 20, lineHeight: 26, fontWeight: "900", marginTop: 2 },
  monthlyCount: { paddingHorizontal: 8, paddingVertical: 6, borderRadius: 9, backgroundColor: "rgba(94,234,212,0.14)" },
  monthlyCountText: { color: palette.emerald, fontSize: 10, fontWeight: "900" },
  reportCard: { backgroundColor: "rgba(63,156,147,0.08)", borderWidth: 1, borderColor: "rgba(63,156,147,0.34)", borderRadius: 16, padding: 16, gap: 12 },
  reportHead: { flexDirection: "row", alignItems: "center", gap: 9 },
  reportRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  reportLabelRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 5 },
  reportLabel: { color: palette.ink, fontSize: 10, fontWeight: "800" },
  reportShare: { color: palette.purple, fontSize: 10, fontWeight: "900" },
  reportSource: { color: palette.muted, fontSize: 10, marginTop: 10 },
  reportAmount: { color: palette.ink, fontSize: 12, fontWeight: "900" },
  expenseActions: { alignItems: "flex-end", gap: 5 },
  smsCard: { backgroundColor: "rgba(45,212,191,0.07)", borderWidth: 1, borderColor: "rgba(45,212,191,0.34)", borderRadius: 16, padding: 16, gap: 9 },
  smsHead: { flexDirection: "row", alignItems: "center", gap: 9 },
  smsIcon: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.13)" },
  smsControls: { flexDirection: "row", alignItems: "flex-end", gap: 9 },
  smsLimitInput: { minHeight: 36, marginTop: 4, borderRadius: 9, paddingHorizontal: 9, color: palette.ink, fontSize: 12, backgroundColor: palette.canvas, borderWidth: 1, borderColor: palette.border },
  smsPrivacy: { color: palette.muted, fontSize: 10, lineHeight: 14 },
  budgetPanel: { backgroundColor: "rgba(45,212,191,0.07)", borderWidth: 1, borderColor: "rgba(45,212,191,0.30)", borderRadius: 16, padding: 16, gap: 12 },
  budgetHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  budgetGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  budgetItem: { width: "48.5%", flexGrow: 1, backgroundColor: palette.canvas, borderWidth: 1, borderColor: palette.border, borderRadius: 11, padding: 9, gap: 5 },
  budgetItemExceeded: { borderColor: "rgba(239,83,80,0.72)", backgroundColor: "rgba(239,83,80,0.08)" },
  budgetCategory: { color: palette.ink, fontSize: 10, fontWeight: "800" },
  budgetInput: { minHeight: 33, color: palette.ink, fontSize: 12, borderWidth: 1, borderColor: "rgba(255,255,255,0.10)", borderRadius: 8, paddingHorizontal: 8, backgroundColor: palette.card },
  budgetStatus: { color: palette.emerald, fontSize: 10, fontWeight: "800", lineHeight: 12 },
});

const expenseComposerStyles = StyleSheet.create({
  categories: { width: "100%", flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 6, marginTop: 10 },
  category: { minHeight: 30, paddingHorizontal: 9, borderRadius: 9, justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)", backgroundColor: "rgba(255,255,255,0.03)" },
  categoryActive: { borderColor: "rgba(45,212,191,0.65)", backgroundColor: "rgba(45,212,191,0.14)" },
  categoryText: { color: palette.muted, fontSize: 10, fontWeight: "800" },
  categoryTextActive: { color: palette.cyan },
});

const gamificationStyles = StyleSheet.create({
  xpPill: { minHeight: 32, paddingHorizontal: 8, borderRadius: 10, borderWidth: 1, borderColor: "rgba(242,193,78,0.38)", backgroundColor: "rgba(242,193,78,0.10)", flexDirection: "row", alignItems: "center", gap: 4 },
  xpText: { color: palette.amber, fontSize: 10, fontWeight: "900" },
});

const behaviorStyles = StyleSheet.create({
  tunnelEntry: { minHeight: 69, marginTop: 10, marginBottom: 2, padding: 11, gap: 9, borderRadius: 16, flexDirection: "row", alignItems: "center", backgroundColor: "rgba(45,212,191,0.08)", borderWidth: 1, borderColor: "rgba(45,212,191,0.31)" },
  tunnelEntryIcon: { width: 37, height: 37, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.13)" },
  tunnelEntryTitle: { color: palette.ink, fontSize: 12, fontWeight: "900", textAlign: "right" },
  tunnelEntryCopy: { color: palette.muted, fontSize: 10, marginTop: 2, textAlign: "right" },
  fallbackCard: { marginTop: 9, padding: 9, gap: 6, flexDirection: "row", alignItems: "flex-start", borderRadius: 11, backgroundColor: "rgba(242,193,78,0.07)", borderWidth: 1, borderColor: "rgba(242,193,78,0.22)" },
  fallbackCopy: { flex: 1, color: palette.ink, fontSize: 10, lineHeight: 14, textAlign: "right" },
});

const energyMatrixStyles = StyleSheet.create({
  card: { padding: 16, gap: 12, borderRadius: 18, backgroundColor: "rgba(242,193,78,0.07)", borderWidth: 1, borderColor: "rgba(242,193,78,0.30)" },
  head: { flexDirection: "row", alignItems: "center", gap: 9 },
  icon: { width: 37, height: 37, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(242,193,78,0.13)" },
  title: { color: palette.ink, fontSize: 12, fontWeight: "900", textAlign: "right" },
  subtitle: { color: palette.muted, fontSize: 10, marginTop: 2, textAlign: "right" },
  row: { gap: 5 },
  labelRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  label: { color: palette.ink, fontSize: 10, fontWeight: "800" },
  value: { fontSize: 12, fontWeight: "900" },
  track: { height: 7, borderRadius: 7, overflow: "hidden", backgroundColor: "rgba(255,255,255,0.08)" },
  fill: { height: "100%", borderRadius: 7 },
});

const weeklyReportStyles = StyleSheet.create({
  hero: { backgroundColor: "rgba(63,156,147,0.14)", borderWidth: 1, borderColor: "rgba(63,156,147,0.45)", borderRadius: 20, padding: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  eyebrow: { color: palette.muted, fontSize: 12, fontWeight: "800" },
  score: { color: palette.ink, fontSize: 44, lineHeight: 50, fontWeight: "900" },
  scoreSuffix: { color: palette.muted, fontSize: 14 },
  scoreRing: { width: 56, height: 56, borderRadius: 28, backgroundColor: "rgba(63,156,147,0.18)", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(63,156,147,0.55)" },
  personaRow: { flexDirection: "row", gap: 8 },
  persona: { flex: 1, minHeight: 42, borderRadius: 12, paddingHorizontal: 10, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, borderWidth: 1, borderColor: "rgba(63,156,147,0.34)", backgroundColor: "rgba(255,255,255,0.03)" },
  personaActive: { backgroundColor: palette.purple, borderColor: palette.purple },
  personaText: { color: palette.purple, fontSize: 10, fontWeight: "900" },
  summary: { backgroundColor: "rgba(45,212,191,0.08)", borderRadius: 16, borderWidth: 1, borderColor: "rgba(45,212,191,0.25)", padding: 16, flexDirection: "row", gap: 12, alignItems: "flex-start" },
  summaryText: { flex: 1, color: palette.ink, fontSize: 12, lineHeight: 20, textAlign: "right" },
  metricGrid: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  metric: { width: "48.5%", minHeight: 90, backgroundColor: "rgba(255,255,255,0.035)", borderWidth: 1, borderColor: "rgba(255,255,255,0.10)", borderRadius: 15, padding: 16, gap: 5 },
  metricValue: { color: palette.ink, fontSize: 16, fontWeight: "900" },
  metricLabel: { color: palette.muted, fontSize: 10, fontWeight: "700" },
  footnote: { color: palette.muted, fontSize: 10, lineHeight: 16, textAlign: "center", paddingHorizontal: 10 },
});

const websiteStyles = StyleSheet.create({
  app: { width: "100%", maxWidth: 1440, alignSelf: "center", backgroundColor: palette.canvas, borderLeftWidth: 1, borderRightWidth: 1, borderColor: "rgba(45,212,191,0.08)" },
  header: { paddingHorizontal: 28, minHeight: 76 },
  content: { flex: 1, minHeight: 0 },
  contentDesktop: { flexDirection: "row", paddingHorizontal: 18, paddingBottom: 18, gap: 16 },
  sidebar: { width: 220, flexShrink: 0, backgroundColor: "#071522", borderWidth: 1, borderColor: "rgba(45,212,191,0.14)", borderRadius: 20, padding: 16, gap: 6, alignSelf: "stretch" },
  sidebarLabel: { color: palette.muted, fontSize: 10, fontWeight: "900", letterSpacing: 0.8, paddingHorizontal: 8, paddingVertical: 8, textAlign: "right" },
  sidebarItem: { minHeight: 44, borderRadius: 12, paddingHorizontal: 11, flexDirection: "row", alignItems: "center", gap: 10 },
  sidebarItemActive: { backgroundColor: "rgba(45,212,191,0.12)", borderWidth: 1, borderColor: "rgba(45,212,191,0.16)" },
  sidebarText: { color: palette.muted, fontSize: 12, fontWeight: "800", textAlign: "right", flex: 1 },
  sidebarTextActive: { color: palette.cyan },
  sidebarNote: { marginTop: "auto", borderRadius: 12, padding: 10, backgroundColor: "rgba(63,156,147,0.1)", flexDirection: "row", alignItems: "center", gap: 7 },
  sidebarNoteText: { flex: 1, color: "#D4C7FF", fontSize: 10, fontWeight: "800", textAlign: "right" },
  main: { flex: 1, minWidth: 0, borderRadius: 20, overflow: "hidden", backgroundColor: palette.canvas, borderWidth: 1, borderColor: "rgba(255,255,255,0.04)" },
});

const styles = StyleSheet.create({
  editSheetBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.72)", justifyContent: "flex-end" },
  editSheet: { maxHeight: "88%", backgroundColor: palette.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: palette.border, overflow: "hidden" },
  editSheetHead: { flexDirection: "row-reverse", alignItems: "center", gap: 8, padding: 14, borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.07)" },
  editSheetTitle: { flex: 1, color: palette.ink, fontSize: 14, fontWeight: "900", textAlign: "right" },
  editSheetClose: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.05)" },
  editSheetBody: { padding: 14, gap: 7, paddingBottom: 26 },
  editFieldLabel: { color: palette.muted, fontSize: 10.5, fontWeight: "800", textAlign: "right", marginTop: 4 },
  editInput: { minHeight: 44, color: palette.ink, borderWidth: 1, borderColor: palette.border, borderRadius: 12, paddingHorizontal: 11, backgroundColor: palette.canvas, fontSize: 13, textAlign: "right" },
  editRow: { flexDirection: "row-reverse", gap: 7 },
  editChip: { flex: 1, minHeight: 38, borderRadius: 11, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center" },
  editChipOn: { borderColor: "rgba(45,212,191,0.6)", backgroundColor: "rgba(45,212,191,0.12)" },
  editChipText: { color: palette.muted, fontSize: 11, fontWeight: "900" },
  editChipTextOn: { color: palette.cyan },
  editSave: { minHeight: 48, marginTop: 10, borderRadius: 13, backgroundColor: palette.emerald, alignItems: "center", justifyContent: "center" },
  editSaveText: { color: palette.canvas, fontSize: 12.5, fontWeight: "900" },
  subtaskWrap: { marginTop: 8, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.07)", paddingTop: 8, gap: 2 },
  subtaskHead: { flexDirection: "row-reverse", alignItems: "center", gap: 8, paddingBottom: 4 },
  subtaskBarTrack: { flex: 1, height: 6, borderRadius: 99, backgroundColor: "#0A1A2C", overflow: "hidden" },
  subtaskBarFill: { height: 6, borderRadius: 99, backgroundColor: palette.cyan },
  subtaskProgress: { color: palette.cyan, fontSize: 10.5, fontWeight: "800" },
  subtaskRow: { flexDirection: "row-reverse", alignItems: "center", gap: 9, paddingVertical: 6 },
  subtaskCheck: { width: 18, height: 18, borderRadius: 6, borderWidth: 1.6, borderColor: palette.cyan, alignItems: "center", justifyContent: "center" },
  subtaskCheckDone: { backgroundColor: palette.cyan },
  subtaskTitle: { color: palette.ink, fontSize: 12, fontWeight: "700" },
  subtaskOrder: { alignItems: "center" },
  subtaskAdd: { flexDirection: "row-reverse", alignItems: "center", gap: 6, paddingVertical: 8, marginTop: 2, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.06)" },
  subtaskAddText: { color: palette.cyan, fontSize: 11.5, fontWeight: "800" },

  app: { flex: 1, backgroundColor: palette.canvas }, main: { flex: 1 }, header: { minHeight: 60, paddingHorizontal: 12, paddingVertical: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, backgroundColor: palette.canvas, borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.05)" }, brand: { flexDirection: "row", alignItems: "center", gap: 7, flexShrink: 1, minWidth: 0 },
  offlineBanner: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: "rgba(242,193,78,0.12)", borderBottomWidth: 1, borderBottomColor: "rgba(242,193,78,0.32)" }, offlineText: { flex: 1, color: palette.ink, fontSize: 10, fontWeight: "700", lineHeight: 15 }, brandBadge: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: palette.cyan, backgroundColor: palette.cyan, alignItems: "center", justifyContent: "center", flexShrink: 0 }, brandMark: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: palette.cyan }, brandMarkText: { color: palette.canvas, fontSize: 20, lineHeight: 26, fontWeight: "900" }, brandTitle: { color: palette.ink, fontSize: 14, letterSpacing: 1.1, fontWeight: "900", flexShrink: 1 }, brandSub: { color: palette.muted, fontSize: 10, letterSpacing: 1.1, marginTop: 1 }, headerActions: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 0 }, languageButton: { width: 33, height: 31, alignItems: "center", justifyContent: "center", borderRadius: 10, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.card }, languageText: { color: palette.cyan, fontWeight: "800", fontSize: 12 }, iconButton: { width: 34, height: 32, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border }, badge: { position: "absolute", right: 4, top: 3, minWidth: 15, height: 15, paddingHorizontal: 3, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: palette.coral }, badgeText: { color: palette.canvas, fontSize: 10, fontWeight: "900" }, tabBar: { minHeight: 68, paddingHorizontal: 9, paddingTop: 7, paddingBottom: 9, flexDirection: "row", backgroundColor: "#071522", borderTopWidth: 1, borderTopColor: "rgba(45,212,191,0.12)", justifyContent: "space-between" }, navItem: { flex: 1, alignItems: "center", justifyContent: "center", borderRadius: 12, minHeight: 49, gap: 3 }, navItemActive: { backgroundColor: "rgba(45,212,191,0.10)" }, navLabel: { color: palette.muted, fontSize: 10, fontWeight: "800" }, pressed: { opacity: 0.72, transform: [{ scale: 0.98 }] }, scrollContent: { padding: 18, paddingBottom: 106, gap: 16 }, listContent: { padding: 18, paddingBottom: 120, gap: 13, flexGrow: 1 }, greetingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 2 }, eyebrow: { color: palette.muted, fontSize: 12, fontWeight: "600" }, heroTitle: { color: palette.ink, fontSize: 28, fontWeight: "800", marginTop: 5, lineHeight: 30 }, avatar: { width: 34, height: 34, borderRadius: 12, flexShrink: 0, backgroundColor: palette.raised, borderWidth: 1, borderColor: palette.border, alignItems: "center", justifyContent: "center" }, avatarText: { color: palette.cyan, fontWeight: "800", fontSize: 16 }, engineCard: { backgroundColor: palette.card, padding: 16, borderRadius: 20, borderWidth: 1, gap: 12 }, engineTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }, engineIdentity: { flexDirection: "row", alignItems: "center", gap: 9, flex: 1 }, engineBolt: { width: 38, height: 38, borderRadius: 13, alignItems: "center", justifyContent: "center" }, cardHeading: { color: palette.ink, fontWeight: "800", fontSize: 14, lineHeight: 21 }, cardCaption: { color: palette.muted, fontSize: 12, lineHeight: 18, marginTop: 4 }, engineStats: { flexDirection: "row", gap: 7 }, tinyStat: { flex: 1, backgroundColor: "rgba(255,255,255,0.035)", paddingVertical: 9, paddingHorizontal: 6, alignItems: "center", borderRadius: 11 }, tinyLabel: { color: palette.muted, fontSize: 10, fontWeight: "700" }, tinyValue: { fontSize: 14, fontWeight: "900", marginTop: 3 }, engineHint: { color: "#D8E6F2", fontSize: 12, lineHeight: 17 }, actionButton: { minHeight: 37, paddingHorizontal: 11, borderWidth: 1, borderRadius: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 }, actionButtonCompact: { minHeight: 31, paddingHorizontal: 8, borderRadius: 9 }, actionLabel: { fontSize: 12, fontWeight: "800" }, actionLabelCompact: { fontSize: 10 }, vitalityCard: { backgroundColor: "#0D2A3F", borderRadius: 20, padding: 16, flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderColor: "rgba(94,234,212,0.35)" }, tag: { alignSelf: "flex-start", borderWidth: 1, borderRadius: 7, paddingHorizontal: 7, paddingVertical: 4 }, tagText: { fontSize: 10, fontWeight: "800" }, scoreRing: { width: 78, height: 78, borderRadius: 39, borderWidth: 6, borderColor: palette.emerald, alignItems: "center", justifyContent: "center", backgroundColor: palette.canvas }, scoreNumber: { color: palette.ink, fontSize: 20, fontWeight: "900" }, scoreLabel: { color: palette.muted, fontSize: 10, fontWeight: "700" }, alertBanner: { backgroundColor: "rgba(45,212,191,0.10)", borderWidth: 1, borderColor: "rgba(45,212,191,0.30)", padding: 16, borderRadius: 16, flexDirection: "row", alignItems: "center", gap: 12 }, alertIcon: { width: 34, height: 34, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.14)" }, alertTitle: { color: palette.ink, fontWeight: "800", fontSize: 12 }, alertCopy: { color: palette.muted, fontSize: 10, lineHeight: 15, marginTop: 2 }, sectionRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 2 }, sectionTitle: { color: palette.ink, fontSize: 16, fontWeight: "800" }, linkText: { color: palette.cyan, fontSize: 12, fontWeight: "800" }, metricGrid: { flexDirection: "row", flexWrap: "wrap", gap: 9 }, metricCard: { width: "48.5%", flexGrow: 1, backgroundColor: palette.card, borderWidth: 1, borderColor: "rgba(255,255,255,0.06)", borderRadius: 16, padding: 16, gap: 4 }, metricHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, metricIcon: { width: 30, height: 30, alignItems: "center", justifyContent: "center", borderRadius: 9 }, metricPercent: { fontSize: 10, fontWeight: "900" }, metricValue: { color: palette.ink, fontSize: 16, fontWeight: "900", marginTop: 4 }, metricLabel: { color: palette.muted, fontSize: 10, minHeight: 15 }, progressTrack: { width: "100%", height: 5, overflow: "hidden", borderRadius: 4, backgroundColor: palette.track, marginTop: 6 }, progressFill: { height: "100%", borderRadius: 4 }, twoCol: { flexDirection: "row", gap: 10 }, lifestyleCard: { flex: 1, backgroundColor: palette.card, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.06)", padding: 16, gap: 8 }, lifestyleTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, lifestyleValue: { fontSize: 10, fontWeight: "800" }, lifestyleTitle: { color: palette.ink, fontWeight: "800", fontSize: 12 }, quickCard: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, borderRadius: 18, padding: 16 }, quickActions: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 12 }, titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 2, gap: 9 }, screenTitle: { color: palette.ink, fontSize: 20, lineHeight: 31, fontWeight: "900" }, screenSubtitle: { color: palette.muted, fontSize: 12, marginTop: 5, lineHeight: 18 }, fab: { width: 42, height: 42, borderRadius: 14, backgroundColor: palette.cyan, alignItems: "center", justifyContent: "center" }, financeNav: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8, paddingHorizontal: 16, paddingTop: 12 }, financeNavItem: { flexBasis: "30%", flexGrow: 1, minHeight: 62, borderRadius: 14, borderWidth: 1, borderColor: "rgba(45,212,191,0.32)", backgroundColor: palette.card, alignItems: "center", justifyContent: "center", gap: 5, paddingHorizontal: 4 }, financeNavText: { color: palette.ink, fontSize: 10, fontWeight: "800", textAlign: "center", lineHeight: 15 },
  calendarCard: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, borderRadius: 16, padding: 16, gap: 8 }, calendarHead: { flexDirection: "row", alignItems: "center", gap: 8 }, calendarRow: { flexDirection: "row-reverse", alignItems: "center", gap: 8, backgroundColor: "rgba(255,255,255,0.03)", borderRadius: 10, paddingHorizontal: 9, paddingVertical: 7 }, calendarTime: { color: palette.cyan, fontSize: 10, fontWeight: "900" }, calendarTitle: { flex: 1, color: palette.ink, fontSize: 12, fontWeight: "700", textAlign: "right" }, schedulerCard: { backgroundColor: palette.card, borderWidth: 1, borderColor: "rgba(94,234,212,0.42)", padding: 16, borderRadius: 16 }, schedulerHead: { flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 5 }, schedulerTitle: { flex: 1, color: palette.ink, fontSize: 12, fontWeight: "800" }, filterRow: { gap: 7, paddingVertical: 2, paddingHorizontal: 2 }, filterChip: { paddingHorizontal: 11, paddingVertical: 8, borderWidth: 1, borderColor: "rgba(255,255,255,0.10)", backgroundColor: palette.card, borderRadius: 10 }, filterChipActive: { borderColor: palette.cyan, backgroundColor: "rgba(45,212,191,0.13)" }, filterText: { color: palette.muted, fontSize: 10, fontWeight: "700" }, filterTextActive: { color: palette.cyan }, taskCard: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, borderRadius: 17, padding: 16, gap: 12 }, taskDone: { borderColor: "rgba(255,255,255,0.07)", opacity: 0.78 }, taskTop: { flexDirection: "row", alignItems: "flex-start", gap: 9 }, checkBox: { width: 24, height: 24, borderRadius: 8, borderWidth: 1.5, borderColor: palette.cyan, alignItems: "center", justifyContent: "center", backgroundColor: palette.canvas }, checkBoxDone: { backgroundColor: palette.emerald, borderColor: palette.emerald }, taskBody: { flex: 1, gap: 2 }, taskTitle: { color: palette.ink, fontSize: 14, fontWeight: "800", lineHeight: 21 }, taskDetail: { color: palette.muted, fontSize: 10, lineHeight: 17, marginTop: 3 }, strike: { textDecorationLine: "line-through", color: palette.muted }, microCard: { backgroundColor: "#0B2136", padding: 10, borderRadius: 12, gap: 7 }, microHead: { flexDirection: "row", alignItems: "center", gap: 6 }, microTitle: { color: palette.cyan, fontSize: 10, fontWeight: "800" }, microStep: { flexDirection: "row", alignItems: "center", gap: 7 }, microCopy: { color: palette.ink, fontSize: 10, flex: 1 }, taskActions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, rowGap: 8, paddingTop: 1, flexWrap: "wrap" }, taskIcons: { flexDirection: "row", gap: 3, marginLeft: "auto" }, smallIcon: { width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: "rgba(255,255,255,0.04)" }, quickSummaryCard: { backgroundColor: palette.card, borderRadius: 20, borderWidth: 1, borderColor: "rgba(45,212,191,0.16)", padding: 16, gap: 16, marginTop: 6 }, quickSummaryTitle: { color: palette.ink, fontSize: 16, fontWeight: "900", textAlign: "right" }, quickSummaryStats: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" }, quickSummaryStat: { flex: 1, alignItems: "center", gap: 6 }, quickSummaryValue: { color: palette.cyan, fontSize: 28, fontWeight: "900" }, quickSummaryLabel: { color: palette.muted, fontSize: 12, fontWeight: "700" }, quickSummaryEmpty: { color: "#B7CBD5", fontSize: 12, lineHeight: 21, textAlign: "right", writingDirection: "rtl" }, quickSummaryActions: { flexDirection: "row", gap: 8 }, quickSummaryAction: { flex: 1, minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 12, borderWidth: 1, borderColor: "rgba(45,212,191,0.28)", backgroundColor: "rgba(45,212,191,0.08)" }, quickSummaryActionText: { color: palette.cyan, fontSize: 12, fontWeight: "800" }, emptyState: { alignItems: "center", paddingVertical: 55, gap: 8 }, emptyTitle: { color: palette.ink, fontSize: 14, fontWeight: "800" }, segmented: { flexDirection: "row", padding: 4, gap: 4, backgroundColor: palette.card, borderRadius: 14, borderWidth: 1, borderColor: palette.border, marginBottom: 2 }, segment: { flex: 1, minHeight: 34, alignItems: "center", justifyContent: "center", borderRadius: 10, paddingHorizontal: 3 }, segmentActive: { backgroundColor: "rgba(45,212,191,0.14)" }, segmentText: { color: palette.muted, fontSize: 10, fontWeight: "800" }, segmentTextActive: { color: palette.cyan, fontWeight: "900" }, habitCard: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, borderRadius: 17, padding: 16, gap: 12 }, habitHead: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }, streakPill: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(242,193,78,0.13)", paddingHorizontal: 8, paddingVertical: 5, borderRadius: 9 }, streakText: { color: palette.amber, fontSize: 10, fontWeight: "900" }, habitDotsRow: { gap: 7, marginTop: 2 },
  habitDots: { flexDirection: "row", gap: 4, justifyContent: "flex-end" },
  habitDot: { width: 9, height: 9, borderRadius: 4.5, backgroundColor: palette.track },
  habitDotFilled: { backgroundColor: palette.cyan },
  habitTrack: { height: 4, borderRadius: 3, backgroundColor: palette.track, overflow: "hidden" },
  habitFill: { height: "100%", borderRadius: 3, backgroundColor: palette.cyan },
  habitActions: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }, passButton: { flex: 1, minHeight: 31, paddingHorizontal: 7, borderRadius: 9, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, borderWidth: 1, borderColor: "rgba(255,255,255,0.08)" }, passButtonActive: { backgroundColor: "rgba(63,156,147,0.12)", borderColor: "rgba(63,156,147,0.44)" }, passText: { color: palette.muted, fontSize: 10, fontWeight: "800" }, wheelHero: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, padding: 16, borderRadius: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 2 }, wheelScore: { width: 61, height: 61, borderRadius: 31, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: palette.cyan }, wheelRow: { backgroundColor: palette.card, borderRadius: 15, padding: 16, gap: 12, borderWidth: 1, borderColor: "rgba(255,255,255,0.06)" }, wheelLabelRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, wheelValue: { fontSize: 12, fontWeight: "900" }, wheelControl: { flexDirection: "row", alignItems: "center", gap: 9 }, wheelButton: { width: 27, height: 27, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: palette.raised }, zenCard: { backgroundColor: palette.card, borderRadius: 22, borderWidth: 1, borderColor: palette.border, padding: 16, alignItems: "center", minHeight: 470 }, zenRing: { width: 176, height: 176, borderRadius: 88, borderWidth: 4, borderColor: "rgba(255,255,255,0.15)", backgroundColor: "#0A1E31", alignItems: "center", justifyContent: "center", marginVertical: 26 }, zenTime: { color: palette.ink, fontSize: 44, lineHeight: 43, fontWeight: "900" }, zenActions: { flexDirection: "row", alignItems: "center", gap: 9 }, zenReset: { width: 43, height: 39, borderRadius: 11, borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", alignItems: "center", justifyContent: "center" }, ambientText: { color: palette.muted, fontSize: 10, marginTop: 18 }, cashflowCard: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, borderRadius: 19, padding: 16, marginTop: 2 }, cashflowNumber: { fontSize: 28, fontWeight: "900", marginVertical: 6 }, cashflowSplit: { flexDirection: "row", gap: 8, marginTop: 7 }, radarHeading: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 5 }, subscriptionCard: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, borderRadius: 16, padding: 16, flexDirection: "row", alignItems: "center", gap: 9 }, subAmount: { fontSize: 16, fontWeight: "900" }, wasteChip: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, backgroundColor: palette.raised, borderWidth: 1, borderColor: "rgba(255,255,255,0.08)" }, wasteChipActive: { backgroundColor: "rgba(239,83,80,0.12)", borderColor: "rgba(239,83,80,0.45)" }, wasteText: { color: palette.muted, fontSize: 10, fontWeight: "800" }, ideaCard: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, padding: 16, borderRadius: 17, gap: 8 }, ideaHead: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }, ideaActions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 3 }, contactCard: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, paddingVertical: 16, paddingHorizontal: 14, borderRadius: 18, flexDirection: "row", alignItems: "center", gap: 12 }, contactAvatar: { width: 50, height: 50, borderRadius: 17, backgroundColor: "rgba(45,212,191,0.14)", borderWidth: 1, borderColor: "rgba(45,212,191,0.28)", alignItems: "center", justifyContent: "center" }, contactInitial: { color: palette.cyan, fontSize: 20, fontWeight: "900" }, advisorEmptyCard: { marginTop: 26, padding: 16, gap: 8, borderRadius: 20, alignItems: "center", backgroundColor: palette.card, borderWidth: 1, borderColor: "rgba(45,212,191,0.16)" }, advisorSuggCard: { marginTop: 16, padding: 16, gap: 12, borderRadius: 20, backgroundColor: palette.card, borderWidth: 1, borderColor: "rgba(45,212,191,0.16)" }, advisorSuggHead: { flexDirection: "row-reverse", alignItems: "center", gap: 8 }, advisorSuggRow: { minHeight: 46, flexDirection: "row-reverse", alignItems: "center", gap: 9, paddingHorizontal: 12, borderRadius: 13, backgroundColor: "rgba(45,212,191,0.07)", borderWidth: 1, borderColor: "rgba(45,212,191,0.18)" }, advisorSuggText: { flex: 1, color: palette.ink, fontSize: 12, fontWeight: "800", textAlign: "right" }, chatContent: { padding: 16, paddingBottom: 88, gap: 10 }, advisorHero: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, borderRadius: 17, padding: 16, flexDirection: "row", gap: 12, alignItems: "center" }, advisorOrb: { width: 47, height: 47, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.13)" }, promptRow: { paddingVertical: 2, gap: 7 }, promptChip: { backgroundColor: palette.card, borderRadius: 10, borderWidth: 1, borderColor: palette.border, paddingHorizontal: 10, paddingVertical: 8 }, promptText: { color: palette.cyan, fontSize: 10, fontWeight: "700" }, messageRow: { flexDirection: "row", marginTop: 1 }, messageRowUser: { justifyContent: "flex-end" }, messageBubble: { maxWidth: "86%", borderRadius: 15, padding: 11, flexDirection: "row", alignItems: "flex-start", gap: 6 }, aiBubble: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border }, userBubble: { backgroundColor: palette.cyan }, messageText: { color: palette.ink, fontSize: 12, lineHeight: 18, flexShrink: 1 }, chatComposer: { position: "absolute", left: 12, right: 12, bottom: 10, flexDirection: "row", alignItems: "center", gap: 8, padding: 7, borderRadius: 16, backgroundColor: "#0E2438", borderWidth: 1, borderColor: palette.border }, chatInput: { flex: 1, color: palette.ink, fontSize: 12, minHeight: 38, paddingHorizontal: 8 }, sendButton: { width: 39, height: 39, borderRadius: 12, backgroundColor: palette.cyan, alignItems: "center", justifyContent: "center" }, notificationHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 2 }, pulseCard: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, borderRadius: 16, padding: 16, flexDirection: "row", alignItems: "center", gap: 12, marginTop: 4 }, notificationCard: { backgroundColor: palette.card, borderWidth: 1, borderColor: "rgba(255,255,255,0.06)", borderRadius: 16, padding: 16, flexDirection: "row", alignItems: "center", gap: 12 }, notificationUnread: { borderColor: "rgba(45,212,191,0.40)", backgroundColor: "#0D2C42" }, notificationIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" }, notificationTime: { color: palette.cyan, fontSize: 10, fontWeight: "700", marginTop: 5 }, unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.cyan }, toast: { position: "absolute", left: 18, right: 18, bottom: 82, zIndex: 10, backgroundColor: "#0F2E32", borderWidth: 1, borderColor: "rgba(94,234,212,0.48)", paddingHorizontal: 12, paddingVertical: 11, borderRadius: 14, flexDirection: "row", alignItems: "center", gap: 8, shadowColor: "#000", shadowOpacity: 0.25, shadowRadius: 12, elevation: 6 }, toastText: { color: palette.ink, fontSize: 12, fontWeight: "700", flex: 1 }, modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.70)", alignItems: "center", justifyContent: "center", padding: 24 }, composerCard: { width: "100%", maxWidth: 410, backgroundColor: "#0E2438", borderRadius: 22, borderWidth: 1, borderColor: palette.border, padding: 16, alignItems: "center" }, composerGlyph: { width: 45, height: 45, borderRadius: 15, backgroundColor: "rgba(45,212,191,0.14)", alignItems: "center", justifyContent: "center" }, composerTitle: { color: palette.ink, fontSize: 20, fontWeight: "900", marginTop: 10 }, composerSub: { color: palette.muted, fontSize: 12, lineHeight: 16, textAlign: "center", marginTop: 5 }, composerInput: { color: palette.ink, width: "100%", minHeight: 46, borderRadius: 12, paddingHorizontal: 12, marginTop: 15, backgroundColor: palette.canvas, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" }, composerActions: { marginTop: 13, flexDirection: "row", justifyContent: "space-between", width: "100%" },
});

const backupStyles = StyleSheet.create({
  shell: { width: "100%", maxWidth: 430, alignItems: "center", gap: 15 },
  heading: { alignItems: "center", gap: 8, marginBottom: 4 },
  glyph: { width: 50, height: 50, alignItems: "center", justifyContent: "center", borderRadius: 15, backgroundColor: "#0C2A3B", borderWidth: 1, borderColor: "#1B4853" },
  title: { color: palette.ink, fontSize: 20, fontWeight: "800", textAlign: "center" },
  account: { color: "#A9BECE", fontSize: 14, writingDirection: "ltr", textAlign: "center" },
  status: { color: "#ACC1D1", fontSize: 14, lineHeight: 23, textAlign: "center" },
  card: { width: "100%", gap: 8, borderRadius: 19, backgroundColor: "#10273C", borderWidth: 1, borderColor: "#25495E", padding: 16 },
  cardLine: { flexDirection: "row", alignItems: "center", gap: 10 },
  rtl: { flexDirection: "row-reverse" },
  kicker: { color: palette.emerald, fontSize: 12, fontWeight: "800" },
  date: { color: palette.ink, fontSize: 20, fontWeight: "800" },
  meta: { color: "#A9BECE", fontSize: 14 },
  historyToggle: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderColor: "#25495E", marginTop: 4, paddingTop: 9, minHeight: 38 },
  historyLabel: { color: palette.cyan, fontSize: 14, fontWeight: "700" },
  historyRow: { flexDirection: "row", alignItems: "center", gap: 10, padding: 9, borderRadius: 8 },
  selected: { backgroundColor: "#153448" },
  historyDate: { color: palette.ink, fontSize: 14 },
});

/** هيرو شاشة العادات: النهاردة كام من كام، وشريط الأسبوع. */
function HabitTodayHero({ t, week, done, total }: { t: (ar: string, en: string) => string; week: { label: string; key: string; done: boolean; today: boolean }[]; done: number; total: number }) {
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  return (
    <View style={yearStyles.hero}>
      <View style={yearStyles.heroTop}>
        <View style={{ flex: 1 }}>
          <Text style={yearStyles.heroLabel}>{t("النهاردة", "Today")}</Text>
          <Text style={yearStyles.heroValue}>{done} <Text style={yearStyles.heroValueSub}>{t(`من ${total}`, `of ${total}`)}</Text></Text>
          <Text style={yearStyles.heroHint}>{done >= total && total > 0 ? t("خلصت عادات النهاردة كلها.", "All of today's habits are done.") : t(`فاضل ${Math.max(0, total - done)} تكمل يومك.`, `${Math.max(0, total - done)} left to finish your day.`)}</Text>
        </View>
        <ProgressRing percent={percent} size={64} />
      </View>
      <View style={yearStyles.week}>
        {week.map((day) => (
          <View key={day.key} style={{ flex: 1, alignItems: "center" }}>
            <Text style={yearStyles.weekLabel}>{day.label}</Text>
            <View style={[yearStyles.weekCell, day.done && yearStyles.weekCellDone, day.today && yearStyles.weekCellToday]} />
          </View>
        ))}
      </View>
    </View>
  );
}

const yearStyles = StyleSheet.create({
  hero: { backgroundColor: palette.card, borderWidth: 1, borderColor: "rgba(45,212,191,0.32)", borderRadius: 20, padding: 13, marginBottom: 10 },
  heroTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  heroLabel: { fontSize: 10.5, fontWeight: "700", color: palette.muted },
  heroValue: { fontSize: 26, fontWeight: "900", color: palette.ink, marginTop: 1 },
  heroValueSub: { fontSize: 14, fontWeight: "900", color: palette.muted },
  heroHint: { fontSize: 10, fontWeight: "700", color: palette.muted, marginTop: 2 },
  week: { flexDirection: "row", gap: 6, marginTop: 11 },
  weekLabel: { fontSize: 9, fontWeight: "700", color: palette.muted, marginBottom: 5 },
  weekCell: { width: "100%", height: 22, borderRadius: 8, backgroundColor: "#12283D" },
  weekCellDone: { backgroundColor: "rgba(45,212,191,0.85)" },
  weekCellToday: { borderWidth: 1.6, borderColor: palette.amber },
  tick: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.8, borderColor: "#2A4A66", alignItems: "center", justifyContent: "center", marginTop: 2 },
  tickDone: { backgroundColor: palette.cyan, borderColor: palette.cyan },
  streakNumber: { fontSize: 17, fontWeight: "900", color: palette.amber },
  streakCaption: { fontSize: 8.5, fontWeight: "700", color: palette.muted },
});
