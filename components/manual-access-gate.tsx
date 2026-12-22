import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Image } from "expo-image";
import { useState } from "react";
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { ManualProfileSession } from "@/lib/manual-session";
import { arabicDigits } from "@/lib/prayer-times";
import { classifyManualRegistrationError } from "@/lib/manual-registration-error";
import { ONBOARDING_TOUR, type OnboardingTourSlide } from "@/lib/onboarding-tour";
import { trpc } from "@/lib/trpc";
import { normalizeNumericInput, parseAgeInput } from "../shared/telegram-recovery-input";
import { D } from "@/lib/design-tokens";

type Mode = "welcome" | "access" | "register" | "login" | "forgot" | "reset" | "linkTelegram";
type Props = { welcomeSeen: boolean; onWelcomeSeen: () => void; onAuthenticated: (profile: ManualProfileSession) => void };

const palette = { canvas: D.bg, card: D.panelAlt, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, border: D.border, error: D.danger };

function keepSupportedDigits(value: string, maxLength: number) {
  return value.normalize("NFKC").replace(/[^0-9٠-٩۰-۹]/g, "").slice(0, maxLength);
}

function registrationErrorMessage(error: unknown) {
  switch (classifyManualRegistrationError(error)) {
    case "conflict": return "هذا البريد مسجّل بالفعل. استخدم تسجيل الدخول أو بريدًا آخر.";
    case "ip_limit": return "لا يمكن إنشاء أكثر من حسابين من نفس الشبكة. تواصل مع الإدارة إذا كان هذا خطأ.";
    case "migration": return "بيانات التسجيل على الخادم تحتاج تحديثًا. حاول لاحقًا أو تواصل مع الإدارة.";
    case "server_update": return "الخادم الحالي يحتاج تحديثًا لقبول العمر بدل تاريخ الميلاد؛ البريد الذي أدخلته ليس سبب الخطأ.";
    case "service": return "تعذر الاتصال بخدمة الحسابات الآن. تحقق من الإنترنت وحاول لاحقًا.";
    case "validation": return "تحقق من الاسم والعمر والهاتف والبريد وكلمة السر.";
    default: return "تعذر إنشاء الحساب الآن. حاول مرة أخرى لاحقًا.";
  }
}

