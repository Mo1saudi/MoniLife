export type FocusAlertPlan<T> = { id: string; deadline: number; input: T };

/** Serializes replacements and cancellations so a slow schedule can't re-arm a cancelled session. */
export function createFocusAlertController<T>(schedule: (plan: FocusAlertPlan<T>) => Promise<unknown>, cancel: (id: string) => Promise<unknown>, now = Date.now) {
  let latest: FocusAlertPlan<T> | null = null;
  let tail = Promise.resolve();
  return (next: FocusAlertPlan<T> | null) => {
    if ((!next && !latest) || (next && latest?.id === next.id && latest.deadline === next.deadline)) return tail;
    const previous = latest;
    latest = next;
    tail = tail.catch(() => undefined).then(async () => {
      if (previous && previous.deadline > now()) await cancel(previous.id);
      if (next && latest === next && next.deadline > now()) await schedule(next);
    });
    return tail;
  };
}

/** Ignore inactive transitions and duplicate background events; re-arm only after returning. */
export function createFocusExitGate(now = Date.now) {
  let away = false;
  return (next: string, deadline: number, focusing: boolean) => {
    if (next === "active") { away = false; return false; }
    if (next !== "background" || away) return false;
    away = true;
    return focusing && deadline > now();
  };
}
