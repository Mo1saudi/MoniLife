import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";

import { OMNI_ADMIN_EMAIL } from "../shared/admin-access";
import { calculateAgeFromBirthDate, normalizeNumericInput, parseAgeInput, parseBirthDateInput } from "../shared/telegram-recovery-input";
import * as db from "./db";

/**
 * Local manual accounts: email + 6-digit PIN stored in the TiDB `manual_profiles`
 * table. This module replaces the old Supabase-backed auth so the server has no
 * dependency on any external identity provider.
 */

export type PublicLocalProfile = {
  id: string;
  fullName: string;
  birthDate: string;
  age?: number;
  email: string;
  phone: string;
  secondaryContact: string | null;
  telegramLinked: boolean;
  isCompedFree: boolean;
  manualSessionToken?: string;
  manualAdminToken?: string;
};

export type ManualRegistrationInput = {
  fullName: string;
  birthDate?: string;
  age?: number;
  email: string;
  phone: string;
  secondaryContact?: string;
  pin: string;
};

const manualSessionPurpose = "omni-manual-session:v2";
const manualAdminSessionPurpose = "omni-manual-admin:v1";
const sessionTtlSeconds = 30 * 24 * 60 * 60;

function sessionSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is required for account sessions.");
  return secret;
}

export function normalizeEmail(email: string) {
  return email.normalize("NFKC").trim().toLowerCase();
}

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function hashPin(pin: string, salt: string) {
  return scryptSync(pin, salt, 64).toString("hex");
}

