import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { DEFAULT_SLEEP_MODE_PREFERENCES, isSleepModeActive, normalizeSleepModePreferences, type SleepModePreferences } from "./sleep-mode";
import { normalizeAndroidNotificationColor } from "./notification-color";
import { D } from "@/lib/design-tokens";

export type NotificationSoundSection = "tasks" | "habits" | "finance" | "persona" | "evening" | "admin";
export type NotificationSoundVariant = 0 | 1 | 2;
export type SoundPreferences = { useCustomSounds: boolean; sleepMode: SleepModePreferences };
export const OMNI_HIGH_PRIORITY_CHANNEL = "omni-life-high-priority-v2";
/**
 * Bumped whenever the bundled sound files change. Android freezes a channel's sound the
 * first time the channel is created, so a new version must use new channel ids or the
 * phone keeps playing the previous set. Legacy channels are deleted on startup.
 */
export const NOTIFICATION_SOUND_SET_VERSION = "v2";
const LEGACY_CHANNEL_IDS = ["omni-life-high-priority"];
export const SHORT_NOTIFICATION_EFFECT_DURATION_SECONDS = 1.7;

export const SOUND_PREFERENCES_STORAGE_KEY = "omni-life:notification-sounds:v1";
export const DEFAULT_SOUND_PREFERENCES: SoundPreferences = { useCustomSounds: true, sleepMode: DEFAULT_SLEEP_MODE_PREFERENCES };

const SOUND_SIGNATURES: Record<NotificationSoundSection, { channelId: string; channelName: string; description: string; lightColor: string; fileName: string; quietFileName: string; vibration: number[]; durationSeconds: number; asset: number; quietAsset: number }> = {
  tasks: { channelId: "omni-life-tasks", channelName: "OMNI LIFE · المهام والتركيز", description: "تذكيرات المهام وجلسات التركيز المهمة.", lightColor: D.accent, fileName: "sound_tasks_v2.wav", quietFileName: "sound_tasks_sleep_v2.wav", vibration: [0, 90, 70, 90], durationSeconds: SHORT_NOTIFICATION_EFFECT_DURATION_SECONDS, asset: require("@/assets/audio/sound_tasks_v2.wav"), quietAsset: require("@/assets/audio/sound_tasks_sleep_v2.wav") },
  habits: { channelId: "omni-life-habits", channelName: "OMNI LIFE · العادات اليومية", description: "تذكيرات العادات والمتابعة اليومية.", lightColor: D.accentSoft, fileName: "sound_habits_v2.wav", quietFileName: "sound_habits_sleep_v2.wav", vibration: [0, 80, 90, 120], durationSeconds: SHORT_NOTIFICATION_EFFECT_DURATION_SECONDS, asset: require("@/assets/audio/sound_habits_v2.wav"), quietAsset: require("@/assets/audio/sound_habits_sleep_v2.wav") },
  finance: { channelId: "omni-life-finance", channelName: "OMNI LIFE · الماليات", description: "تنبيهات الإنفاق والميزانية والالتزامات المالية.", lightColor: D.gold, fileName: "sound_finance_v2.wav", quietFileName: "sound_finance_sleep_v2.wav", vibration: [0, 60, 70, 60], durationSeconds: SHORT_NOTIFICATION_EFFECT_DURATION_SECONDS, asset: require("@/assets/audio/sound_finance_v2.wav"), quietAsset: require("@/assets/audio/sound_finance_sleep_v2.wav") },
  persona: { channelId: "omni-life-persona", channelName: "OMNI LIFE · مساعدك اليومي", description: "الملخصات الذكية والمراجعات الأسبوعية.", lightColor: "#3F9C93", fileName: "sound_persona_v2.wav", quietFileName: "sound_persona_sleep_v2.wav", vibration: [0, 70, 130], durationSeconds: SHORT_NOTIFICATION_EFFECT_DURATION_SECONDS, asset: require("@/assets/audio/sound_persona_v2.wav"), quietAsset: require("@/assets/audio/sound_persona_sleep_v2.wav") },
  evening: { channelId: "omni-life-evening", channelName: "OMNI LIFE · إغلاق اليوم", description: "تنبيهات الهدوء والمراجعة المسائية.", lightColor: "#7DD3FC", fileName: "sound_evening_v2.wav", quietFileName: "sound_evening_sleep_v2.wav", vibration: [0, 55, 180], durationSeconds: SHORT_NOTIFICATION_EFFECT_DURATION_SECONDS, asset: require("@/assets/audio/sound_evening_v2.wav"), quietAsset: require("@/assets/audio/sound_evening_sleep_v2.wav") },
  admin: { channelId: "omni-life-admin", channelName: "OMNI LIFE · تحديثات الإدارة", description: "إعلانات وتحديثات الإدارة وحالة الاشتراك.", lightColor: "#ff8dc7", fileName: "sound_admin_v2.wav", quietFileName: "sound_admin_sleep_v2.wav", vibration: [0, 110, 90, 110], durationSeconds: SHORT_NOTIFICATION_EFFECT_DURATION_SECONDS, asset: require("@/assets/audio/sound_admin_v2.wav"), quietAsset: require("@/assets/audio/sound_admin_sleep_v2.wav") },
};

