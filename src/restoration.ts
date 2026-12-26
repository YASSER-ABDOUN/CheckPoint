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
  expires?: number;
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
    !Number.isSafeInteger(result.attempt) ||
    result.attempt < 1
  )
    return l;
  if (last) {
    if (
      last.resource !== result.resource ||
      result.attempt < last.attempt ||
      success(last) ||
      partial(last)
    )
      return l;
    if (result.attempt === last.attempt) {
      if (last.status === "Failed" && last.transfer) {
        if (
          result.transfer !== last.transfer ||
          result.slot !== last.slot ||
          ![
            "Confirmed",
            "PartiallyRestored",
            "Skipped",
            "WaitingForCompanion",
          ].includes(result.status)
        )
          return l;
      } else if (last.status === "WaitingForCompanion") {
        if (
          result.transfer !== last.transfer ||
          result.slot !== last.slot ||
          ![
            "Confirmed",
            "Failed",
            "Skipped",
            "Cancelled",
            "PartiallyRestored",
          ].includes(result.status)
        )
          return l;
      } else if (last.status === "Pending") {
        if (result.status === "Pending") return l;
      } else if (["LaunchRequested", "ProcessStarted"].includes(last.status)) {
        if (
          !success(result) &&
          !partial(result) &&
          result.status !== "Failed" &&
          !(
            last.status === "LaunchRequested" &&
            result.status === "ProcessStarted"
          )
        )
          return l;
      } else return l;
    } else if (
      result.attempt !== last.attempt + 1 ||
      last.status === "WaitingForCompanion" ||
      last.status === "Pending"
    )
      return l;
  } else if (result.attempt !== 1) return l;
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
    ].includes(v.status)
  );
}
function partial(v: Result) {
  return v.status === "PositionApproximate" || v.status === "PartiallyRestored";
}
export function counts(l: Ledger) {
  const totals = {
    Confirmed: 0,
    PartiallyRestored: 0,
    Unconfirmed: 0,
    Pending: 0,
    Failed: 0,
    Skipped: 0,
    Cancelled: 0,
  };
  for (const n of l.original) {
    const v = l.history[n]?.at(-1);
    if (!v || v.status === "WaitingForCompanion" || v.status === "Pending")
      totals.Pending++;
    else if (success(v)) totals.Confirmed++;
    else if (partial(v)) totals.PartiallyRestored++;
    else if (v.status === "LaunchRequested" || v.status === "ProcessStarted")
      totals.Unconfirmed++;
    else if (v.status === "Cancelled" || v.status === "Skipped")
      totals[v.status]++;
    else totals.Failed++;
  }
  return totals;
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
    if (op === "Retry unconfirmed")
      return v?.status === "LaunchRequested" || v?.status === "ProcessStarted";
    return (
      (v?.status === "Failed" &&
        (op === "Retry failed" || op === "Restore remaining")) ||
      (op === "Restore remaining" && (!v || v.status === "Skipped"))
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
