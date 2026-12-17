/**
 * Egyptian bank and wallet message signatures.
 *
 * A generic keyword regex loses the messages that matter: a bank writes the amount, the card and the
 * balance in a fixed order, and the sender ID tells us which bank it is. Matching a template first
 * makes the extraction exact instead of approximate, and adding a new bank is one entry here.
 */
export type BankTemplateKind = "bank" | "wallet" | "psp";

export type BankTemplate = {
  id: string;
  label: string;
  kind: BankTemplateKind;
  /** Sender IDs the bank uses; SMS senders are alphanumeric and usually short. */
  senders: RegExp;
  /** Words that appear in this bank's messages even when the sender ID is a shared gateway. */
  markers: RegExp;
};

export const BANK_TEMPLATES: BankTemplate[] = [
  { id: "cib", label: "CIB", kind: "bank", senders: /^(?:cib|cibegypt|cib bank)$/i, markers: /\bCIB\b|البنك التجاري الدولي/i },
  { id: "nbe", label: "البنك الأهلي المصري", kind: "bank", senders: /^(?:nbe|nbeegypt|ahly)$/i, markers: /\bNBE\b|الأهلي المصري|الاهلي المصري/i },
  { id: "banque-misr", label: "بنك مصر", kind: "bank", senders: /^(?:banquemisr|bm|banque misr)$/i, markers: /بنك مصر|Banque Misr|\bBM\b/i },
  { id: "qnb", label: "QNB", kind: "bank", senders: /^(?:qnb|qnbalahli)$/i, markers: /\bQNB\b|قطر الوطني/i },
  { id: "alexbank", label: "AlexBank", kind: "bank", senders: /^(?:alexbank|alex bank)$/i, markers: /ALEXBANK|بنك الإسكندرية/i },
  { id: "hsbc", label: "HSBC", kind: "bank", senders: /^(?:hsbc)$/i, markers: /\bHSBC\b/i },
  { id: "instapay", label: "InstaPay", kind: "psp", senders: /^(?:instapay|ipay)$/i, markers: /InstaPay|انستاباي|إنستاباي/i },
  { id: "vodafone-cash", label: "Vodafone Cash", kind: "wallet", senders: /^(?:vodafonecash|vf cash|vodafone)$/i, markers: /Vodafone Cash|فودافون كاش/i },
  { id: "etisalat-cash", label: "Etisalat Cash", kind: "wallet", senders: /^(?:etisalatcash|etisalat)$/i, markers: /Etisalat Cash|اتصالات كاش/i },
  { id: "orange-cash", label: "Orange Cash", kind: "wallet", senders: /^(?:orangecash|orange)$/i, markers: /Orange Cash|أورنج كاش|اورنج كاش/i },
  { id: "telda", label: "Telda", kind: "wallet", senders: /^(?:telda)$/i, markers: /\bTelda\b|تيلدا/i },
  { id: "meeza", label: "Meeza", kind: "wallet", senders: /^(?:meeza)$/i, markers: /\bMeeza\b|ميزة/i },
  { id: "fawry", label: "Fawry", kind: "psp", senders: /^(?:fawry)$/i, markers: /\bFawry\b|فوري/i },
  { id: "bee", label: "Bee", kind: "wallet", senders: /^(?:bee|beepay)$/i, markers: /\bBee\b|بي باي/i },
  { id: "we-pay", label: "WE Pay", kind: "wallet", senders: /^(?:wepay|we pay|te)$/i, markers: /WE Pay|WE Cash|وي بيه|دابل كاش/i },
  { id: "valu", label: "ValU", kind: "wallet", senders: /^(?:valu|valucard)$/i, markers: /\bValU\b|فاليو/i },
  { id: "aman", label: "Aman", kind: "wallet", senders: /^(?:aman|amanwallet)$/i, markers: /\bAman\b|أمان|امان/i },
  { id: "masary", label: "Masary", kind: "wallet", senders: /^(?:masary|masarywallet)$/i, markers: /Masary|مصاري/i },
  { id: "banque-du-caire", label: "بنك القاهرة", kind: "bank", senders: /^(?:bdc|banqueducaire|banque du caire)$/i, markers: /بنك القاهرة|Banque du Caire|\bBDC\b/i },
  { id: "adib", label: "ADIB", kind: "bank", senders: /^(?:adib|adibegypt)$/i, markers: /\bADIB\b|أديب|ابوظبي الإسلامي/i },
];

/** Packages that ship with Egyptian banks, wallets and payment services. */
export const KNOWN_BANK_PACKAGES = [
  "com.cib.egypt",
  "com.cib.mobilebanking",
  "com.nbe.mobile",
  "com.banquemisr.mobile",
  "com.qnb.egypt",
  "com.alexbank.mobile",
  "com.hsbc.egypt",
  "eg.com.instapay",
  "com.instapay.app",
  "com.vodafone.cash",
  "com.vodafone.wallet",
  "com.etisalat.cash",
  "com.orange.cash",
  "com.telda.app",
  "com.meeza.wallet",
  "com.fawry.app",
  "com.paymob.app",
  "com.bee.wallet",
];

const BANKISH_PACKAGE = /(?:bank|wallet|cash|pay|instapay|meeza|fawry|misr|cib|nbe|qnb|banque)/i;
const BANKISH_LABEL = /(?:بنك|محفظة|كاش|مصرف|bank|wallet|cash|instapay|fawry|meeza|telda|valu|aman|masary)/i;

/**
 * Mohamed's rule (Dec 17, 2026): a notification is money only when the app that posted it is a
 * bank, a wallet or a payment service. Any other app is ignored, even when its notification
 * carries an amount.
 */
export function isBankApp(input: { package?: string; label?: string }): boolean {
  const pkg = (input.package ?? "").trim().toLowerCase();
  const label = (input.label ?? "").trim();
  if (!pkg && !label) return false;
  if (pkg && KNOWN_BANK_PACKAGES.includes(pkg)) return true;
  if (pkg && BANKISH_PACKAGE.test(pkg)) return true;
  if (!label) return false;
  // A bank's own app label ("CIB", "QNB", «بنك مصر») is enough even when the package name is opaque.
  if (BANK_TEMPLATES.some((template) => template.label === label || template.senders.test(normalizeSender(label)) || template.markers.test(label))) return true;
  return BANKISH_LABEL.test(label);
}

/** Normalises a sender ID: "+201234567890", "CIB-Bank" and " cib " all have to reach the same template. */
export function normalizeSender(sender: string | undefined): string {
  return (sender ?? "")
    .replace(/^\+?\d{10,}$/, "")
    .replace(/[\s_-]+/g, " ")
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .trim()
    .toLowerCase();
}

/** Picks the bank whose sender or wording matches; unknown senders still flow through the generic parser. */
export function matchBankTemplate(input: { sender?: string; body: string }): BankTemplate | null {
  const sender = normalizeSender(input.sender);
  if (sender) {
    const bySender = BANK_TEMPLATES.find((template) => template.senders.test(sender));
    if (bySender) return bySender;
  }
  return BANK_TEMPLATES.find((template) => template.markers.test(input.body)) ?? null;
}

export function isKnownBankSender(sender: string | undefined): boolean {
  const normalized = normalizeSender(sender);
  return Boolean(normalized) && BANK_TEMPLATES.some((template) => template.senders.test(normalized));
}
