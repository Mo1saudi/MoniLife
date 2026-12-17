import { PermissionsAndroid, Platform } from "react-native";
import { parseBankSms } from "./bank-sms-parser";

export type BankSmsTransaction = NonNullable<ReturnType<typeof parseBankSms>>;
type DeviceSms = { _id?: number | string; address?: string; date?: number | string; body?: string };
export type SmsPermissionStatus = "granted" | "denied" | "restricted" | "unsupported";
export type SmsScanResult = { status: "imported"; transactions: BankSmsTransaction[]; scanned: number } | { status: "unsupported" | "unavailable" | "denied" | "restricted" | "failed"; transactions: []; scanned: 0 };

export async function requestBankSmsPermission(): Promise<SmsPermissionStatus> { if (Platform.OS !== "android") return "unsupported"; const current = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_SMS); if (current) return "granted"; const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.READ_SMS, { title: "تتبع المصروفات عبر الرسائل البنكية", message: "سيحلل OMNI LIFE الرسائل البنكية المحلية لاستخراج المعاملات البنكية فقط. لا يرسل أو يحذف أي رسالة، ولن يعمل إلا بعد موافقتك.", buttonPositive: "السماح", buttonNegative: "ليس الآن" }); if (result === PermissionsAndroid.RESULTS.GRANTED) return "granted"; if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) return "restricted"; return "denied"; }
function listSms(filter: Record<string, unknown>): Promise<DeviceSms[]> { return new Promise((resolve, reject) => { try { const SmsAndroid = require("react-native-get-sms-android"); if (!SmsAndroid?.list) { resolve([]); return; } SmsAndroid.list(JSON.stringify(filter), (error: unknown) => reject(error), (_count: number, messages: string) => { try { resolve(JSON.parse(messages) as DeviceSms[]); } catch (error) { reject(error); } }); } catch (error) { reject(error); } }); }
/** Reads a bank-keyword-filtered slice of the Android inbox (the last twelve months) after explicit consent. */
export async function scanRecentBankSms(): Promise<SmsScanResult> { if (Platform.OS !== "android") return { status: "unsupported", transactions: [], scanned: 0 }; const permission = await requestBankSmsPermission(); if (permission !== "granted") return { status: permission, transactions: [], scanned: 0 }; try { // A full year of history: a yearly view needs the older months, and the keyword filter keeps the slice small.
    const messages = await listSms({ box: "inbox", minDate: Date.now() - 365 * 24 * 60 * 60 * 1000, bodyRegex: "(?i).*(cib|nbe|banque misr|بنك مصر|qnb|alexbank|hsbc|adib|banque du caire|بنك القاهرة|instapay|انستاباي|إنستاباي|fawry|فوري|vodafone cash|فودافون كاش|etisalat cash|اتصالات كاش|orange cash|أورنج كاش|اورنج كاش|telda|تيلدا|meeza|ميزة|we pay|valu|فاليو|aman|أمان|masary|مصاري|بنك|مصرف|محفظة|بطاقة|رصيد|حساب).*", indexFrom: 0, maxCount: 400 }); const transactions = messages.map(parseBankSms).filter((item): item is BankSmsTransaction => Boolean(item)); return { status: "imported", transactions, scanned: messages.length }; } catch (error) { console.warn("[BankSms] Local scan failed", error); return { status: "failed", transactions: [], scanned: 0 }; } }

type LiveSmsBridge = {
  setSmsReceiverEnabledAsync: (enabled: boolean) => Promise<boolean>;
  drainIncomingSmsAsync: () => Promise<string>;
};

function liveBridge(): LiveSmsBridge | null {
  if (Platform.OS !== "android") return null;
  try {
    return require("../modules/expo-focus-dnd").default as LiveSmsBridge;
  } catch {
    return null;
  }
}

/** Turns the native incoming-SMS receiver on or off. It only listens while the tracker is enabled. */
export async function setLiveSmsReceiverEnabled(enabled: boolean): Promise<boolean> {
  const bridge = liveBridge();
  if (!bridge?.setSmsReceiverEnabledAsync) return false;
  try {
    return await bridge.setSmsReceiverEnabledAsync(enabled);
  } catch {
    return false;
  }
}

/** Drains messages the native receiver captured since the last read and keeps only bank transactions. */
export async function consumeLiveBankSms(): Promise<BankSmsTransaction[]> {
  const bridge = liveBridge();
  if (!bridge?.drainIncomingSmsAsync) return [];
  try {
    const raw = await bridge.drainIncomingSmsAsync();
    const messages = JSON.parse(raw) as DeviceSms[];
    if (!Array.isArray(messages)) return [];
    return messages.map(parseBankSms).filter((item): item is BankSmsTransaction => Boolean(item));
  } catch {
    return [];
  }
}
