import { useEffect, useState, useRef } from "react";
import {
  ChevronRight,
  GitBranch,
  AlertTriangle,
  CheckCircle2,
  RotateCw,
} from "lucide-react";
import { api, modal, run, ask, mutate, get, useApp, saveAction } from "./store";
import { Line } from "./Capture";
import {
  Box,
  Choice,
  Counts,
  Loading,
  SymbolIcon,
  time,
  Toggle,
} from "./common";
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
  const other = choices[idx],
    diff = other && differences(s, other);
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
    [companion, send] = useState(false),
    [done, finish] = useState(false);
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
    });
  }, [s.updated]);
  async function locate(index: number, item?: Item) {
    if (s.items[index].kind === "app" && !item) {
      const { items } = await api<{ items: Item[] }>("scan", {
        project: s.project,
      });
      map({ index, apps: items.filter((i) => i.kind === "app") });
      return;
    }
    await mutate(item ? "map" : "locate", { id: s.id, index, item });
    map(undefined);
    modal(
      "restore",
      get().lib!.saves.find((v) => v.id === s.id),
    );
  }
  async function restore(indices: number[]) {
    if (
      (prefs.confirm ||
        s.details.imported ||
        indices.some(
          (n) => s.items[n].kind === "tab" || s.items[n].kind === "document",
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
    const pending = new Set(indices.sort((a, b) => a - b));
    while (pending.size && !stop.current) {
      const index = [...pending][0],
        kind = s.items[index].kind;
      const bridge = kind === "code" || (companion && kind === "tab");
      const batch = bridge
        ? [...pending].filter((n) => s.items[n].kind === kind)
        : [index];
      let state: Status;
      try {
        const msg = bridge
          ? (await api("send", { id: s.id, indices: batch, kind }),
            t("Ready in companion for 10 minutes"))
          : await api<string>("restore", { id: s.id, index });
        state = { ok: true, msg };
        success++;
      } catch (e) {
        state = { ok: false, msg: typeof e === "string" ? e : "Failed" };
      }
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
    if (success) await mutate("restored", { id: s.id });
  }
  const retry = Object.keys(report)
    .map(Number)
    .filter((n) => !report[n].ok);
  return (
    <Box title="Restore preview" locked={busy}>
      <h3>{s.details.name}</h3>
      <p>
        {t(
          "Checkpoint reopens supported references and layouts. It cannot recover unsaved edits or memory.",
        )}
      </p>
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
          {s.items.some((i) => i.kind === "tab") && (
            <Toggle
              label="Use browser companion for groups and pinned tabs"
              on={companion}
              change={send}
            />
          )}
        </>
      )}
      {mapping && (
        <section className="panel">
          <h3>{t("Choose an open app")}</h3>
          {mapping.apps.map((i, n) => (
            <button key={n} onClick={() => run(() => locate(mapping.index, i))}>
              <Line i={i} />
            </button>
          ))}
          <button onClick={() => map(undefined)}>{t("Cancel")}</button>
        </section>
      )}
      {busy && (
        <progress max={chosen.length} value={Object.keys(report).length} />
      )}
      {done && <h3>{t("Restoration report")}</h3>}
      {status.length < s.items.length ? (
        <Loading />
      ) : (
        s.items.map((i, n) => {
          const state = report[n] || status[n];
          if (done && !report[n]) return null;
          return (
            <div className="row item" key={n}>
              <label className="grow row">
                {!done && (
                  <input
                    type="checkbox"
                    disabled={busy || !state.ok}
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
                {t(state.msg)}
              </small>
              {!state.ok &&
                !done &&
                s.kind === "manual" &&
                !s.details.protected &&
                i.kind !== "code" && (
                  <button
                    className="surface"
                    onClick={() => run(() => locate(n))}
                  >
                    {t("Locate")}
                  </button>
                )}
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
            disabled={!chosen.length}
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
