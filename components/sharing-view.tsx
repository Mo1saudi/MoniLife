import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { friendlyShareIdentity } from "@/lib/share-identity";
import { ToolScreen, toolStyles as S } from "@/components/tool-screen";
import { D } from "@/lib/design-tokens";

/**
 * «المشترك»: مصروف يتقسم مع حد، أو مهمة تتبعت لحد.
 * القاعدة: مفيش مشاركة قبل ما الطرف التاني يقبل. الدعوة بتروح بكود، والكود ده هو اللي بيتكتب
 * عند الطرف التاني عشان يقبل.
 *
 * الشاشة بتكلم السيرفر؛ ولو السيرفر لسه مش متنشر، بتقول كده بصراحة بدل ما تفشل في صمت.
 */
type ShareInviteView = {
  id: string;
  code: string;
  kind: "expense" | "task";
  ownerEmail: string;
  targetKind: "email" | "phone";
  targetValue: string;
  status: "pending" | "accepted" | "declined" | "revoked";
  payload: unknown;
  participants: Array<{ email: string; shareAmount: number | null; settled: boolean }>;
};

type Props = {
  visible: boolean;
  isArabic: boolean;
  myEmail: string;
  /** معرّف المشاركة الداخلي بتاع صاحب الحساب، عشان نعرف الدعوة اللي بعتها هو. */
  myIdentity?: string;
  onClose: () => void;
  onCreate: (input: { kind: "expense" | "task"; target: string; payload: Record<string, unknown> }) => Promise<ShareInviteView | null>;
  onList: () => Promise<ShareInviteView[]>;
  onRespond: (input: { code: string; accept: boolean }) => Promise<ShareInviteView | null>;
  onCreateList?: (input: { name: string }) => Promise<ShareListView | null>;
  onListLists?: () => Promise<ShareListView[]>;
  onJoinList?: (input: { code: string }) => Promise<ShareListView | null>;
  onAddListItem?: (input: { listId: string; text: string; amount?: number | null }) => Promise<ShareListView | null>;
  onToggleListItem?: (input: { listId: string; itemId: string }) => Promise<ShareListView | null>;
};

type ShareListView = {
  id: string;
  code: string;
  name: string;
  ownerEmail: string;
  members: string[];
  items: Array<{ id: string; text: string; amount: number | null; done: boolean; authorEmail: string; createdAt: string }>;
};

const STATUS_AR: Record<ShareInviteView["status"], string> = {
  pending: "مستنية الرد",
  accepted: "اتقبلت",
  declined: "اترفضت",
  revoked: "اتلغت",
};