const SOUND_VARIANTS: Record<NotificationSoundSection, readonly [NotificationSoundSection, NotificationSoundSection, NotificationSoundSection]> = {
  tasks: ["tasks", "persona", "habits"], habits: ["habits", "evening", "tasks"], finance: ["finance", "admin", "persona"], persona: ["persona", "tasks", "evening"], evening: ["evening", "habits", "persona"], admin: ["admin", "finance", "tasks"],
};

let activePreferences: SoundPreferences = DEFAULT_SOUND_PREFERENCES;

export function getNotificationSoundSection(section?: NotificationSoundSection): NotificationSoundSection { return section ?? "tasks"; }
export function isVeryQuietSleepMode(at: Date = new Date()) { return isSleepModeActive(activePreferences.sleepMode, at); }
export function normalizeNotificationSoundVariant(value?: number): NotificationSoundVariant { return value === 1 || value === 2 ? value : 0; }
function soundSignatureForVariant(section: NotificationSoundSection, variant: NotificationSoundVariant) { return SOUND_SIGNATURES[SOUND_VARIANTS[section][variant]]; }
export function getSoundFile(section: NotificationSoundSection, at: Date = new Date(), variant: NotificationSoundVariant = 0) { const signature = soundSignatureForVariant(section, variant); return activePreferences.useCustomSounds ? (isVeryQuietSleepMode(at) ? signature.quietFileName : signature.fileName) : "default"; }
/**
 * في الوقت الهادي الإشعار بيروح على قناة صامتة (من غير صوت ولا اهتزاز)، وبره الوقت الهادي
 * بيرجع لنغمته العادية. الوقت الهادي بيتحدد من وضع النوم في الإعدادات.
 */
export function getSoundChannel(section: NotificationSoundSection, at: Date = new Date(), variant: NotificationSoundVariant = 0) {
  const quiet = isQuietHours(at);
  const mode = quiet ? "silent" : activePreferences.useCustomSounds ? "custom" : "system";
  return `${SOUND_SIGNATURES[section].channelId}-${NOTIFICATION_SOUND_SET_VERSION}-${mode}-${normalizeNotificationSoundVariant(variant)}`;
}

/** الوقت الهادي هو نفس نافذة وضع النوم، وبيتقرا في أي لحظة عشان يغطي الإشعارات المؤجلة كمان. */
export function isQuietHours(at: Date = new Date()) { return isSleepModeActive(activePreferences.sleepMode, at); }

export async function loadSoundPreferences(): Promise<SoundPreferences> {
  const stored = await AsyncStorage.getItem(SOUND_PREFERENCES_STORAGE_KEY);
  try { const parsed = stored ? JSON.parse(stored) as Partial<SoundPreferences> : {}; activePreferences = { ...DEFAULT_SOUND_PREFERENCES, ...parsed, sleepMode: normalizeSleepModePreferences(parsed.sleepMode) }; } catch { activePreferences = DEFAULT_SOUND_PREFERENCES; }
  await configureNotificationSoundChannels(activePreferences.useCustomSounds);
  return activePreferences;
}