export function ManualAccessGate({ welcomeSeen, onWelcomeSeen, onAuthenticated }: Props) {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>(welcomeSeen ? "access" : "welcome");
  const [welcomeIndex, setWelcomeIndex] = useState(0);
  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [secondaryContact, setSecondaryContact] = useState("");
  const [pin, setPin] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [telegramLink, setTelegramLink] = useState<{ code: string; botUsername: string } | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const register = trpc.manualAuth.register.useMutation();
  const login = trpc.manualAuth.login.useMutation();
  const requestReset = trpc.manualAuth.requestTelegramPasswordReset.useMutation();
  const confirmReset = trpc.manualAuth.confirmTelegramPasswordReset.useMutation();
  const beginTelegramLink = trpc.manualAuth.beginTelegramLink.useMutation();
  const busy = register.isPending || login.isPending || requestReset.isPending || confirmReset.isPending || beginTelegramLink.isPending;

  const enterAccess = () => { onWelcomeSeen(); setMode("access"); };
  const complete = (profile: ManualProfileSession) => { onWelcomeSeen(); onAuthenticated(profile); };
  const submitRegister = async () => {
    setError("");
    const parsedAge = parseAgeInput(age);
    const normalizedPin = normalizeNumericInput(pin);
    const normalizedConfirmation = normalizeNumericInput(passwordConfirmation);
    if (parsedAge === null) { setError("اكتب العمر بالأرقام من 13 إلى 120."); return; }
    if (normalizedPin.length !== 6) { setError("كلمة السر يجب أن تتكون من 6 أرقام."); return; }
    if (normalizedPin !== normalizedConfirmation) { setError("تأكيد كلمة السر لا يطابق كلمة السر."); return; }
    try {
      const profile = await register.mutateAsync({ fullName, age: parsedAge, email, phone, secondaryContact: secondaryContact || undefined, pin: normalizedPin, passwordConfirmation: normalizedConfirmation });
      complete(profile);
    } catch (err) {
      setError(registrationErrorMessage(err));
    }
  };
  const submitLogin = async () => {
    setError("");
    try {
      const profile = await login.mutateAsync({ email, pin });
      complete(profile);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      setError(
        /restricted by the administrator|suspended/i.test(message)
          ? "الحساب موقوف مؤقتًا. تواصل مع إدارة OMNI LIFE لتفعيله تاني."
          : "البريد الإلكتروني أو كلمة السر غير صحيحة.",
      );
    }
  };
  const submitResetRequest = async () => {
    setError("");
    try {
      await requestReset.mutateAsync({ email });
      setMode("reset");
    } catch {
      setError("تحقق من البريد الإلكتروني وحاول مرة أخرى.");
    }
  };
  const submitResetConfirmation = async () => {
    setError("");
    try {
      const profile = await confirmReset.mutateAsync({ email, code: recoveryCode, pin, passwordConfirmation });
      complete(profile);
    } catch {
      setError("رمز الاسترداد غير صحيح أو انتهت صلاحيته.");
    }
  };
  const submitTelegramLink = async () => {
    setError("");
    try {
      const link = await beginTelegramLink.mutateAsync({ email, pin });
      setTelegramLink(link);
    } catch {
      setError("تعذر بدء ربط Telegram. تحقق من بيانات الدخول.");
    }
  };
  const openTelegramLink = async () => {
    if (!telegramLink) return;
    await Linking.openURL(`https://t.me/${telegramLink.botUsername}?start=link_${telegramLink.code}`);
  };

  return <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === "ios" ? "padding" : undefined}>
    <ScrollView contentContainerStyle={[styles.content, { paddingTop: Math.max(insets.top, 24), paddingBottom: Math.max(insets.bottom, 28) }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <Image source={require("@/assets/images/icon.png")} style={styles.logo} contentFit="contain" />
      {mode === "welcome" ? <Welcome slide={ONBOARDING_TOUR[welcomeIndex]} index={welcomeIndex} count={ONBOARDING_TOUR.length} onNext={() => welcomeIndex === ONBOARDING_TOUR.length - 1 ? enterAccess() : setWelcomeIndex((index) => index + 1)} onSkip={enterAccess} /> : null}
      {mode === "access" ? <View style={styles.accessCard}><Text style={styles.title}>جاهز لبدء يومك؟</Text><Text style={styles.copy}>أنشئ ملفك مرة واحدة ثم عد إليه بسهولة في كل مرة تفتح فيها OMNI LIFE.</Text><Primary label="إنشاء حساب جديد" icon="person-add-alt-1" onPress={() => setMode("register")} /><Secondary label="لدي حساب — تسجيل الدخول" onPress={() => setMode("login")} /><Secondary label="ربط حساب Telegram" onPress={() => setMode("linkTelegram")} /></View> : null}
      {mode === "register" ? <View style={styles.formCard}><FormHeading title="إنشاء ملفك الشخصي" onBack={() => setMode("access")} /><FormInput label="الاسم الكامل" value={fullName} onChangeText={setFullName} autoCapitalize="words" /><FormInput label="العمر" hint="من 13 إلى 120 — اكتب 31 أو 31" value={age} onChangeText={(value) => setAge(keepSupportedDigits(value, 3))} keyboardType="number-pad" maxLength={3} placeholder="31" /><FormInput label="البريد الإلكتروني" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="you@example.com" /><FormInput label="رقم الهاتف" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+20 100 000 0000" /><FormInput label="وسيلة تواصل أخرى — اختياري" value={secondaryContact} onChangeText={setSecondaryContact} placeholder="واتساب أو حساب تواصل" /><FormInput label="كلمة السر من 6 أرقام" value={pin} onChangeText={(value) => setPin(keepSupportedDigits(value, 6))} keyboardType="number-pad" secureTextEntry={!showPassword} onTogglePassword={() => setShowPassword((value) => !value)} passwordVisible={showPassword} maxLength={6} placeholder="••••••" /><FormInput label="تأكيد كلمة السر" value={passwordConfirmation} onChangeText={(value) => setPasswordConfirmation(keepSupportedDigits(value, 6))} keyboardType="number-pad" secureTextEntry={!showPassword} onTogglePassword={() => setShowPassword((value) => !value)} passwordVisible={showPassword} maxLength={6} placeholder="••••••" />{error ? <Text style={styles.error}>{error}</Text> : null}<Primary label={busy ? "جارٍ إنشاء الحساب…" : "إنشاء الحساب"} icon="arrow-back" onPress={submitRegister} disabled={busy} /></View> : null}
      {mode === "login" ? <View style={styles.formCard}><FormHeading title="تسجيل الدخول" onBack={() => setMode("access")} /><FormInput label="البريد الإلكتروني" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="you@example.com" /><FormInput label="كلمة السر من 6 أرقام" value={pin} onChangeText={setPin} keyboardType="number-pad" secureTextEntry={!showPassword} onTogglePassword={() => setShowPassword((value) => !value)} passwordVisible={showPassword} maxLength={6} placeholder="••••••" />{error ? <Text style={styles.error}>{error}</Text> : null}<Primary label={busy ? "جارٍ الدخول…" : "تسجيل الدخول"} icon="login" onPress={submitLogin} disabled={busy} /><Secondary label="نسيت كلمة السر؟" onPress={() => { setError(""); setMode("forgot"); }} /><Secondary label="ربط حساب Telegram" onPress={() => { setError(""); setMode("linkTelegram"); }} /><Secondary label="إنشاء حساب جديد" onPress={() => setMode("register")} /></View> : null}
      {mode === "forgot" ? <View style={styles.formCard}><FormHeading title="استعادة كلمة السر" onBack={() => setMode("login")} /><Text style={styles.copy}>سنرسل رمزًا لمرة واحدة إلى Telegram المرتبط بحسابك. لن تظهر أي كلمة سر سابقة.</Text><FormInput label="البريد الإلكتروني" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="you@example.com" />{error ? <Text style={styles.error}>{error}</Text> : null}<Primary label={busy ? "جارٍ إرسال الرمز…" : "أرسل رمز الاسترداد عبر Telegram"} icon="send" onPress={submitResetRequest} disabled={busy} /><Secondary label="العودة لتسجيل الدخول" onPress={() => setMode("login")} /></View> : null}
      {mode === "reset" ? <View style={styles.formCard}><FormHeading title="تعيين كلمة سر جديدة" onBack={() => setMode("forgot")} /><Text style={styles.copy}>أدخل الرمز الذي وصلك على Telegram، ثم اختر كلمة سر جديدة من 6 أرقام.</Text><FormInput label="البريد الإلكتروني" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="you@example.com" /><FormInput label="رمز الاسترداد" value={recoveryCode} onChangeText={setRecoveryCode} keyboardType="number-pad" maxLength={6} placeholder="••••••" /><FormInput label="كلمة السر الجديدة" value={pin} onChangeText={setPin} keyboardType="number-pad" secureTextEntry={!showPassword} onTogglePassword={() => setShowPassword((value) => !value)} passwordVisible={showPassword} maxLength={6} placeholder="••••••" /><FormInput label="تأكيد كلمة السر الجديدة" value={passwordConfirmation} onChangeText={setPasswordConfirmation} keyboardType="number-pad" secureTextEntry={!showPassword} onTogglePassword={() => setShowPassword((value) => !value)} passwordVisible={showPassword} maxLength={6} placeholder="••••••" />{error ? <Text style={styles.error}>{error}</Text> : null}<Primary label={busy ? "جارٍ التحديث…" : "تحديث كلمة السر"} icon="lock-reset" onPress={submitResetConfirmation} disabled={busy} /></View> : null}
      {mode === "linkTelegram" ? <View style={styles.formCard}><FormHeading title="ربط حساب Telegram" onBack={() => { setTelegramLink(null); setMode("access"); }} />{telegramLink ? <><Text style={styles.copy}>افتح Telegram لإكمال الربط. رمز الربط صالح لمدة 10 دقائق.</Text><View style={styles.codeBox}><Text style={styles.codeText}>{telegramLink.code}</Text></View><Primary label="فتح Telegram وربط الحساب" icon="telegram" onPress={openTelegramLink} /><Secondary label="إلغاء" onPress={() => { setTelegramLink(null); setMode("access"); }} /></> : <><Text style={styles.copy}>سجل دخولك مرة واحدة لربط محادثة Telegram بحسابك. بعدها يمكنك استعادة كلمة السر بأمان من خلال البوت.</Text><FormInput label="البريد الإلكتروني" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="you@example.com" /><FormInput label="كلمة السر من 6 أرقام" value={pin} onChangeText={setPin} keyboardType="number-pad" secureTextEntry={!showPassword} onTogglePassword={() => setShowPassword((value) => !value)} passwordVisible={showPassword} maxLength={6} placeholder="••••••" />{error ? <Text style={styles.error}>{error}</Text> : null}<Primary label={busy ? "جارٍ إنشاء رابط الربط…" : "إنشاء رابط ربط Telegram"} icon="link" onPress={submitTelegramLink} disabled={busy} /></>}</View> : null}
    </ScrollView>
  </KeyboardAvoidingView>;
}

function Welcome({ slide, index, count, onNext, onSkip }: { slide: OnboardingTourSlide; index: number; count: number; onNext: () => void; onSkip: () => void }) { return <View style={styles.welcomeCard} accessibilityLabel={`جولة تعريفية، الخطوة ${arabicDigits(index + 1)} من ${arabicDigits(count)}`}><View style={styles.welcomeIcon}><MaterialIcons name={slide.icon as keyof typeof MaterialIcons.glyphMap} size={34} color={palette.cyan} /></View><Text style={styles.stepLabel}>{`الخطوة ${arabicDigits(index + 1)} من ${arabicDigits(count)}`}</Text><Text style={styles.title}>{slide.title}</Text><Text style={styles.copy}>{slide.text}</Text><View style={styles.highlights}>{slide.highlights.map((item) => <View key={item} style={styles.highlight}><Text style={styles.highlightText}>{item}</Text><MaterialIcons name="check-circle" size={13} color={palette.emerald} /></View>)}</View><View style={styles.dots}>{Array.from({ length: count }, (_, item) => <View key={item} style={[styles.dot, item === index && styles.dotActive]} />)}</View><Primary label={index === count - 1 ? "إنشاء حساب والبدء" : "التالي"} icon="arrow-back" onPress={onNext} /><Secondary label="تخطي الجولة" onPress={onSkip} /></View>; }
function FormHeading({ title, onBack }: { title: string; onBack: () => void }) { return <View style={styles.formHead}><Pressable onPress={onBack} style={({ pressed }) => [styles.back, pressed && styles.pressed]}><MaterialIcons name="arrow-forward" size={20} color={palette.cyan} /></Pressable><Text style={styles.formTitle}>{title}</Text></View>; }
function FormInput({ label, hint, onTogglePassword, passwordVisible, ...props }: { label: string; hint?: string; onTogglePassword?: () => void; passwordVisible?: boolean } & React.ComponentProps<typeof TextInput>) { return <View style={styles.field}><Text style={styles.label}>{label}{hint ? <Text style={styles.hint}> · {hint}</Text> : null}</Text><View style={styles.inputWrap}><TextInput {...props} style={[styles.input, onTogglePassword && styles.passwordInput]} placeholderTextColor="#6F8399" textAlign="right" returnKeyType="next" />{onTogglePassword ? <Pressable onPress={onTogglePassword} style={({ pressed }) => [styles.visibilityButton, pressed && styles.pressed]}><MaterialIcons name={passwordVisible ? "visibility-off" : "visibility"} size={19} color={palette.cyan} /></Pressable> : null}</View></View>; }
function Primary({ label, icon, onPress, disabled = false }: { label: string; icon: keyof typeof MaterialIcons.glyphMap; onPress: () => void; disabled?: boolean }) { return <Pressable disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.primary, (pressed || disabled) && styles.pressed]}><Text style={styles.primaryText}>{label}</Text><MaterialIcons name={icon} size={19} color={palette.canvas} /></Pressable>; }
function Secondary({ label, onPress }: { label: string; onPress: () => void }) { return <Pressable onPress={onPress} style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}><Text style={styles.secondaryText}>{label}</Text></Pressable>; }

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.canvas }, content: { flexGrow: 1, paddingHorizontal: 20, alignItems: "center", justifyContent: "center", gap: 18 }, logo: { width: 106, height: 106, borderRadius: 28, backgroundColor: "#FFF" }, welcomeCard: { width: "100%", padding: 22, alignItems: "center", borderRadius: 24, backgroundColor: palette.card, borderWidth: 1, borderColor: "rgba(45,212,191,0.28)" }, welcomeIcon: { width: 76, height: 76, borderRadius: 25, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.12)", marginBottom: 12 }, stepLabel: { color: palette.cyan, fontSize: 12, fontWeight: "900", marginBottom: 7 }, title: { color: palette.ink, fontSize: 20, lineHeight: 29, fontWeight: "900", textAlign: "center" }, copy: { color: palette.muted, fontSize: 12, lineHeight: 20, marginTop: 9, marginBottom: 14, textAlign: "center" }, highlights: { width: "100%", gap: 7, marginBottom: 18 }, highlight: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 6, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 11, backgroundColor: "rgba(94,234,212,0.08)" }, highlightText: { color: palette.ink, fontSize: 12, fontWeight: "800", textAlign: "right" }, dots: { flexDirection: "row", gap: 6, marginBottom: 20 }, dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#2A4159" }, dotActive: { width: 22, backgroundColor: palette.cyan }, accessCard: { width: "100%", alignItems: "center", padding: 22, borderRadius: 24, backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border }, formCard: { width: "100%", padding: 16, borderRadius: 22, backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, gap: 12 }, formHead: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 3 }, formTitle: { color: palette.ink, fontSize: 20, fontWeight: "900", flex: 1, textAlign: "right" }, back: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.10)" }, field: { gap: 6 }, label: { color: palette.ink, fontSize: 12, fontWeight: "800", textAlign: "right" }, hint: { color: palette.muted, fontWeight: "600" }, inputWrap: { position: "relative", justifyContent: "center" }, input: { minHeight: 46, borderRadius: 12, paddingHorizontal: 12, color: palette.ink, backgroundColor: "#071522", borderWidth: 1, borderColor: palette.border, fontSize: 12 }, passwordInput: { paddingLeft: 46 }, visibilityButton: { position: "absolute", left: 8, width: 34, height: 34, borderRadius: 9, alignItems: "center", justifyContent: "center" }, primary: { width: "100%", minHeight: 48, marginTop: 4, paddingHorizontal: 15, borderRadius: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: palette.cyan }, primaryText: { color: palette.canvas, fontSize: 12, fontWeight: "900" }, secondary: { minHeight: 40, justifyContent: "center", alignItems: "center", marginTop: 4 }, secondaryText: { color: palette.cyan, fontSize: 12, fontWeight: "900" }, error: { color: palette.error, fontSize: 10, lineHeight: 15, textAlign: "right" }, codeBox: { minHeight: 54, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.10)", borderWidth: 1, borderColor: "rgba(45,212,191,0.30)" }, codeText: { color: palette.cyan, letterSpacing: 3, fontSize: 20, fontWeight: "900" }, pressed: { opacity: 0.72, transform: [{ scale: 0.98 }] },
});
