import type { Item, Save } from "./model";
export type Phase =
  | "Pending"
  | "LaunchRequested"
  | "ProcessStarted"
  | "WindowDetected"
  | "WindowReused"
  | "PositionConfirmed"
  | "PositionApproximate"
  | "WaitingForCompanion"
  | "Confirmed"
  | "PartiallyRestored"
  | "Failed"
  | "Cancelled"
  | "Skipped"
  | "Unsupported";
export type Result = {
  resource: string;
  attempt: number;
  timestamp: number;
  elapsed: number;
  status: Phase;
  code: string;
  msg: string;
  method?: string;
  nativeError?: string;
  actions?: string[];
  transfer?: string;
  slot?: number;
};
export type Ledger = {
  run: string;
  original: number[];
  history: Record<number, Result[]>;
};
export const startLedger = (indices: number[]): Ledger => ({
  run: crypto.randomUUID(),
  original: [...new Set(indices)],
  history: {},
});
export function update(l: Ledger, index: number, result: Result) {
  const prev = l.history[index] ?? [],
    last = prev.at(-1);
  if (
    !l.original.includes(index) ||
    (last &&
      (last.attempt > result.attempt ||
        last.resource !== result.resource ||
        (last.attempt === result.attempt &&
          last.status !== "WaitingForCompanion")))
  )
    return l;
  return { ...l, history: { ...l.history, [index]: [...prev, result] } };
}
export function success(v?: Result) {
  return (
    !!v &&
    [
      "Confirmed",
      "WindowDetected",
      "WindowReused",
      "PositionConfirmed",
      "PositionApproximate",
    ].includes(v.status)
  );
}
export function complete(l: Ledger) {
  return (
    l.original.length > 0 &&
    l.original.every((n) => success(l.history[n]?.at(-1)))
  );
}
export const retries = [
  "Retry failed",
  "Resume cancelled",
  "Retry unconfirmed",
  "Restore remaining",
] as const;
export function subset(l: Ledger, op: (typeof retries)[number]) {
  return l.original.filter((n) => {
    const v = l.history[n]?.at(-1);
    if (op === "Resume cancelled") return v?.status === "Cancelled";
    if (!v || v.status === "Skipped") return op === "Restore remaining";
    if (
      success(v) ||
      v.status === "Cancelled" ||
      v.status === "WaitingForCompanion"
    )
      return false;
    return (
      op === "Restore remaining" ||
      (op === "Retry failed"
        ? v.status === "Failed"
        : op === "Retry unconfirmed" &&
          ["PartiallyRestored", "ProcessStarted", "LaunchRequested"].includes(
            v.status,
          ))
    );
  });
}
export function group(i: Item) {
  return JSON.stringify([i.kind, i.browser, i.profile]);
}
export function attempt(
  s: Save,
  l: Ledger,
  n: number,
  status: Phase,
  msg: string = status,
): Result {
  return {
    resource: [s.id, s.updated, n].join(":"),
    attempt: (l.history[n]?.at(-1)?.attempt ?? 0) + 1,
    timestamp: Date.now(),
    elapsed: 0,
    status,
    code: "",
    msg,
  };
}
export function diagnostic(s: Save, l: Ledger) {
  return l.original.map((n) => {
    const v = l.history[n]?.at(-1),
      i = s.items[n];
    return {
      application:
        i.kind === "app" && /^[\w .-]{1,60}$/u.test(i.name)
          ? i.name
          : undefined,
      kind: i.kind,
      operation: "restore",
      code: v?.code,
      state: v?.status,
      window:
        i.kind === "app" && (success(v) || v?.status === "PartiallyRestored"),
      attempt: v?.attempt,
      elapsed: v?.elapsed,
    };
  });
}
