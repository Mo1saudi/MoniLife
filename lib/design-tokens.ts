/**
 * بالِت التطبيق: كل لون أساسي في مكان واحد.
 *
 * القاعدة: ممنوع كتابة كود اللون بالإيد في أي شاشة. الاختبار
 * tests/design-tokens.test.ts بيفشل لو أي لون أساسي رجع يتكتب بره الملف ده.
 * الألوان اللي مش جزء من الهوية (ظلال، تدرجات نادرة) بتفضل في مكانها.
 */
export const D = {
  accent: "#2DD4BF",
  accentSoft: "#5EEAD4",
  muted: "#7E96A8",
  mutedDeep: "#5C7387",
  ink: "#EAF7F8",
  bg: "#08182B",
  bgDeep: "#050F1C",
  panel: "#0D2033",
  panelAlt: "#0A1D32",
  border: "#1C3B56",
  gold: "#F2C14E",
  danger: "#EF5350",
  white: "#FFFFFF",
  purple: "#B59CFF",
} as const;

export type DesignToken = keyof typeof D;

/** القيم الأساسية اللي الاختبار بيمنع كتابتها بالإيد في الشاشات. */
export const CORE_HEX_VALUES: string[] = Object.values(D);
