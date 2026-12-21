import { useEffect, useState } from "react";
import { AppState, Platform } from "react-native";

import { NATIVE_API_BASE_URL } from "@/lib/api-base-url";

/**
 * كشف الاتصال من غير أي مكتبة زيادة: بنجرب نوصل لسيرفر التطبيق نفسه.
 * أي رد — حتى 404 — معناه إن الشبكة شغالة. الرفض أو المهلة معناه أوفلاين.
 */
export type OmniConnectivity = "online" | "offline" | "unknown";

async function probeServer(timeoutMs = 4500): Promise<boolean> {
  // على الويب الطلب ممكن يترفض بسبب CORS، وساعتها «أوفلاين» تبقى كذبة — منقيسش هناك.
  if (Platform.OS === "web") return true;
  if (typeof fetch !== "function" || !NATIVE_API_BASE_URL) return true;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    await fetch(NATIVE_API_BASE_URL, { method: "GET", signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function useOmniConnectivity(intervalMs = 30_000): OmniConnectivity {
  const [state, setState] = useState<OmniConnectivity>("unknown");
  useEffect(() => {
    let alive = true;
    const check = async () => {
      const ok = await probeServer();
      if (alive) setState(ok ? "online" : "offline");
    };
    void check();
    const timer = setInterval(() => { void check(); }, intervalMs);
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") void check();
    });
    return () => {
      alive = false;
      clearInterval(timer);
      subscription.remove();
    };
  }, [intervalMs]);
  return state;
}
