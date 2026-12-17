import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { computeWealth, changeSinceLastMonth, wealthMovements, type WealthAccount, type WealthAccountKind, type WealthDebt, type WealthSnapshot } from "@/lib/wealth";
import { goalProgress, savedThisMonth, type SavingsGoal } from "@/lib/savings-goals";

const palette = { canvas: "#08182B", card: "#0A1D32", raised: "#0D2033", cyan: "#2DD4BF", emerald: "#5EEAD4", ink: "#EAF7F8", muted: "#7E96A8", border: "#1C3B56", amber: "#F2C14E", coral: "#EF5350", purple: "#B7A6FF", track: "rgba(255,255,255,0.08)" };

type Entry = { id: string; title: string; amount: number; recordedAt?: string; transactionDirection?: "expense" | "income"; kind?: string };

const ACCOUNT_KINDS: { key: WealthAccountKind; ar: string; en: string; icon: keyof typeof MaterialIcons.glyphMap }[] = [
  { key: "cash", ar: "كاش", en: "Cash", icon: "payments" },
  { key: "bank", ar: "بنك", en: "Bank", icon: "account-balance" },
  { key: "wallet", ar: "محفظة", en: "Wallet", icon: "wallet" },
  { key: "asset", ar: "أصل", en: "Asset", icon: "diamond" },
];

/**
 * «الثروة»: one number the user can trust, plus savings goals.
 * Every figure comes from data the user entered or recorded; nothing is estimated silently.
 */
