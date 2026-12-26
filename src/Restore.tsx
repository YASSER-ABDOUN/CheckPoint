import { useEffect, useEffectEvent, useState, useRef } from "react";
import {
  ChevronRight,
  GitBranch,
  AlertTriangle,
  CheckCircle2,
  RotateCw,
} from "lucide-react";
import {
  api,
  current,
  rolling,
  modal,
  run,
  ask,
  mutate,
  refresh,
  full,
  go,
  set,
  get,
  useApp,
  findRows,
  loadRows,
  saveAction,
} from "./store";
import { Line } from "./Capture";
import { Box, Choice, Counts, Loading, SymbolIcon, time } from "./common";
import { Restore, Menu } from "./Library";
import {
  type Save,
  type Item,
  modes,
  matchesMode,
  toggle,
  differences,
} from "./model";
import { t } from "./locale";
import {
  startLedger,
  update,
  attempt,
  success,
  counts,
  complete,
  subset,
  group,
  retries,
  diagnostic,
  type Phase,
  type Result,
  type Ledger,
} from "./restoration";
export function DetailsDialog({ s }: { s: Save }) {
  const p = useApp((st) => st.lib!.projects.find((p) => p.id === s.project))!,
    d = s.details;
  return (
    <Box title="Where was I?">
      <div className="row">
        <SymbolIcon p={p} />
        <div className="grow">
          <h2>{d.name}</h2>
          <small>
            {p.name} · {time(s.updated)} · {time(s.updated, true)}
          </small>
        </div>
        {!s.deleted && (
          <>
            <Restore s={s} />
            <Menu s={s} />
          </>
        )}
      </div>
      {s.deleted > 0 && (
        <button onClick={() => run(() => saveAction(s, "Recover"))}>
          {t("Recover")}
        </button>
      )}
      {d.shot && (
        <img
          className="preview"
          alt=""
          src={"data:image/jpeg;base64," + d.shot}
        />
      )}
      <Counts s={s} />
      {d.description && <p>{d.description}</p>}
      {(["task", "notes", "next", "blockers", "tags"] as const).map(
        (k) =>
          d[k] && (
            <section
              key={k}
              className={"panel " + (k === "next" ? "highlight" : "")}
            >
              <b>{t(k)}</b>
              <p className="pre">{d[k]}</p>
            </section>
          ),
      )}
      {d.git && (
        <section className="panel">
          <b className="row">
            <GitBranch />
            Git
          </b>
          <pre>{d.git}</pre>
        </section>
      )}
      <small>
        {t("Created")} · {time(s.created)} · {t("Capture")} ·{" "}
        {time(s.details.captured || s.created)}{" "}
        {s.restored ? " · " + t("Restored") + " " + time(s.restored) : ""}
      </small>
      {s.items.map((i, n) => (
        <Line key={n} i={i} />
      ))}
    </Box>
  );
}
export function Compare({ s, versions }: { s: Save; versions: boolean }) {
  const lib = useApp((st) => st.lib)!;
  const [choices, update] = useState<Save[]>(
    versions ? [] : lib.saves.filter((v) => v.id !== s.id && !v.deleted),
  );
  const [idx, choose] = useState(0);
  const [q, search] = useState(""),
    [offset, move] = useState(0),
    [total, count] = useState(0);
  useEffect(() => {
    if (versions || !lib.capabilities) return;
    let alive = true;
    const timer = setTimeout(
      () =>
        run(async () => {
          const ids = await findRows({ page: "Compare", query: q, omit: s.id });
          const rows = await loadRows(ids.slice(offset, offset + 40));
          if (alive) {
            update(rows);
            choose(0);
            count(ids.length);
          }
        }),
      180,
    );
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q, offset, s.id, versions, lib.capabilities]);
  useEffect(() => {
    let alive = true;
    if (versions)
      void run(async () => {
        const list = await api<Save[]>("versions", { id: s.id });
        if (alive) update(list);
      });
    return () => {
      alive = false;
    };
  }, [s.id, versions]);
  const [loaded, resolve] = useState<{ source: Save; save: Save }>();
  const [failed, markFailed] = useState(false);
  const [retry, again] = useState(0);
  const choice = choices[idx];
  useEffect(() => {
    let active = true;
    resolve(undefined);
    markFailed(false);
    if (choice)
      void run(async () => {
        try {
          const save = await full(choice);
          if (active) resolve({ source: choice, save });
        } catch (e) {
          if (active) {
            markFailed(true);
            throw e;
          }
        }
      });
    return () => {
      active = false;
    };
  }, [choice, retry]);
  if (choice && choice !== loaded?.source)
    return (
      <Box title="Compare">
        {failed ? (
          <button onClick={() => again((n) => n + 1)}>{t("Retry")}</button>
        ) : (
          <Loading />
        )}
      </Box>
    );
  const other = choice ? loaded?.save : undefined,
    before = versions && other ? other : s,
    after = versions ? s : (other ?? s),
    diff = differences(before, after);
  return (
    <Box title={versions ? "Versions" : "Compare"}>
      <h3>{s.details.name}</h3>
      {!versions && lib.capabilities && (
        <div className="row">
          <input
            type="search"
            aria-label={t("Search")}
            value={q}
            onChange={(e) => {
              move(0);
              search(e.target.value);
            }}
          />
          <button disabled={!offset} onClick={() => move(offset - 40)}>
            {t("Back")}
          </button>
          {offset + choices.length}/{total}
          <button
            disabled={offset + 40 >= total}
            onClick={() => move(offset + 40)}
          >
            {t("Next")}
          </button>
        </div>
      )}
      {!other ? (
        <p>{t("Nothing to compare yet")}</p>
      ) : (
        <>
          <Choice
            label="Compare"
            value={String(idx)}
            items={choices.map((v, n) => [
              String(n),
              v.details.name + " · " + time(v.updated),
            ])}
            change={(v) => choose(Number(v))}
          />
          <p>
            <bdi>
              {before.details.name} · {time(before.updated)}
            </bdi>{" "}
            →{" "}
            <bdi>
              {after.details.name} · {time(after.updated)}
            </bdi>
          </p>
          {(["added", "removed", "changed"] as const).map((k) => (
            <section key={k}>
              <h3>
                {t(k)} · {diff[k].length}
              </h3>
              {k === "changed"
                ? diff.changed.map((field) => (
                    <div className="panel" key={field}>
                      <b>{t(field)}</b>
                      <p>
                        <bdi>{before.details[field] || "—"}</bdi> →{" "}
                        <bdi>{after.details[field] || "—"}</bdi>
                      </p>
                    </div>
                  ))
                : diff[k].map((item, i) => (
                    <p className="path" key={i}>
                      {item}
                    </p>
                  ))}
            </section>
          ))}
          {versions && (
            <button
              className="surface"
              onClick={() => run(() => saveAction(other, "Duplicate"))}
            >
              {t("Recover as new slot")}
            </button>
          )}
        </>
      )}
    </Box>
  );
}
type Identity = { publisher: string; digest: string; path: string };
type Candidate = {
  index: number;
  token: string;
  path: string;
  before?: Identity;
  after?: Identity;
};
type Temporary = { item: Item; token: string };
type Status = { ok: boolean; msg: string };
export function RestoreDialog({ s }: { s: Save }) {
  const prefs = useApp((st) => st.lib!.prefs);
  const [policy, duplicates] = useState("allow");
  const [mode, change] = useState(
      get().dialog === "selective" ? 1 : prefs.mode,
    ),
    [chosen, select] = useState<number[]>([]),
    [status, states] = useState<Status[]>([]),
    [ledger, record] = useState(() => startLedger([])),
    [busy, wait] = useState(false),
    [mapping, map] = useState<{ index: number; apps: Item[] }>(),
    [review, show] = useState<Candidate>(),
    [temp, apply] = useState<Record<number, Temporary>>({}),
    [running, start] = useState(-1),
    [done, finish] = useState(false);
  const [git, compare] = useState<string | null>();
  const live = useRef(ledger),
    notified = useRef(false),
    lock = useRef(false);
  const report: Record<number, Status> = {};
  for (const n of ledger.original) {
    const v = ledger.history[n]?.at(-1);
    if (v) report[n] = { ok: success(v), msg: v.msg };
  }
  const stop = useRef(false);
  function pick(m: number, list = status) {
    change(m);
    select(
      s.items.flatMap((item, i) =>
        matchesMode(item, m) && list[i]?.ok ? [i] : [],
      ),
    );
  }
  const [previewFailed, previewError] = useState(false),
    [previewEpoch, recheck] = useState(0);
  const pickMode = useEffectEvent((list: Status[]) => pick(mode, list));
  useEffect(() => {
    let active = true;
    states([]);
    previewError(false);
    compare(undefined);
    void run(async () => {
      try {
        const res = await api<Status[]>("preview", { id: s.id });
        if (!active) return;
        if (res.length !== s.items.length) throw "Refresh library";
        states(res);
        pickMode(res);
      } catch (e) {
        if (active) {
          previewError(true);
          throw e;
        }
        return;
      }
      if (s.details.git && prefs.developer) {
        const diff = await api<string | null>("compareGit", { id: s.id });
        if (active) compare(diff);
      }
    });
    return () => {
      active = false;
    };
  }, [
    s.id,
    s.updated,
    s.items.length,
    s.details.git,
    prefs.developer,
    previewEpoch,
  ]);
  async function inspect(index: number, source = "pick") {
    if (source === "scan") {
      const { items } = await api<{ items: Item[] }>("scan", {
        project: s.project,
      });
      map({ index, apps: items.filter((i) => i.kind === "app") });
      return;
    }
    const result = await api<Candidate>("review", { id: s.id, index, source });
    show({ ...result, index });
    map(undefined);
  }
  async function approve(persist: boolean) {
    if (
      !review ||
      !(await ask(
        t(
          persist
            ? "Replace this reference permanently?"
            : "Trust this reference for this restore?",
        ),
      ))
    )
      return;
    const next = await api<Temporary | null>("approve", {
      token: review.token,
      persist,
    });
    show(undefined);
    if (!next) {
      await mutateRefresh();
      return;
    }
    const n = review.index;
    apply({ ...temp, [n]: next });
    states(status.map((v, i) => (i === n ? { ok: true, msg: "Ready" } : v)));
    select([...new Set([...chosen, n])]);
  }
  async function mutateRefresh() {
    await refresh();
    apply({});
    live.current = startLedger([]);
    record(live.current);
    modal("restore", await api<Save>("full", { id: s.id }));
  }
  function help(code: string) {
    go("Assistant");
    set({ topic: code });
  }
  function commit(next: Ledger) {
    live.current = next;
    record(next);
  }
  function publish() {
    const result = live.current;
    set({
      report: {
        id: s.id,
        codes: result.original.map((n) => {
          const v = result.history[n]?.at(-1);
          return v?.code || v?.status || "Pending";
        }),
        details: diagnostic(s, result),
      },
    });
    if (complete(result) && !notified.current) {
      notified.current = true;
      void run(() => mutate("restored", { id: s.id, updated: s.updated }));
    }
  }
  const waiting = ledger.original.filter((n) => {
    const a = ledger.history[n]?.at(-1);
    return (
      a?.status === "WaitingForCompanion" ||
      (a?.status === "Failed" && !!a.transfer && (a.expires ?? 0) > Date.now())
    );
  });
  useEffect(() => {
    if (!done || !waiting.length) return;
    let active = true,
      inFlight = false;
    const timer = window.setInterval(async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const l = live.current;
        if (
          !waiting.some((n) => {
            const v = l.history[n]?.at(-1);
            return (
              v?.status === "WaitingForCompanion" ||
              (v?.expires ?? 0) > Date.now()
            );
          })
        ) {
          clearInterval(timer);
          return;
        }
        for (const transfer of new Set(
          waiting.map((n) => l.history[n]?.at(-1)?.transfer).filter(Boolean),
        )) {
          const res = await api<{
            states: Phase[];
            expires: number;
            delivered: number;
          }>("poll", { transfer });
          if (!active || live.current.run !== l.run) return;
          for (const n of waiting) {
            const v = live.current.history[n]?.at(-1);
            if (
              !v ||
              v.transfer !== transfer ||
              !["WaitingForCompanion", "Failed"].includes(v.status)
            )
              continue;
            const status = res.states[v.slot!];
            if (!status || status === v.status) continue;
            if (l.history[n]?.at(-1)?.attempt !== v.attempt) continue;
            commit(
              update(live.current, n, {
                ...v,
                expires: res.expires,
                status,
                msg:
                  status === "Failed" && res.expires <= Date.now()
                    ? "Transfer expired"
                    : status,
                timestamp: Date.now(),
                elapsed: Date.now() - v.timestamp,
              }),
            );
          }
        }
        publish();
      } catch {
        if (active) set({ error: "Reconnect browser" });
      } finally {
        inFlight = false;
      }
    }, 1500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [done, ledger]);
  async function restore(indices: number[], safety = false) {
    if (lock.current || !indices.length) return;
    lock.current = true;
    try {
      if (
        (prefs.confirm ||
          s.details.imported ||
          done ||
          indices.some((n) =>
            ["tab", "terminal", "document"].includes(s.items[n].kind),
          )) &&
        !(await ask(
          t("Open selected resources? Only continue if you trust them.") +
            " (" +
            indices.length +
            ")",
        ))
      )
        return;
      if (safety && !(await rolling("quick", current().id))) {
        set({ error: "Safety save failed" });
        return;
      }
      if (!done) commit(startLedger(indices));
      stop.current = false;
      wait(true);
      finish(false);
      // Aliases follow the same slot until the companion acknowledges it.
      const seen = new Map<string, Result>();
      if (policy === "global")
        for (const n of live.current.original) {
          const v = live.current.history[n]?.at(-1);
          if (
            v &&
            s.items[n].kind === "tab" &&
            (success(v) || v.status === "WaitingForCompanion")
          )
            seen.set(s.items[n].path, v);
        }
      const pending = new Set([...indices].sort((a, b) => a - b));
      while (pending.size && !stop.current) {
        const index = [...pending][0],
          item = s.items[index],
          kind = item.kind,
          bridge = kind === "code" || kind === "tab";
        start(index);
        if (policy === "global" && kind === "tab" && seen.has(item.path)) {
          const reservation = seen.get(item.path)!;
          commit(
            update(live.current, index, {
              ...attempt(
                s,
                live.current,
                index,
                reservation.status,
                success(reservation) ? "Duplicate" : "Queued",
              ),
              transfer: reservation.transfer,
              slot: reservation.slot,
            }),
          );
          pending.delete(index);
          continue;
        }
        const paths = new Set(seen.keys());
        const batch = bridge
          ? [...pending].filter((n) => {
              if (group(s.items[n]) !== group(item)) return false;
              if (kind !== "tab" || policy !== "global") return true;
              const path = s.items[n].path;
              if (paths.has(path)) return false;
              paths.add(path);
              return true;
            })
          : [index];
        const base = { id: s.id, updated: s.updated };
        try {
          if (bridge) {
            const transfer = await api<string>("send", {
              ...base,
              indices: batch,
              kind,
              policy,
              tokens: batch.map((n) => temp[n]?.token || ""),
            });

            batch.forEach((n, slot) =>
              commit(
                update(live.current, n, {
                  ...attempt(
                    s,
                    live.current,
                    n,
                    "WaitingForCompanion",
                    "Queued",
                  ),
                  transfer,
                  slot,
                }),
              ),
            );
            if (policy === "global" && kind === "tab")
              batch.forEach((n) =>
                seen.set(s.items[n].path, live.current.history[n].at(-1)!),
              );
          } else {
            const result = await api<Result>("restore", {
              ...base,
              index,
              run: live.current.run,
              token: temp[index]?.token || "",
              attempt: attempt(s, live.current, index, "Pending").attempt,
            });
            commit(update(live.current, index, result));
          }
        } catch (e) {
          for (const n of batch)
            commit(
              update(
                live.current,
                n,
                attempt(
                  s,
                  live.current,
                  n,
                  "Failed",
                  typeof e === "string" ? e : "Failed",
                ),
              ),
            );
        }
        for (const n of batch) pending.delete(n);
        if (pending.size && !stop.current)
          await new Promise((resolve) => setTimeout(resolve, prefs.delay));
      }
      for (const n of pending)
        commit(
          update(live.current, n, attempt(s, live.current, n, "Cancelled")),
        );
      publish();
      finish(true);
    } finally {
      start(-1);
      wait(false);
      lock.current = false;
    }
  }
  async function cancelTransfers() {
    for (const transfer of new Set(
      waiting.map((n) => ledger.history[n]?.at(-1)?.transfer),
    ))
      if (transfer) await api("cancelTransfer", { transfer });
  }
  return (
    <Box title="Restore preview" locked={busy}>
      <h3>{s.details.name}</h3>
      <p>
        {t(
          "Checkpoint reopens supported references and layouts. It cannot recover unsaved edits or memory.",
        )}
      </p>
      {status.some((i) => i.msg === "Application updated") && (
        <p className="warning">{t("Update explanation")}</p>
      )}
      {git && (
        <details className="warning">
          <summary>{t("Git context changed")}</summary>
          <pre>{s.details.git}</pre>
          <hr />
          <pre>{git}</pre>
        </details>
      )}
      {s.details.imported && (
        <p className="warning">
          {t(
            "Imported references require review. Map apps and locate local files before use.",
          )}
        </p>
      )}
      {!done && !busy && (
        <>
          {s.items.some((i) => i.kind === "tab") && (
            <Choice
              label="Duplicate tabs"
              value={policy}
              change={duplicates}
              items={["allow", "window", "profile", "global"]}
            />
          )}
          <Choice
            label="Mode"
            value={String(mode)}
            items={modes.map((m, n) => [String(n), t(m)])}
            change={(v) => pick(Number(v))}
          />
        </>
      )}
      <div className="row wrap">
        <b className="grow">
          {done
            ? Object.values(report).filter((r) => r.ok).length
            : status.filter((v) => v.ok).length}{" "}
          / {done ? ledger.original.length : s.items.length}{" "}
          {t(done ? "Confirmed" : "Ready")}
        </b>
        {!done && !busy && (
          <button onClick={() => pick(0)}>{t("Restore available")}</button>
        )}
        {!busy && (
          <button
            onClick={() =>
              help(
                Object.values(report)
                  .find((v) => !v.ok)
                  ?.msg.split(" · ")[0] ||
                  status.find((v) => !v.ok)?.msg ||
                  "Restore",
              )
            }
          >
            {t("Assistant")}
          </button>
        )}
      </div>
      {done && (
        <div className="row wrap" role="status">
          {Object.entries(counts(ledger)).map(
            ([k, v]) =>
              v > 0 && (
                <small key={k}>
                  {t(k)} · {v}
                </small>
              ),
          )}
        </div>
      )}
      {!done && !busy && status.length > 0 && (
        <div className="row wrap">
          {[...new Set(status.map((v) => v.msg))].map((msg) => (
            <small key={msg}>
              {t(msg)} · {status.filter((v) => v.msg === msg).length}
            </small>
          ))}
        </div>
      )}
      {review && (
        <section className="panel stack">
          <h3>{t("Review changes")}</h3>
          {[review.before, review.after].map(
            (a, n) =>
              a && (
                <div key={n}>
                  <b>{t(n ? "New identity" : "Saved identity")}</b>
                  <p className={!a.publisher ? "warning" : ""}>
                    {a.publisher || t("Publisher unverified")}
                  </p>
                  <small dir="ltr" className="path">
                    {a.path}
                    <br />
                    SHA-256 · {a.digest}
                  </small>
                </div>
              ),
          )}
          {!review.after && <p dir="ltr">{review.path}</p>}
          <div className="row wrap">
            <button onClick={() => show(undefined)}>{t("Cancel")}</button>
            <button
              className="surface"
              onClick={() => run(() => approve(false))}
            >
              {t("Use once")}
            </button>
            {s.kind === "manual" && !s.details.protected && (
              <button
                className="primary"
                onClick={() => run(() => approve(true))}
              >
                {t("Approve and save")}
              </button>
            )}
          </div>
        </section>
      )}
      {mapping && (
        <section className="panel">
          <h3>{t("Choose an open app")}</h3>
          {mapping.apps.map((i, n) => (
            <button
              key={n}
              onClick={() => run(() => inspect(mapping.index, i.key))}
            >
              <Line i={i} />
            </button>
          ))}
          <button onClick={() => map(undefined)}>{t("Cancel")}</button>
        </section>
      )}
      {busy && (
        <progress
          max={chosen.length}
          value={
            ledger.original.filter((n) => ledger.history[n]?.length).length
          }
        />
      )}
      {done && (
        <>
          <h3>{t("Restoration report")}</h3>
          {Object.values(report).some((v) => !v.ok) && (
            <p>{t("Partial instructions")}</p>
          )}
        </>
      )}
      {previewFailed ? (
        <button onClick={() => recheck((n) => n + 1)}>{t("Retry")}</button>
      ) : status.length < s.items.length ? (
        <Loading />
      ) : (
        s.items.map((i, n) => {
          i = temp[n]?.item ?? i;
          const state = report[n] || status[n];
          if (done && !report[n]) return null;
          return (
            <div className="row item" key={n}>
              <label className="grow row">
                {!done && (
                  <input
                    type="checkbox"
                    disabled={busy || !state.ok || !!review}
                    checked={chosen.includes(n)}
                    onChange={() => {
                      select(toggle(chosen, n));
                      change(1);
                    }}
                  />
                )}
                <Line i={i} />
              </label>
              <small
                className={
                  "row " + (!state.ok ? "warning" : report[n] ? "success" : "")
                }
              >
                {!state.ok ? <AlertTriangle /> : report[n] && <CheckCircle2 />}
                {running === n
                  ? t("Launch requested")
                  : state.msg.split(" · ").map(t).join(" · ")}
              </small>
              {done && (
                <details className="attempts">
                  <summary>
                    {t("Attempts")} · {ledger.history[n]?.at(-1)?.attempt}
                  </summary>
                  {ledger.history[n]?.map((a, i) => (
                    <p key={i}>
                      {a.attempt} · {time(a.timestamp)} · {t(a.msg)} {a.method}{" "}
                      {a.nativeError} · {a.elapsed} ms {a.code}{" "}
                      {a.actions?.map(t).join(" · ")}
                    </p>
                  ))}
                </details>
              )}
              {!busy &&
                !done &&
                !state.ok &&
                (i.kind === "tab" || state.msg === "Transfer expired" ? (
                  <button onClick={() => go("Integrations")}>
                    {t("Integrations")}
                  </button>
                ) : (
                  <div className="stack">
                    {i.kind === "app" && (
                      <>
                        <button
                          className="surface"
                          onClick={() => run(() => inspect(n, "current"))}
                        >
                          {t("Review changes")}
                        </button>
                        <button onClick={() => run(() => inspect(n, "scan"))}>
                          {t("Choose an open app")}
                        </button>
                      </>
                    )}
                    <button onClick={() => run(() => inspect(n))}>
                      {t("Locate")}
                    </button>
                  </div>
                ))}
            </div>
          );
        })
      )}
      {!s.items.length && <p>{t("No supported items")}</p>}
      <div className="foot">
        {busy ? (
          <button
            onClick={() => {
              stop.current = true;
              void run(() => api("cancel"));
            }}
          >
            {t("Cancel")}
          </button>
        ) : done ? (
          <>
            {retries.map((op) => {
              const ids = subset(ledger, op);
              return ids.length ? (
                <button key={op} onClick={() => run(() => restore(ids))}>
                  <RotateCw />
                  {t(op)} · {ids.length}
                </button>
              ) : null;
            })}
            {waiting.length > 0 && (
              <button onClick={() => run(cancelTransfers)}>
                {t("Cancel transfers")}
              </button>
            )}
            <button className="primary" onClick={() => modal()}>
              {t("Done")}
            </button>
          </>
        ) : (
          <>
            {prefs.safety && (
              <>
                <button onClick={() => modal()}>{t("Cancel")}</button>
                <button
                  className="surface"
                  disabled={!chosen.length || !!review || !prefs.approved}
                  onClick={() => run(() => restore(chosen, true))}
                >
                  {t("Save & Restore")} · {current().name}
                </button>
              </>
            )}
            <button
              className="primary"
              disabled={!chosen.length || !!review}
              onClick={() => run(() => restore(chosen))}
            >
              {t(prefs.safety ? "Restore only" : "Restore")} · {chosen.length}
              <ChevronRight />
            </button>
          </>
        )}
      </div>
    </Box>
  );
}
