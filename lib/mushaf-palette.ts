import { D } from "@/lib/design-tokens";
/**
 * ألوان صفحة المصحف في الوضعين. الـpanel غامق في الفاتح والغامق، فالنص اللي عليه بياخد
 * panelInk مش ink: ink مخصص للورق الكريمي في الوضع الفاتح، ولو اتستخدم على البانل بيختفي.
 */
export type MushafTheme = "light" | "dark";

export type MushafPalette = {
  /** خلفية الشاشة حوالين الورقة. */
  canvas: string;
  /** الورقة نفسها. */
  paper: string;
  ink: string;
  gold: string;
  goldLine: string;
  muted: string;
  highlight: string;
  chip: string;
  chipInk: string;
  accent: string;
  onAccent: string;
  /** الشيتات والكروت بتترسم على نفس الـpanel الغامق في الوضعين، فالنص عليها لازم يفضل فاتح. */
  panelInk: string;
  panel: string;
  border: string;
};

/**
 * الفاتح = ورقة كريمي زي المطبوع على خلفية التطبيق الغامقة.
 * الغامق = صفحة غامقة ونص أبيض وأرقام ذهبي فاتح.
 */
export const MUSHAF_PALETTE: Record<MushafTheme, MushafPalette> = {
  light: {
    canvas: D.bg,
    paper: "#FBF6EC",
    ink: "#14202B",
    gold: "#B8862B",
    goldLine: "rgba(184,134,43,0.55)",
    muted: "#93A6B8",
    highlight: "rgba(184,134,43,0.18)",
    chip: "#FFF4D6",
    chipInk: "#8A6520",
    /** الفاتح بيفضل على بانل غامق، فاللون المميز لازم يبان عليه مش يغرق فيه. */
    accent: D.accent,
    onAccent: "#04211D",
    panelInk: D.ink,
    panel: D.panel,
    border: "rgba(184,134,43,0.35)",
  },
  dark: {
    canvas: D.bgDeep,
    paper: "#112637",
    ink: "#F5FAFC",
    gold: D.gold,
    goldLine: "rgba(242,193,78,0.45)",
    muted: "#8FA2B4",
    highlight: "rgba(242,193,78,0.22)",
    chip: "#123A32",
    chipInk: D.gold,
    accent: D.accent,
    onAccent: "#04211D",
    panelInk: D.ink,
    panel: D.panel,
    border: "rgba(242,193,78,0.28)",
  },
};

