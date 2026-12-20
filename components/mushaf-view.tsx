import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

import { MushafPagesView } from "@/components/mushaf-pages-view";
import { pageForSurah, type MushafTheme } from "@/components/mushaf-text-page";
import { D } from "@/lib/design-tokens";

const THEME_KEY = "omni-life:mushaf:theme";
const LEGACY_STATE_KEY = "omni-life:mushaf:state";

type Props = {
  isArabic?: boolean;
  /** سورة معيّنة تتفتح أول مرة. */
  initialSurah?: number;
  /** يتفتح على القراءة مباشرة، لما التطبيق يتفتح من مسار مباشر. */
  openReader?: boolean;
};

/**
 * تاب المصحف. الشاشة كلها صفحة واحدة: نص بخط حفص بيتقلّب صفحة صفحة،
 * وصورة الصفحة المطبوعة على زرار واحد. الحالة اللي بتتحفظ هنا هي الوضع (فاتح/غامق).
 */
export function MushafView({ isArabic = true, initialSurah = 1, openReader = false }: Props) {
  const [theme, setTheme] = useState<MushafTheme>("light");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const [themeRaw, legacyRaw] = await Promise.all([AsyncStorage.getItem(THEME_KEY), AsyncStorage.getItem(LEGACY_STATE_KEY)]);
      if (!alive) return;
      if (themeRaw === "dark" || themeRaw === "light") {
        setTheme(themeRaw);
      } else if (legacyRaw) {
        try {
          const legacy = JSON.parse(legacyRaw) as { theme?: string };
          if (legacy.theme === "dark" || legacy.theme === "light") setTheme(legacy.theme);
        } catch {
          // حالة قديمة تالفة: نكمل بالوضع الفاتح.
        }
      }
      setReady(true);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((current) => {
      const next: MushafTheme = current === "dark" ? "light" : "dark";
      void AsyncStorage.setItem(THEME_KEY, next);
      return next;
    });
  }, []);

  if (!ready) return <View style={{ flex: 1, backgroundColor: D.bg }} />;

  const initialPage = openReader && initialSurah > 1 ? pageForSurah(initialSurah) : undefined;

  return <MushafPagesView isArabic={isArabic} theme={theme} onToggleTheme={toggleTheme} initialPage={initialPage} />;
}