export function SharingView({ visible, isArabic, myEmail, myIdentity, onClose, onCreate, onList, onRespond, onCreateList, onListLists, onJoinList, onAddListItem, onToggleListItem }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [kind, setKind] = useState<"expense" | "task">("expense");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [target, setTarget] = useState("");
  const [code, setCode] = useState("");
  const [invites, setInvites] = useState<ShareInviteView[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [lists, setLists] = useState<ShareListView[]>([]);
  const [listName, setListName] = useState("");
  const [listCode, setListCode] = useState("");
  const [itemDrafts, setItemDrafts] = useState<Record<string, string>>({});

  const refresh = async () => {
    setBusy(true);
    try {
      setInvites(await onList());
      if (onListLists) setLists(await onListLists());
      setNote("");
    } catch {
      setNote(t("مش قادر أوصل للسيرفر دلوقتي. جرّب تاني بعد شوية.", "Cannot reach the server right now. Try again shortly."));
    } finally {
      setBusy(false);
    }
  };

  const create = async () => {
    const value = amount.trim() ? Number(amount.replace(/[^\d.]/g, "")) : 0;
    if (!target.trim()) {
      setNote(t("اكتب إيميل أو رقم موبايل الطرف التاني.", "Enter the other person's email or mobile."));
      return;
    }
    setBusy(true);
    try {
      const invite = await onCreate({ kind, target: target.trim(), payload: { title: title.trim() || t("مصروف", "Expense"), amount: value, people: 2 } });
      if (!invite) {
        setNote(t("الوسيلة مش صحيحة — اكتب إيميل أو رقم موبايل مصري.", "That is not a valid email or Egyptian mobile number."));
        return;
      }
      setNote(t(`الدعوة جاهزة. الكود: ${invite.code}`, `Invite ready. Code: ${invite.code}`));
      setTitle("");
      setAmount("");
      setTarget("");
      await refresh();
    } catch {
      setNote(t("السيرفر مش متاح دلوقتي. الدعوة ماتبعتتش.", "The server is unavailable, so nothing was sent."));
    } finally {
      setBusy(false);
    }
  };

  const respond = async (accept: boolean) => {
    if (!code.trim()) return;
    setBusy(true);
    try {
      const invite = await onRespond({ code: code.trim(), accept });
      setNote(invite ? (accept ? t("اتقبلت — بقيت مشارك.", "Accepted — you are in.") : t("اترفضت.", "Declined.")) : t("الكود مش بتاعك أو مش موجود.", "That code is not yours or does not exist."));
      setCode("");
      await refresh();
    } catch {
      setNote(t("السيرفر مش متاح دلوقتي.", "The server is unavailable right now."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolScreen
      visible={visible}
      isArabic={isArabic}
      title={t("المشترك", "Shared")}
      subtitle={t("مصروف يتقسم، أو مهمة تتبعت لحد — بمفتاح واحد.", "Split an expense or send a task, with one code.")}
      onClose={onClose}
    >
      <View style={S.card}>
        <Text style={S.label}>{t("ابعت دعوة", "Send an invite")}</Text>
        <View style={[S.row, { flexWrap: "wrap" }]}>
          {(["expense", "task"] as const).map((option) => (
            <Pressable key={option} onPress={() => setKind(option)} style={[S.chip, kind === option && S.chipActive]}>
              <Text style={[S.chipText, kind === option && S.chipTextActive]}>{option === "expense" ? t("مصروف مشترك", "Shared expense") : t("مهمة لحد", "Task for someone")}</Text>
            </Pressable>
          ))}
        </View>
        <TextInput value={title} onChangeText={setTitle} placeholder={t("اسم الحاجة (اختياري)", "What is it (optional)")} placeholderTextColor={D.mutedDeep} style={[S.input, { textAlign: isArabic ? "right" : "left" }]} />
        {kind === "expense" ? (
          <TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder={t("المبلغ بالجنيه", "Amount in EGP")} placeholderTextColor={D.mutedDeep} style={[S.input, { textAlign: isArabic ? "right" : "left" }]} />
        ) : null}
        <TextInput value={target} onChangeText={setTarget} placeholder={t("إيميل أو رقم موبايل", "Email or mobile number")} placeholderTextColor={D.mutedDeep} style={[S.input, { textAlign: isArabic ? "right" : "left" }]} autoCapitalize="none" />
        <Pressable onPress={() => { void create(); }} disabled={busy} style={[S.primary, busy && { opacity: 0.6 }]}>
          <Text style={S.primaryText}>{busy ? t("لحظة…", "One moment…") : t("ابعت الدعوة", "Send the invite")}</Text>
        </Pressable>
      </View>

      <View style={S.card}>
        <Text style={S.label}>{t("عندك كود؟ اكتبه هنا", "Got a code? Enter it")}</Text>
        <TextInput value={code} onChangeText={setCode} placeholder="ABCD2345" placeholderTextColor={D.mutedDeep} style={[S.input, { textAlign: "center", letterSpacing: 3 }]} autoCapitalize="characters" />
        <View style={[S.row, { gap: 8 }]}>
          <Pressable onPress={() => { void respond(true); }} disabled={busy} style={[S.primary, { flex: 1 }]}>
            <Text style={S.primaryText}>{t("أوافق", "Accept")}</Text>
          </Pressable>
          <Pressable onPress={() => { void respond(false); }} disabled={busy} style={[S.ghost, { flex: 1 }]}>
            <Text style={S.ghostText}>{t("أرفض", "Decline")}</Text>
          </Pressable>
        </View>
      </View>

      {note ? <Text style={[S.hint, { color: D.gold }]}>{note}</Text> : null}

      {onCreateList && onListLists ? (
        <View style={S.card}>
          <Text style={S.label}>{t("قوايم مشتركة", "Shared lists")}</Text>
          <Text style={S.hint}>{t("قائمة واحدة بينك وبين حد — أي طرف يضيف فيها، وتفضل موجودة.", "One list between you and someone else; either of you can add to it.")}</Text>
          <View style={{ flexDirection: "row-reverse", gap: 8 }}>
            <TextInput value={listName} onChangeText={setListName} placeholder={t("اسم القائمة", "List name")} placeholderTextColor={D.mutedDeep} style={[S.input, { flex: 1, textAlign: isArabic ? "right" : "left" }]} />
            <Pressable
              onPress={async () => {
                if (!listName.trim()) return;
                setBusy(true);
                try {
                  const list = await onCreateList({ name: listName.trim() });
                  if (list) { setLists((current) => [list, ...current]); setListName(""); setNote(t(`القائمة اتكريت. الكود: ${list.code}`, `List created. Code: ${list.code}`)); }
                } catch { setNote(t("مش قادر أكريت القائمة دلوقتي.", "Could not create the list right now.")); }
                finally { setBusy(false); }
              }}
              accessibilityRole="button"
              accessibilityLabel={t("أنشئ قائمة", "Create list")}
              style={({ pressed }) => [S.primary, { paddingHorizontal: 14 }, pressed && { opacity: 0.8 }]}
            >
              <Text style={S.primaryText}>{t("أنشئ", "Create")}</Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: "row-reverse", gap: 8 }}>
            <TextInput value={listCode} onChangeText={setListCode} placeholder={t("كود قائمة عندك؟", "Got a list code?")} placeholderTextColor={D.mutedDeep} autoCapitalize="characters" style={[S.input, { flex: 1, textAlign: "center", letterSpacing: 2 }]} />
            <Pressable
              onPress={async () => {
                if (!listCode.trim() || !onJoinList) return;
                setBusy(true);
                try {
                  const list = await onJoinList({ code: listCode.trim().toUpperCase() });
                  if (list) { setLists((current) => current.some((entry) => entry.id === list.id) ? current : [list, ...current]); setListCode(""); setNote(t("انضميت للقائمة.", "You joined the list.")); }
                  else setNote(t("مفيش قائمة بالكود ده.", "No list with that code."));
                } catch { setNote(t("الكود مش مظبوط أو القائمة مش موجودة.", "That code is not right or the list is gone.")); }
                finally { setBusy(false); }
              }}
              accessibilityRole="button"
              accessibilityLabel={t("انضم بكود", "Join with a code")}
              style={({ pressed }) => [S.ghost, { paddingHorizontal: 14 }, pressed && { opacity: 0.8 }]}
            >
              <Text style={S.ghostText}>{t("انضم", "Join")}</Text>
            </Pressable>
          </View>

          {lists.map((list) => (
            <View key={list.id} style={{ borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.08)", paddingTop: 10, marginTop: 6, gap: 6 }}>
              <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }}>
                <Text style={{ color: D.ink, fontSize: 13, fontWeight: "900", textAlign: "right", flex: 1 }} numberOfLines={1}>{list.name}</Text>
                <Text style={S.hint}>{t("كود", "code")} {list.code}</Text>
              </View>
              <Text style={S.hint}>{t(`${list.members.length} أعضاء · ${list.items.length} بند`, `${list.members.length} members · ${list.items.length} items`)}</Text>
              {list.items.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={async () => { if (!onToggleListItem) return; try { const next = await onToggleListItem({ listId: list.id, itemId: item.id }); if (next) setLists((current) => current.map((entry) => entry.id === next.id ? next : entry)); } catch { setNote(t("مش قادر أعدّل البند دلوقتي.", "Could not change the item right now.")); } }}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: item.done }}
                  accessibilityLabel={item.text}
                  style={({ pressed }) => [{ flexDirection: "row-reverse", alignItems: "center", gap: 7 }, pressed && { opacity: 0.8 }]}
                >
                  <Text style={{ color: item.done ? D.accentSoft : D.muted, fontSize: 13, fontWeight: "900" }}>{item.done ? "✓" : "○"}</Text>
                  <Text style={{ flex: 1, color: item.done ? D.muted : D.ink, fontSize: 12, fontWeight: "700", textAlign: "right", textDecorationLine: item.done ? "line-through" : "none" }} numberOfLines={1}>{item.text}</Text>
                  {item.amount !== null ? <Text style={{ color: D.gold, fontSize: 11, fontWeight: "900" }}>{item.amount} ج.م</Text> : null}
                </Pressable>
              ))}
              <View style={{ flexDirection: "row-reverse", gap: 8 }}>
                <TextInput
                  value={itemDrafts[list.id] ?? ""}
                  onChangeText={(value) => setItemDrafts((current) => ({ ...current, [list.id]: value }))}
                  placeholder={t("أضف بند للقائمة", "Add an item")}
                  placeholderTextColor={D.mutedDeep}
                  style={[S.input, { flex: 1, textAlign: isArabic ? "right" : "left" }]}
                />
                <Pressable
                  onPress={async () => {
                    const text = (itemDrafts[list.id] ?? "").trim();
                    if (!text || !onAddListItem) return;
                    try {
                      const next = await onAddListItem({ listId: list.id, text });
                      if (next) { setLists((current) => current.map((entry) => entry.id === next.id ? next : entry)); setItemDrafts((current) => ({ ...current, [list.id]: "" })); }
                    } catch { setNote(t("مش قادر أضيف البند دلوقتي.", "Could not add the item right now.")); }
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={t("إضافة البند", "Add the item")}
                  style={({ pressed }) => [S.primary, { paddingHorizontal: 14 }, pressed && { opacity: 0.8 }]}
                >
                  <Text style={S.primaryText}>{t("إضافة", "Add")}</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      ) : null}

      <View style={S.card}>
        <View style={[S.row, { justifyContent: "space-between" }]}>
          <Text style={S.label}>{t("دعواتك", "Your invites")}</Text>
          <Pressable onPress={() => { void refresh(); }} disabled={busy}>
            <Text style={[S.chipText, { color: D.accent }]}>{t("تحديث", "Refresh")}</Text>
          </Pressable>
        </View>
        {invites.length === 0 ? <Text style={S.hint}>{t("مفيش دعوات لسه. اضغط «تحديث» بعد ما تبعت واحدة.", "No invites yet. Tap refresh after sending one.")}</Text> : null}
        {invites.map((invite) => {
          const mine = invite.ownerEmail === (myIdentity || myEmail.toLowerCase());
          const owner = friendlyShareIdentity(invite.ownerEmail) ?? t("مشارك تاني", "another member");
          const payload = (invite.payload ?? {}) as { title?: string; amount?: number };
          return (
            <View key={invite.id} style={{ borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.08)", paddingTop: 8, gap: 4 }}>
              <Text style={{ color: D.ink, fontSize: 12, fontWeight: "800", textAlign: isArabic ? "right" : "left" }}>
                {payload.title || (invite.kind === "expense" ? t("مصروف", "Expense") : t("مهمة", "Task"))}
                {payload.amount ? ` · ${payload.amount} ج.م` : ""}
              </Text>
              <Text style={S.hint}>
                {mine ? t("بعتها لـ", "sent to") : t("جاية من", "from")} {mine ? invite.targetValue : owner} · {STATUS_AR[invite.status]} · {t("كود", "code")} {invite.code}
              </Text>
              {invite.participants.length ? (
                <Text style={S.hint}>
                  {invite.participants.map((person) => `${person.email}${person.shareAmount !== null ? ` (${person.shareAmount} ج.م)` : ""}${person.settled ? " ✓" : ""}`).join(" · ")}
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>
    </ToolScreen>
  );
}