export async function saveSoundPreferences(next: SoundPreferences) {
  activePreferences = { ...next, sleepMode: normalizeSleepModePreferences(next.sleepMode) };
  await AsyncStorage.setItem(SOUND_PREFERENCES_STORAGE_KEY, JSON.stringify(activePreferences));
  await configureNotificationSoundChannels(next.useCustomSounds);
}

export async function configureNotificationSoundChannels(useCustomSounds = activePreferences.useCustomSounds) {
  activePreferences = { ...activePreferences, useCustomSounds };
  if (Platform.OS !== "android") return;
  const channels = Object.entries(SOUND_SIGNATURES).flatMap(([section, signature]) => ([0, 1, 2] as const).flatMap((variant) => {
    const sound = soundSignatureForVariant(section as NotificationSoundSection, variant);
    const mode = useCustomSounds ? "custom" : "system";
    return [
      Notifications.setNotificationChannelAsync(`${signature.channelId}-${NOTIFICATION_SOUND_SET_VERSION}-${mode}-${variant}`, { name: signature.channelName, description: signature.description, importance: Notifications.AndroidImportance.MAX, sound: useCustomSounds ? sound.fileName : "default", enableVibrate: true, vibrationPattern: signature.vibration, enableLights: true, lightColor: normalizeAndroidNotificationColor(signature.lightColor, D.accent) ?? D.accent, showBadge: true }),
      Notifications.setNotificationChannelAsync(`${signature.channelId}-${NOTIFICATION_SOUND_SET_VERSION}-sleep-${variant}`, { name: `${signature.channelName} · Sleep Mode`, description: `وضع نوم هادئ جدًا · ${signature.description}`, importance: Notifications.AndroidImportance.LOW, sound: useCustomSounds ? sound.quietFileName : "default", enableVibrate: false, enableLights: false, showBadge: true }),
      // الوقت الهادي: الإشعار بيوصل ويبان، بس من غير أي صوت ولا اهتزاز.
      Notifications.setNotificationChannelAsync(`${signature.channelId}-${NOTIFICATION_SOUND_SET_VERSION}-silent-${variant}`, { name: `${signature.channelName} · Quiet hours`, description: `وقت هادئ — من غير صوت · ${signature.description}`, importance: Notifications.AndroidImportance.LOW, sound: null, enableVibrate: false, enableLights: false, showBadge: true }),
    ];
  }));
  // Remove every channel from the previous sound set so the phone can never fall back to it.
  const legacyChannels = [...LEGACY_CHANNEL_IDS];
  Object.values(SOUND_SIGNATURES).forEach((signature) => {
    [0, 1, 2].forEach((variant) => {
      ["custom", "sleep", "system"].forEach((mode) => legacyChannels.push(`${signature.channelId}-${mode}-${variant}`));
    });
  });
  await Promise.all(
    legacyChannels.map((channelId) => Notifications.deleteNotificationChannelAsync(channelId).catch(() => undefined)),
  );
  await Promise.all([...channels, Notifications.setNotificationChannelAsync(OMNI_HIGH_PRIORITY_CHANNEL, { name: "OMNI LIFE · Instant alerts", description: "Brief high-priority OMNI LIFE sound effects", importance: Notifications.AndroidImportance.MAX, sound: useCustomSounds ? SOUND_SIGNATURES.admin.fileName : "default", enableVibrate: true, vibrationPattern: [0, 90, 70, 90], enableLights: true, lightColor: normalizeAndroidNotificationColor(D.accent, D.accent) ?? D.accent, showBadge: true })]);
}

export async function previewNotificationSound(section: NotificationSoundSection, variant: NotificationSoundVariant = 0) {
  await setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
  const signature = soundSignatureForVariant(section, variant);
  const player = createAudioPlayer(isVeryQuietSleepMode() ? signature.quietAsset : signature.asset);
  player.seekTo(0);
  player.play();
  setTimeout(() => player.remove(), (signature.durationSeconds + 0.35) * 1_000);
}

export const SECTION_SOUND_SIGNATURES = SOUND_SIGNATURES;