function pinMatches(pin: string, salt: string, expectedHash: string) {
  const expected = Buffer.from(expectedHash, "hex");
  const actual = Buffer.from(hashPin(pin, salt), "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function signedToken(purpose: string, email: string) {
  const payload = { purpose, email, exp: Math.floor(Date.now() / 1000) + sessionTtlSeconds };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", sessionSecret()).update(`${purpose}.${encodedPayload}`).digest("hex");
  return `${encodedPayload}.${signature}`;
}

function emailFromSignedToken(token: string, purpose: string) {
  const [encodedPayload, signature] = token.split(".");
  if (!encodedPayload || !signature || !/^[a-f0-9]{64}$/i.test(signature)) return null;
  const expected = createHmac("sha256", sessionSecret()).update(`${purpose}.${encodedPayload}`).digest("hex");
  const expectedBuffer = Buffer.from(expected, "hex");
  const candidateBuffer = Buffer.from(signature, "hex");
  if (expectedBuffer.length !== candidateBuffer.length || !timingSafeEqual(expectedBuffer, candidateBuffer)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")) as { purpose: string; email: string; exp: number };
    if (payload.purpose !== purpose || !isValidEmail(payload.email) || payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return normalizeEmail(payload.email);
  } catch {
    return null;
  }
}

export function createManualSessionToken(email: string) {
  return signedToken(manualSessionPurpose, normalizeEmail(email));
}

export function createManualAdminSessionToken(email: string) {
  return signedToken(manualAdminSessionPurpose, normalizeEmail(email));
}

export function getEmailFromManualSessionToken(token: string) {
  return emailFromSignedToken(token, manualSessionPurpose);
}

export function getEmailFromManualAdminSessionToken(token: string) {
  const email = emailFromSignedToken(token, manualAdminSessionPurpose);
  return email === OMNI_ADMIN_EMAIL ? email : null;
}

function normalizeRegistrationInput(input: ManualRegistrationInput): ManualRegistrationInput {
  const normalizedPin = normalizeNumericInput(input.pin);
  if (!/^\d{6}$/.test(normalizedPin)) throw new Error("PIN must contain exactly 6 digits.");
  const email = normalizeEmail(input.email);
  if (!isValidEmail(email)) throw new Error("Enter a valid email address.");
  const fullName = input.fullName.trim();
  if (fullName.length < 2) throw new Error("Enter your full name.");
  let birthDate = input.birthDate ? parseBirthDateInput(input.birthDate) ?? undefined : undefined;
  let age = input.age;
  if (age !== undefined) {
    const parsed = parseAgeInput(String(age));
    if (parsed === null) throw new Error("Age must be between 13 and 120.");
    age = parsed;
  }
  if (!birthDate && age === undefined) throw new Error("Enter your birth date or your age.");
  return { ...input, email, fullName, pin: normalizedPin, birthDate, age };
}

function toPublicProfile(row: Awaited<ReturnType<typeof db.getManualProfileByEmail>>): PublicLocalProfile {
  return {
    id: `local:${row.id}`,
    fullName: row.fullName,
    birthDate: row.birthDate ? new Date(row.birthDate).toISOString().slice(0, 10) : "",
    age: calculateAgeFromBirthDate(row.birthDate ? new Date(row.birthDate).toISOString().slice(0, 10) : null) ?? undefined,
    email: row.email,
    phone: row.phone ?? "",
    secondaryContact: row.secondaryContact ?? null,
    telegramLinked: false,
    isCompedFree: Boolean(row.isCompedFree),
  };
}

export async function registerLocalManualProfile(input: ManualRegistrationInput) {
  const normalized = normalizeRegistrationInput(input);
  if (normalized.email === OMNI_ADMIN_EMAIL) throw new Error("The administrator account is configured separately.");
  const existing = await db.getManualProfileByEmail(normalized.email).catch(() => undefined);
  if (existing) throw new Error("A profile already exists for this email.");
  const birthDate = normalized.birthDate ?? "";
  if (!birthDate) throw new Error("A birth date is required to create the account.");
  const salt = randomBytes(16).toString("hex");
  const created = await db.createManualProfile({
    fullName: normalized.fullName,
    birthDate: new Date(birthDate),
    email: normalized.email,
    phone: normalized.phone.trim(),
    secondaryContact: normalized.secondaryContact?.trim() || null,
    pinSalt: salt,
    pinHash: hashPin(normalized.pin, salt),
  });
  return { ...toPublicProfile(created), manualSessionToken: createManualSessionToken(normalized.email) };
}

export async function loginLocalManualProfile(emailInput: string, pin: string) {
  const email = normalizeEmail(emailInput);
  const configuredAdminPassword = process.env.OMNI_ADMIN_PASSWORD;

  if (email === OMNI_ADMIN_EMAIL && configuredAdminPassword && normalizeNumericInput(pin) === normalizeNumericInput(configuredAdminPassword)) {
    const profile = await db.getManualProfileByEmail(email).catch(() => undefined);
    return {
      ...(profile
        ? toPublicProfile(profile)
        : {
            id: `admin:${email}`,
            fullName: "OMNI LIFE Administrator",
            birthDate: "",
            email: OMNI_ADMIN_EMAIL,
            phone: "",
            secondaryContact: null,
            telegramLinked: false,
            isCompedFree: true,
          }),
      manualSessionToken: createManualSessionToken(email),
      manualAdminToken: createManualAdminSessionToken(email),
    } satisfies PublicLocalProfile;
  }

  const profile = await db.getManualProfileByEmail(email).catch(() => undefined);
  if (!profile) throw new Error("Invalid email or password.");
  if (!pinMatches(normalizeNumericInput(pin), profile.pinSalt, profile.pinHash)) throw new Error("Invalid email or password.");
  const access = await db.getUserAccessControl(email);
  if (access.blocked && email !== OMNI_ADMIN_EMAIL) throw new Error("This account is currently restricted by the administrator.");
  return {
    ...toPublicProfile(profile),
    manualSessionToken: createManualSessionToken(email),
    ...(email === OMNI_ADMIN_EMAIL ? { manualAdminToken: createManualAdminSessionToken(email) } : {}),
  } satisfies PublicLocalProfile;
}

export async function getLocalManualUserEmail(accessToken: string | undefined) {
  if (!accessToken) return null;
  return getEmailFromManualAdminSessionToken(accessToken) ?? getEmailFromManualSessionToken(accessToken);
}

export async function deleteLocalManualAccount(emailInput: string, pin: string) {
  const email = normalizeEmail(emailInput);
  if (email === OMNI_ADMIN_EMAIL) throw new Error("The administrator account cannot be reset here.");
  const profile = await db.getManualProfileByEmail(email).catch(() => undefined);
  if (!profile || !pinMatches(normalizeNumericInput(pin), profile.pinSalt, profile.pinHash)) throw new Error("Invalid email or password.");
  await db.deleteManualAccountData(email);
  await db.deleteManualProfileByEmail(email);
  return { email, deleted: true } as const;
}

export async function deleteLocalManualAccountByAdmin(emailInput: string) {
  const email = normalizeEmail(emailInput);
  if (email === OMNI_ADMIN_EMAIL) throw new Error("The administrator account cannot be removed here.");
  const profile = await db.getManualProfileByEmail(email).catch(() => undefined);
  if (!profile) throw new Error("This account does not exist.");
  await db.deleteManualAccountData(email);
  await db.deleteManualProfileByEmail(email);
  return { email, deleted: true } as const;
}

export async function getManualProfileCompedAccess(email: string) {
  const profile = await db.getManualProfileByEmail(email).catch(() => undefined);
  return Boolean(profile?.isCompedFree);
}

export async function setManualProfileCompedAccess(emailInput: string, enabled: boolean) {
  const email = normalizeEmail(emailInput);
  if (email === OMNI_ADMIN_EMAIL) throw new Error("Administrator access cannot be changed here.");
  const profile = await db.getManualProfileByEmail(email).catch(() => undefined);
  if (!profile) throw new Error("This user does not have a manual account eligible for exceptional access.");
  await db.updateManualProfile(email, { isCompedFree: enabled });
  return { email, isCompedFree: enabled } as const;
}

export async function listManualProfilesForAdministrator(limit = 250) {
  const profiles = await db.listManualProfiles(limit);
  return profiles.map((profile) => ({ fullName: profile.fullName, email: profile.email, isCompedFree: Boolean(profile.isCompedFree) }));
}

export async function getManualProfileForAdministrator(emailInput: string) {
  const profile = await db.getManualProfileByEmail(normalizeEmail(emailInput)).catch(() => undefined);
  if (!profile) return null;
  return { fullName: profile.fullName, email: profile.email, isCompedFree: Boolean(profile.isCompedFree) };
}

export async function updateLocalManualProfile(input: { email: string; sessionToken?: string; pin: string; fullName?: string; phone?: string; secondaryContact?: string }) {
  const email = normalizeEmail(input.email);
  const profile = await db.getManualProfileByEmail(email).catch(() => undefined);
  if (!profile) throw new Error("Invalid email or password.");
  if (!pinMatches(normalizeNumericInput(input.pin), profile.pinSalt, profile.pinHash)) throw new Error("Invalid email or password.");
  const updated = await db.updateManualProfile(email, {
    ...(input.fullName ? { fullName: input.fullName.trim() } : {}),
    ...(input.phone ? { phone: input.phone.trim() } : {}),
    ...(input.secondaryContact !== undefined ? { secondaryContact: input.secondaryContact.trim() || null } : {}),
  });
  return toPublicProfile(updated);
}

export async function changeLocalManualPin(input: { email: string; sessionToken?: string; currentPin: string; newPin: string }) {
  const email = normalizeEmail(input.email);
  const profile = await db.getManualProfileByEmail(email).catch(() => undefined);
  if (!profile) throw new Error("Invalid email or password.");
  if (!pinMatches(normalizeNumericInput(input.currentPin), profile.pinSalt, profile.pinHash)) throw new Error("The current PIN is incorrect.");
  const newPin = normalizeNumericInput(input.newPin);
  if (!/^\d{6}$/.test(newPin)) throw new Error("PIN must contain exactly 6 digits.");
  const salt = randomBytes(16).toString("hex");
  await db.updateManualProfile(email, { pinSalt: salt, pinHash: hashPin(newPin, salt) });
  return { email, updated: true } as const;
}