export function WealthView({ t, accounts, debts, snapshots, goals, entries, onSaveAccount, onRemoveAccount, onCreateGoal, onContribute, onRemoveGoal }: {
  t: (ar: string, en: string) => string;
  accounts: WealthAccount[];
  debts: WealthDebt[];
  snapshots: WealthSnapshot[];
  goals: SavingsGoal[];
  entries: Entry[];
  onSaveAccount: (account: WealthAccount) => void;
  onRemoveAccount: (id: string) => void;
  onCreateGoal: (goal: { name: string; target: number; targetDate?: string }) => void;
  onContribute: (goalId: string, amount: number) => void;
  onRemoveGoal: (id: string) => void;
}) {
  const [tab, setTab] = useState<"overview" | "goals">("overview");
  const [accountForm, setAccountForm] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftBalance, setDraftBalance] = useState("");
  const [draftKind, setDraftKind] = useState<WealthAccountKind>("bank");
  const [goalForm, setGoalForm] = useState(false);
  const [goalName, setGoalName] = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalDate, setGoalDate] = useState("");
  const [contributionFor, setContributionFor] = useState<string | null>(null);
  const [contributionAmount, setContributionAmount] = useState("");

  const money = (amount: number) => t(`${amount.toLocaleString("ar-EG-u-nu-latn", { maximumFractionDigits: 0 })} ج.م`, `${amount.toLocaleString("en-US", { maximumFractionDigits: 0 })} EGP`);
  const wealth = useMemo(() => computeWealth(accounts, debts), [accounts, debts]);
  const delta = useMemo(() => changeSinceLastMonth(snapshots, wealth.net), [snapshots, wealth.net]);
  const movements = useMemo(() => wealthMovements(accounts, entries), [accounts, entries]);
  const cashAccounts = accounts.filter((account) => account.kind !== "asset");
  const assetAccounts = accounts.filter((account) => account.kind === "asset");
  const savedMonth = savedThisMonth(goals);
  const goalTotals = useMemo(() => {
    const saved = goals.reduce((sum, goal) => sum + goalProgress(goal).saved, 0);
    const target = goals.reduce((sum, goal) => sum + goal.target, 0);
    const dated = goals.filter((goal) => Boolean(goal.targetDate)).sort((a, b) => String(a.targetDate).localeCompare(String(b.targetDate)));
    return { saved, remaining: Math.max(0, target - saved), nearest: dated[0] ?? null, monthlyNeeded: goals.reduce((sum, goal) => sum + (goalProgress(goal).requiredMonthly ?? 0), 0) };
  }, [goals]);

  const submitAccount = () => {
    const balance = Number(draftBalance.replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/,/g, "."));
    if (!draftName.trim() || !Number.isFinite(balance)) return;
    onSaveAccount({ id: `wa-${Date.now()}`, name: draftName.trim(), kind: draftKind, balance: Math.round(balance * 100) / 100, updatedAt: new Date().toISOString() });
    setDraftName(""); setDraftBalance(""); setAccountForm(false);
  };

  const submitGoal = () => {
    const target = Number(goalTarget.replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/,/g, "."));
    if (!goalName.trim() || !Number.isFinite(target) || target <= 0) return;
    onCreateGoal({ name: goalName.trim(), target: Math.round(target * 100) / 100, targetDate: goalDate.trim() || undefined });
    setGoalName(""); setGoalTarget(""); setGoalDate(""); setGoalForm(false);
  };

  return (
    <ScrollView contentContainerStyle={styles.wrap} showsVerticalScrollIndicator={false}>
      <View style={styles.tabs}>
        {(["overview", "goals"] as const).map((key) => (
          <Pressable key={key} onPress={() => setTab(key)} style={[styles.tab, tab === key && styles.tabActive]} accessibilityRole="button">
            <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{key === "overview" ? t("الثروة", "Wealth") : t("الأهداف", "Goals")}</Text>
          </Pressable>
        ))}
      </View>

      {tab === "overview" ? (
        <>
          <View style={styles.hero}>
            <Text style={styles.heroLabel}>{t("ثروتك النهاردة", "Your net worth")}</Text>
            <Text style={styles.heroValue}>{wealth.hasData ? money(wealth.net) : "—"}</Text>
            {wealth.hasData ? (
              <View style={styles.deltaRow}>
                <MaterialIcons name={delta === null ? "remove" : delta >= 0 ? "trending-up" : "trending-down"} size={16} color={delta === null ? palette.muted : delta >= 0 ? palette.emerald : palette.coral} />
                <Text style={[styles.deltaText, { color: delta === null ? palette.muted : delta >= 0 ? palette.emerald : palette.coral }]}>
                  {delta === null ? t("أول قراءة للشهر ده", "First reading this month") : t(`${delta >= 0 ? "+" : "−"}${Math.abs(delta).toLocaleString("ar-EG-u-nu-latn")} ج.م من الشهر اللي فات`, `${delta >= 0 ? "+" : "−"}${Math.abs(delta).toLocaleString("en-US")} EGP since last month`)}
                </Text>
              </View>
            ) : (
              <Text style={styles.heroHint}>{t("ابدأ بإدخال رصيد واحد على الأقل عشان الرقم يبقى حقيقي.", "Add at least one balance so the number is real.")}</Text>
            )}
          </View>

          <View style={styles.statRow}>
            <View style={styles.stat}><Text style={styles.statValue}>{wealth.hasData ? money(wealth.cash + wealth.assets) : "—"}</Text><Text style={styles.statLabel}>{t("معاك", "You have")}</Text></View>
            <View style={styles.stat}><Text style={[styles.statValue, { color: palette.coral }]}>{wealth.hasData ? money(wealth.debts) : "—"}</Text><Text style={styles.statLabel}>{t("عليك", "You owe")}</Text></View>
            <View style={styles.stat}><Text style={[styles.statValue, { color: palette.cyan }]}>{wealth.hasData ? money(wealth.net) : "—"}</Text><Text style={styles.statLabel}>{t("الصافي", "Net")}</Text></View>
          </View>
          <View style={styles.explainer}>
            <MaterialIcons name="info-outline" size={16} color={palette.muted} />
            <Text style={styles.explainerText}>{t("الرقم = أرصدتك + قيمة الأصول اللي قيّمتها − الأقساط المتبقية. بيتحدّث لوحده مع كل دخل أو مصروف بتسجله.", "The number = your balances + the asset values you entered − remaining installments. It updates itself with every income and expense you record.")}</Text>
          </View>

          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>{t("أرصدتك", "Your balances")}</Text>
            <Pressable onPress={() => setAccountForm((value) => !value)} style={({ pressed }) => [styles.smallButton, pressed && { opacity: 0.75 }]} accessibilityRole="button">
              <MaterialIcons name="add" size={16} color={palette.cyan} />
              <Text style={styles.smallButtonText}>{t("إضافة رصيد", "Add balance")}</Text>
            </Pressable>
          </View>

          {accountForm ? (
            <View style={styles.form}>
              <TextInput value={draftName} onChangeText={setDraftName} placeholder={t("اسم الحساب", "Account name")} placeholderTextColor={palette.muted} style={styles.input} textAlign="right" />
              <View style={styles.kindRow}>
                {ACCOUNT_KINDS.map((kind) => (
                  <Pressable key={kind.key} onPress={() => setDraftKind(kind.key)} style={[styles.kindChip, draftKind === kind.key && styles.kindChipActive]} accessibilityRole="button">
                    <Text style={[styles.kindText, draftKind === kind.key && styles.kindTextActive]}>{t(kind.ar, kind.en)}</Text>
                  </Pressable>
                ))}
              </View>
              <TextInput value={draftBalance} onChangeText={setDraftBalance} placeholder={t("الرصيد بالجنيه", "Balance in EGP")} placeholderTextColor={palette.muted} keyboardType="decimal-pad" style={styles.input} textAlign="right" />
              <Pressable onPress={submitAccount} style={({ pressed }) => [styles.primaryButton, pressed && { opacity: 0.8 }]} accessibilityRole="button">
                <Text style={styles.primaryText}>{t("حفظ الرصيد", "Save balance")}</Text>
              </Pressable>
            </View>
          ) : null}

          {accounts.length === 0 ? (
            <View style={styles.emptyCard}>
              <MaterialIcons name="account-balance-wallet" size={22} color={palette.muted} />
              <Text style={styles.emptyText}>{t("لسه مفيش أرصدة. أضف رصيد البنك أو الكاش عشان نحسب ثروتك.", "No balances yet. Add your bank or cash balance so we can compute your net worth.")}</Text>
            </View>
          ) : (
            <>
              {cashAccounts.map((account) => (
                <View key={account.id} style={styles.row}>
                  <MaterialIcons name={ACCOUNT_KINDS.find((kind) => kind.key === account.kind)?.icon ?? "payments"} size={18} color={palette.cyan} />
                  <Text style={styles.rowLabel} numberOfLines={1}>{account.name}</Text>
                  <Text style={styles.rowValue}>{money(account.balance)}</Text>
                  {account.id.startsWith("bank-") ? (
                    <Text style={styles.sectionNote}>{t("من رسايل البنك", "From bank messages")}</Text>
                  ) : (
                    <Pressable onPress={() => onRemoveAccount(account.id)} style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.6 }]} accessibilityRole="button">
                      <MaterialIcons name="delete-outline" size={16} color={palette.coral} />
                    </Pressable>
                  )}
                </View>
              ))}
              {assetAccounts.length > 0 ? (
                <>
                  <Text style={styles.sectionTitle}>{t("أصول قيّمتها بنفسك", "Assets you valued yourself")}</Text>
                  <Text style={styles.sectionNote}>{t("القيمة دي إنت اللي دخلتها، مش سعر سوق لحظي.", "These values are what you entered, not a live market price.")}</Text>
                  {assetAccounts.map((account) => (
                    <View key={account.id} style={styles.row}>
                      <MaterialIcons name="diamond" size={18} color={palette.amber} />
                      <Text style={styles.rowLabel} numberOfLines={1}>{account.name}</Text>
                      <Text style={[styles.rowValue, { color: palette.amber }]}>{money(account.balance)}</Text>
                      <Pressable onPress={() => onRemoveAccount(account.id)} style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.6 }]} accessibilityRole="button">
                        <MaterialIcons name="delete-outline" size={16} color={palette.coral} />
                      </Pressable>
                    </View>
                  ))}
                </>
              ) : null}
            </>
          )}

          {debts.length > 0 ? (
            <>
              <Text style={styles.sectionTitle}>{t("اللي عليك", "What you owe")}</Text>
              {debts.map((debt) => (
                <View key={debt.id} style={styles.row}>
                  <MaterialIcons name="event-repeat" size={18} color={palette.coral} />
                  <Text style={styles.rowLabel}>{debt.name}</Text>
                  <Text style={[styles.rowValue, { color: palette.coral }]}>{money(debt.amount)}</Text>
                </View>
              ))}
            </>
          ) : null}

          {movements.length > 0 ? (
            <>
              <Text style={styles.sectionTitle}>{t("إيه اللي غيّر الرقم", "What moved the number")}</Text>
              {movements.map((movement) => (
                <View key={movement.id} style={styles.row}>
                  <MaterialIcons name={movement.amount >= 0 ? "south-west" : "north-east"} size={16} color={movement.amount >= 0 ? palette.emerald : palette.coral} />
                  <Text style={styles.rowLabel} numberOfLines={1}>{movement.label}</Text>
                  <Text style={[styles.rowValue, { color: movement.amount >= 0 ? palette.emerald : palette.coral }]}>{money(movement.amount)}</Text>
                </View>
              ))}
            </>
          ) : null}
        </>
      ) : (
        <>
          <View style={styles.goalsHead}>
            <Text style={[styles.sectionTitle, { flex: 1 }]}>{t("أهداف الادخار", "Savings goals")}</Text>
            <Pressable onPress={() => setGoalForm((value) => !value)} style={({ pressed }) => [styles.smallButton, pressed && { opacity: 0.75 }]} accessibilityRole="button">
              <MaterialIcons name="add" size={16} color={palette.cyan} />
              <Text style={styles.smallButtonText}>{t("هدف جديد", "New goal")}</Text>
            </Pressable>
          </View>
          <Text style={[styles.sectionNote, { fontSize: 11.5, color: palette.cyan, fontWeight: "800" }]}>{savedMonth > 0 ? t(`ادخرت ${money(savedMonth)} الشهر ده`, `Saved ${money(savedMonth)} this month`) : t("لسه مفيش ادخار الشهر ده", "Nothing saved this month yet")}</Text>

          {goals.length > 0 ? (
            <View style={styles.goalSummary}>
              <View style={styles.statRow}>
                <View style={styles.stat}>
                  <Text style={styles.statValue}>{money(goalTotals.saved)}</Text>
                  <Text style={styles.statLabel}>{t("محصّل في الأهداف", "Saved in goals")}</Text>
                </View>
                <View style={styles.stat}>
                  <Text style={styles.statValue}>{money(goalTotals.remaining)}</Text>
                  <Text style={styles.statLabel}>{t("فاضل للوصول", "Left to reach")}</Text>
                </View>
                <View style={styles.stat}>
                  <Text style={styles.statValue}>{goalTotals.nearest?.targetDate ? new Date(goalTotals.nearest.targetDate).toLocaleDateString("ar-EG-u-nu-latn", { month: "short", year: "numeric" }) : t("مفتوح", "Open")}</Text>
                  <Text style={styles.statLabel}>{t("أقرب موعد", "Nearest date")}</Text>
                </View>
              </View>
            </View>
          ) : null}

          {goalTotals.monthlyNeeded > 0 ? (
            <View style={styles.explainer}>
              <MaterialIcons name="event-repeat" size={15} color={palette.amber} />
              <Text style={styles.explainerText}>{t(`عشان توصل لكل الأهداف في مواعيدها، محتاج تحوّش ${money(goalTotals.monthlyNeeded)} في الشهر.`, `To hit every goal on its date you need to set aside ${money(goalTotals.monthlyNeeded)} a month.`)}</Text>
            </View>
          ) : null}

          {goalForm ? (
            <View style={styles.form}>
              <TextInput value={goalName} onChangeText={setGoalName} placeholder={t("اسم الهدف", "Goal name")} placeholderTextColor={palette.muted} style={styles.input} textAlign="right" />
              <TextInput value={goalTarget} onChangeText={setGoalTarget} placeholder={t("المبلغ المستهدف", "Target amount")} placeholderTextColor={palette.muted} keyboardType="decimal-pad" style={styles.input} textAlign="right" />
              <TextInput value={goalDate} onChangeText={setGoalDate} placeholder={t("تاريخ مستهدف (اختياري) 2027-06-01", "Target date (optional) 2027-06-01")} placeholderTextColor={palette.muted} style={styles.input} textAlign="right" />
              <Pressable onPress={submitGoal} style={({ pressed }) => [styles.primaryButton, pressed && { opacity: 0.8 }]} accessibilityRole="button">
                <Text style={styles.primaryText}>{t("إنشاء الهدف", "Create goal")}</Text>
              </Pressable>
            </View>
          ) : null}

          {goals.length === 0 ? (
            <View style={styles.emptyCard}>
              <MaterialIcons name="savings" size={22} color={palette.muted} />
              <Text style={styles.emptyText}>{t("مفيش أهداف لسه. اعمل هدف زي «لابتوب» أو «مصاريف دراسة» وابدأ تدخر فيه.", "No goals yet. Create one like “laptop” or “tuition” and start saving.")}</Text>
            </View>
          ) : (
            goals.map((goal) => {
              const progress = goalProgress(goal);
              return (
                <View key={goal.id} style={styles.goalCard}>
                  <View style={styles.goalHead}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.goalName}>{goal.name}</Text>
                      <Text style={styles.goalMeta}>{money(progress.saved)} / {money(goal.target)} · {progress.percent.toLocaleString("ar-EG-u-nu-latn")}%</Text>
                    </View>
                    <Pressable onPress={() => onRemoveGoal(goal.id)} style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.6 }]} accessibilityRole="button">
                      <MaterialIcons name="delete-outline" size={16} color={palette.coral} />
                    </Pressable>
                  </View>
                  <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.max(2, progress.percent)}%` }]} /></View>
                  <Text style={styles.goalHint}>
                    {progress.done
                      ? t("الهدف اكتمل 🎉", "Goal reached 🎉")
                      : progress.projectedDate
                        ? t(`بمعدلك الحالي توصل في ${new Date(progress.projectedDate).toLocaleDateString("ar-EG-u-nu-latn", { month: "long", year: "numeric" })}`, `At your current pace you finish ${new Date(progress.projectedDate).toLocaleDateString("en-US", { month: "long", year: "numeric" })}`)
                        : t("ابدأ بإيداع عشان نقدر نتوقع موعد الوصول.", "Add a deposit so we can project the finish date.")}
                    {progress.requiredMonthly !== null ? t(` · محتاج ${money(progress.requiredMonthly)}/شهر`, ` · needs ${money(progress.requiredMonthly)}/month`) : ""}
                  </Text>
                  {contributionFor === goal.id ? (
                    <View style={styles.contributeRow}>
                      <TextInput value={contributionAmount} onChangeText={setContributionAmount} placeholder={t("المبلغ", "Amount")} placeholderTextColor={palette.muted} keyboardType="decimal-pad" style={styles.contributeInput} textAlign="right" />
                      <Pressable
                        onPress={() => {
                          const amount = Number(contributionAmount.replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/,/g, "."));
                          if (Number.isFinite(amount) && amount > 0) onContribute(goal.id, Math.round(amount * 100) / 100);
                          setContributionAmount(""); setContributionFor(null);
                        }}
                        style={({ pressed }) => [styles.primaryButtonSmall, pressed && { opacity: 0.8 }]}
                        accessibilityRole="button"
                      >
                        <Text style={styles.primaryText}>{t("أضف", "Add")}</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable onPress={() => { setContributionFor(goal.id); setContributionAmount(""); }} style={({ pressed }) => [styles.smallButton, pressed && { opacity: 0.75 }]} accessibilityRole="button">
                      <MaterialIcons name="add" size={16} color={palette.cyan} />
                      <Text style={styles.smallButtonText}>{t("أضفت مبلغ للهدف", "Add to goal")}</Text>
                    </Pressable>
                  )}
                </View>
              );
            })
          )}

          <View style={styles.explainer}>
            <MaterialIcons name="info-outline" size={15} color={palette.cyan} />
            <Text style={styles.explainerText}>{t("الهدف بيتحسب من المبالغ اللي بتضيفها بإيدك. مش مربوط بحساب بنكي، فلما تحوّش مبلغ دوس «أضفت مبلغ للهدف». ولو الهدف مالوش تاريخ، بنتوقع موعد الوصول من معدل إضافتك.", "Goals count only the amounts you add yourself. Nothing is linked to a bank account, so tap “Add to goal” when you set money aside. If a goal has no date, we project the finish date from your own pace.")}</Text>
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 16, paddingBottom: 120, gap: 12 },
  tabs: { flexDirection: "row-reverse", gap: 8 },
  tab: { flex: 1, minHeight: 40, borderRadius: 12, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.card, alignItems: "center", justifyContent: "center" },
  tabActive: { borderColor: palette.cyan, backgroundColor: "rgba(45,212,191,0.12)" },
  tabText: { color: palette.muted, fontSize: 12, fontWeight: "800" },
  tabTextActive: { color: palette.cyan },
  hero: { backgroundColor: palette.card, borderRadius: 22, borderWidth: 1, borderColor: "rgba(45,212,191,0.30)", padding: 18, alignItems: "center", gap: 6 },
  heroLabel: { color: palette.muted, fontSize: 11, fontWeight: "700" },
  heroValue: { color: palette.ink, fontSize: 32, fontWeight: "900" },
  heroHint: { color: palette.muted, fontSize: 10.5, textAlign: "center", lineHeight: 16 },
  deltaRow: { flexDirection: "row-reverse", alignItems: "center", gap: 5 },
  deltaText: { fontSize: 10.5, fontWeight: "800" },
  statRow: { flexDirection: "row-reverse", gap: 8 },
  stat: { flex: 1, backgroundColor: palette.raised, borderRadius: 14, paddingVertical: 11, alignItems: "center", gap: 3 },
  statValue: { color: palette.ink, fontSize: 12.5, fontWeight: "900" },
  statLabel: { color: palette.muted, fontSize: 9, fontWeight: "700" },
  explainer: { flexDirection: "row-reverse", alignItems: "flex-start", gap: 7, backgroundColor: palette.card, borderRadius: 13, borderWidth: 1, borderColor: palette.border, padding: 11 },
  explainerText: { flex: 1, color: palette.muted, fontSize: 10, lineHeight: 15, textAlign: "right" },
  sectionHead: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", gap: 8 },
  sectionTitle: { color: palette.ink, fontSize: 13.5, fontWeight: "900", textAlign: "right" },
  sectionNote: { color: palette.muted, fontSize: 10, lineHeight: 15, textAlign: "right", marginTop: 2 },
  smallButton: { minHeight: 36, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: "rgba(45,212,191,0.35)", backgroundColor: "rgba(45,212,191,0.10)", flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 4 },
  smallButtonText: { color: palette.cyan, fontSize: 10.5, fontWeight: "800" },
  form: { backgroundColor: palette.raised, borderRadius: 14, padding: 12, gap: 8 },
  input: { minHeight: 42, borderRadius: 11, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.canvas, color: palette.ink, paddingHorizontal: 10, fontSize: 12 },
  kindRow: { flexDirection: "row-reverse", gap: 6 },
  kindChip: { flex: 1, minHeight: 34, borderRadius: 9, borderWidth: 1, borderColor: palette.border, alignItems: "center", justifyContent: "center" },
  kindChipActive: { borderColor: palette.cyan, backgroundColor: "rgba(45,212,191,0.12)" },
  kindText: { color: palette.muted, fontSize: 10, fontWeight: "800" },
  kindTextActive: { color: palette.cyan },
  primaryButton: { minHeight: 42, borderRadius: 11, backgroundColor: palette.cyan, alignItems: "center", justifyContent: "center" },
  primaryButtonSmall: { minHeight: 42, paddingHorizontal: 16, borderRadius: 11, backgroundColor: palette.cyan, alignItems: "center", justifyContent: "center" },
  primaryText: { color: palette.canvas, fontSize: 12, fontWeight: "900" },
  emptyCard: { backgroundColor: palette.card, borderRadius: 16, borderWidth: 1, borderColor: palette.border, padding: 16, alignItems: "center", gap: 8 },
  emptyText: { color: palette.muted, fontSize: 10.5, lineHeight: 16, textAlign: "center" },
  row: { flexDirection: "row-reverse", alignItems: "center", gap: 8, backgroundColor: palette.card, borderRadius: 13, borderWidth: 1, borderColor: palette.border, paddingHorizontal: 11, paddingVertical: 10 },
  rowLabel: { flex: 1, color: palette.ink, fontSize: 11.5, fontWeight: "700", textAlign: "right" },
  rowValue: { color: palette.ink, fontSize: 12, fontWeight: "900" },
  iconButton: { width: 30, height: 30, alignItems: "center", justifyContent: "center" },
  goalsHead: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  goalSummary: { backgroundColor: palette.card, borderRadius: 16, borderWidth: 1, borderColor: palette.border, padding: 12 },
  goalCard: { backgroundColor: palette.card, borderRadius: 18, borderWidth: 1, borderColor: palette.border, padding: 14, gap: 9 },
  goalHead: { flexDirection: "row-reverse", alignItems: "flex-start", gap: 8 },
  goalName: { color: palette.ink, fontSize: 13.5, fontWeight: "900", textAlign: "right" },
  goalMeta: { color: palette.muted, fontSize: 10.5, marginTop: 3, textAlign: "right" },
  progressTrack: { height: 8, borderRadius: 6, backgroundColor: palette.track, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 6, backgroundColor: palette.cyan },
  goalHint: { color: palette.muted, fontSize: 10, lineHeight: 15, textAlign: "right" },
  contributeRow: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  contributeInput: { flex: 1, minHeight: 42, borderRadius: 11, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.canvas, color: palette.ink, paddingHorizontal: 10, fontSize: 12 },
});
