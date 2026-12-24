import { useEffect, useState, useRef } from "react";
import {
  ChevronRight,
  GitBranch,
  AlertTriangle,
  CheckCircle2,
  RotateCw,
} from "lucide-react";
import {
  api,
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
  confirmed,
  canRetry,
  toggle,
  differences,
} from "./model";
import { t } from "./locale";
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
        {t("Created")} · {time(s.created)}{" "}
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
  useEffect(() => {
    if (versions)
      void run(async () => update(await api<Save[]>("versions", { id: s.id })));
  }, []);
  const [loaded, resolve] = useState<Save>();
  const choice = choices[idx];
  useEffect(() => {
    let active = true;
    resolve(undefined);
    if (choice)
      void run(async () => {
        const v = await full(choice);
        if (active) resolve(v);
      });
    return () => {
      active = false;
    };
  }, [choice]);
  if (choice && !loaded)
    return (
      <Box title="Compare">
        <Loading />
      </Box>
    );
  const other = loaded,
    diff = differences(s, other ?? s);
  return (
    <Box title={versions ? "Versions" : "Compare"}>
      <h3>{s.details.name}</h3>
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
                        {s.details[field]} → {other.details[field]}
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
  const [mode, change] = useState(
      get().dialog === "selective" ? 1 : prefs.mode,
    ),
    [chosen, select] = useState<number[]>([]),
    [status, states] = useState<Status[]>([]),
    [report, record] = useState<Record<number, Status>>({}),
    [busy, wait] = useState(false),
    [mapping, map] = useState<{ index: number; apps: Item[] }>(),
    [review, show] = useState<Candidate>(),
    [temp, apply] = useState<Record<number, Temporary>>({}),
    [running, start] = useState(-1),
    [done, finish] = useState(false);
  const [git, compare] = useState<string | null>();
  const stop = useRef(false);
  function pick(m: number, list = status) {
    change(m);
    select(
      s.items.flatMap((item, i) =>
        matchesMode(item, m) && list[i]?.ok ? [i] : [],
      ),
    );
  }
  useEffect(() => {
    states([]);
    void run(async () => {
      const res = await api<Status[]>("preview", { id: s.id });
      states(res);
      pick(mode, res);
      if (s.details.git && prefs.developer)
        compare(await api<string | null>("compareGit", { id: s.id }));
    });
  }, [s.updated]);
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
    record({});
    modal("restore", await api<Save>("full", { id: s.id }));
  }
  function help(code: string) {
    go("Assistant");
    set({ topic: code });
  }
  async function restore(indices: number[]) {
    if (
      (prefs.confirm ||
        s.details.imported ||
        indices.some(
          (n) =>
            s.items[n].kind === "tab" ||
            ["terminal", "document"].includes(s.items[n].kind),
        )) &&
      !(await ask(
        t("Open selected resources? Only continue if you trust them.") +
          " (" +
          indices.length +
          ")",
      ))
    )
      return;
    stop.current = false;
    wait(true);
    finish(false);
    record({});
    let success = 0;
    const id = crypto.randomUUID();
    const codes: string[] = [];
    const pending = new Set(indices.sort((a, b) => a - b));
    while (pending.size && !stop.current) {
      const index = [...pending][0],
        kind = s.items[index].kind;
      start(index);
      const bridge = kind === "code" || kind === "tab";
      const batch = bridge
        ? [...pending].filter((n) => s.items[n].kind === kind)
        : [index];
      let state: Status;
      try {
        const msg = bridge
          ? (await api("send", {
              id: s.id,
              updated: s.updated,
              indices: batch,
              kind,
              tokens: batch.map((n) => temp[n]?.token || ""),
            }),
            "Queued")
          : await api<string>("restore", {
              id: s.id,
              index,
              updated: s.updated,
              run: id,
              token: temp[index]?.token || "",
            });
        state = { ok: confirmed(msg), msg };
        if (state.ok) success += batch.length;
      } catch (e) {
        state = { ok: false, msg: typeof e === "string" ? e : "Failed" };
      }
      codes.push(
        state.msg.match(/^CP-\d{3}/)?.[0] ??
          (state.ok
            ? "Confirmed"
            : state.msg === "Cancelled"
              ? "Cancelled"
              : canRetry(state.msg)
                ? "Failed"
                : "Requested"),
      );
      for (const n of batch) pending.delete(n);
      record((prev) => ({
        ...prev,
        ...Object.fromEntries(batch.map((n) => [n, state])),
      }));
      if (pending.size) await new Promise((r) => setTimeout(r, prefs.delay));
    }
    record((prev) => ({
      ...prev,
      ...Object.fromEntries(
        [...pending].map((n) => [n, { ok: false, msg: "Cancelled" }]),
      ),
    }));
    wait(false);
    finish(true);
    start(-1);
    set({ report: { id: s.id, codes } });
    if (success === indices.length && success > 0)
      await mutate("restored", { id: s.id });
  }
  const retry = Object.keys(report)
    .map(Number)
    .filter((n) => !report[n].ok && canRetry(report[n].msg));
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
          / {done ? Object.keys(report).length : s.items.length}{" "}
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
        <progress max={chosen.length} value={Object.keys(report).length} />
      )}
      {done && (
        <>
          <h3>{t("Restoration report")}</h3>
          {Object.values(report).some((v) => !v.ok) && (
            <p>{t("Partial instructions")}</p>
          )}
        </>
      )}
      {status.length < s.items.length ? (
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
            {retry.length > 0 && (
              <button onClick={() => run(() => restore(retry))}>
                <RotateCw />
                {t("Retry")}
              </button>
            )}
            <button className="primary" onClick={() => modal()}>
              {t("Done")}
            </button>
          </>
        ) : (
          <button
            className="primary"
            disabled={!chosen.length || !!review}
            onClick={() => run(() => restore(chosen))}
          >
            {t("Restore")} · {chosen.length}
            <ChevronRight />
          </button>
        )}
      </div>
    </Box>
  );
}
