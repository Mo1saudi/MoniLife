import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { friendlyShareIdentity } from "@/lib/share-identity";
import { ToolScreen, toolStyles as S } from "@/components/tool-screen";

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
};

const STATUS_AR: Record<ShareInviteView["status"], string> = {
  pending: "مستنية الرد",
  accepted: "اتقبلت",
  declined: "اترفضت",
  revoked: "اتلغت",
};

export function SharingView({ visible, isArabic, myEmail, myIdentity, onClose, onCreate, onList, onRespond }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [kind, setKind] = useState<"expense" | "task">("expense");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [target, setTarget] = useState("");
  const [code, setCode] = useState("");
  const [invites, setInvites] = useState<ShareInviteView[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    setBusy(true);
    try {
      setInvites(await onList());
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
        <TextInput value={title} onChangeText={setTitle} placeholder={t("اسم الحاجة (اختياري)", "What is it (optional)")} placeholderTextColor="#5C7387" style={[S.input, { textAlign: isArabic ? "right" : "left" }]} />
        {kind === "expense" ? (
          <TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder={t("المبلغ بالجنيه", "Amount in EGP")} placeholderTextColor="#5C7387" style={[S.input, { textAlign: isArabic ? "right" : "left" }]} />
        ) : null}
        <TextInput value={target} onChangeText={setTarget} placeholder={t("إيميل أو رقم موبايل", "Email or mobile number")} placeholderTextColor="#5C7387" style={[S.input, { textAlign: isArabic ? "right" : "left" }]} autoCapitalize="none" />
        <Pressable onPress={() => { void create(); }} disabled={busy} style={[S.primary, busy && { opacity: 0.6 }]}>
          <Text style={S.primaryText}>{busy ? t("لحظة…", "One moment…") : t("ابعت الدعوة", "Send the invite")}</Text>
        </Pressable>
      </View>

      <View style={S.card}>
        <Text style={S.label}>{t("عندك كود؟ اكتبه هنا", "Got a code? Enter it")}</Text>
        <TextInput value={code} onChangeText={setCode} placeholder="ABCD2345" placeholderTextColor="#5C7387" style={[S.input, { textAlign: "center", letterSpacing: 3 }]} autoCapitalize="characters" />
        <View style={[S.row, { gap: 8 }]}>
          <Pressable onPress={() => { void respond(true); }} disabled={busy} style={[S.primary, { flex: 1 }]}>
            <Text style={S.primaryText}>{t("أوافق", "Accept")}</Text>
          </Pressable>
          <Pressable onPress={() => { void respond(false); }} disabled={busy} style={[S.ghost, { flex: 1 }]}>
            <Text style={S.ghostText}>{t("أرفض", "Decline")}</Text>
          </Pressable>
        </View>
      </View>

      {note ? <Text style={[S.hint, { color: "#F2C14E" }]}>{note}</Text> : null}

      <View style={S.card}>
        <View style={[S.row, { justifyContent: "space-between" }]}>
          <Text style={S.label}>{t("دعواتك", "Your invites")}</Text>
          <Pressable onPress={() => { void refresh(); }} disabled={busy}>
            <Text style={[S.chipText, { color: "#2DD4BF" }]}>{t("تحديث", "Refresh")}</Text>
          </Pressable>
        </View>
        {invites.length === 0 ? <Text style={S.hint}>{t("مفيش دعوات لسه. اضغط «تحديث» بعد ما تبعت واحدة.", "No invites yet. Tap refresh after sending one.")}</Text> : null}
        {invites.map((invite) => {
          const mine = invite.ownerEmail === (myIdentity || myEmail.toLowerCase());
          const owner = friendlyShareIdentity(invite.ownerEmail) ?? t("مشارك تاني", "another member");
          const payload = (invite.payload ?? {}) as { title?: string; amount?: number };
          return (
            <View key={invite.id} style={{ borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.08)", paddingTop: 8, gap: 4 }}>
              <Text style={{ color: "#EAF7F8", fontSize: 12, fontWeight: "800", textAlign: isArabic ? "right" : "left" }}>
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
