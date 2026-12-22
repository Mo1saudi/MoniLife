/**
 * نظام التصميم: المقاسات والمسافات في مكان واحد.
 *
 * القاعدة: مفيش مقاس خط أو مسافة بتتكتب بالإيد في شاشة.
 * المقياس سبع درجات بس — أي رقم تاني يعتبر خروج عن النظام،
 * و scripts/check-type-scale.mjs بيطلّعه في تقرير.
 */
import { D } from "./design-tokens";

/**
 * مقياس الخطوط.
 * caption أصغر درجة، ومحجوز للبادجات والأرقام الصغيرة جوه الجداول
 * اللي مينفعش تكبر لـ12 من غير ما الصف يتكسر.
 */
export const TYPE = {
  caption: 10,
  small: 12,
  body: 14,
  subhead: 16,
  title: 20,
  display: 28,
  hero: 44,
} as const;

/** مسافات: 4 / 8 / 12 / 16 / 24 / 32. الافتراضي بين الكروت 12 وجوه الكارت 16. */
export const SPACE = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/** حواف الكروت والعناصر. */
export const RADIUS = { chip: 12, card: 16, panel: 20, hero: 24, pill: 999 } as const;

/** الافتراضيات اللي كل شاشة بتمشي عليها. */
export const PAD = SPACE.lg;
export const GAP = SPACE.md;

export const TYPE_VALUES: number[] = Object.values(TYPE);
export const SPACE_VALUES: number[] = Object.values(SPACE);

/** ارتفاع السطر مشدود للمقاس، عشان النص العربي ما يبقاش مزنوق. */
export const lineHeight = (size: number): number => Math.round(size * 1.45);

/** كارت الهوية: خلفية اللوحة + حافة خفيفة + حوف 16. */
export const cardSurface = {
  backgroundColor: D.panel,
  borderWidth: 1,
  borderColor: "rgba(255,255,255,0.05)",
  borderRadius: RADIUS.card,
  padding: PAD,
} as const;

/** عنوان سكشن: 16 وأبيض، وتحته سطر توضيحي 12 رمادي. */
export const sectionTitle = {
  fontSize: TYPE.subhead,
  lineHeight: lineHeight(TYPE.subhead),
  fontWeight: "800" as const,
  color: D.ink,
};

export const sectionCaption = {
  fontSize: TYPE.small,
  lineHeight: lineHeight(TYPE.small),
  fontWeight: "600" as const,
  color: D.muted,
};
