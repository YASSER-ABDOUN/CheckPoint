import { useState, useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import { api, go, useApp, set, run, mutate, ask, toast, modal } from "./store";
import { validPassphrase } from "./model";
import { Passphrases, Toggle, time } from "./common";
import { t } from "./locale";
import { edition, articles, retrieve } from "./knowledge";
type Connection = {
  expires: number;
  delivered: number;
  name: string;
  seen: number;
  registered: boolean;
};
type Timer = {
  attempt: number;
  success: number;
  next: number;
  retry: number;
  failures: number;
};
type StorageStats = {
  database: number;
  scheduled: number;
  migrations: number;
  rows: [string, number, number][];
  history: [number, number];
  timer: Timer;
};
function Schedule({ timer }: { timer?: Timer }) {
  return (
    timer && (
      <div className="pair">
        {(
          [
            ["Last attempt", timer.attempt],
            ["Last successful backup", timer.success],
            ["Next backup", timer.next],
            ["Next retry", timer.retry],
          ] as const
        ).map(([k, d]) => (
          <small key={k}>
            {t(k)} · {d ? time(d) + " " + time(d, true) : "—"}
          </small>
        ))}
        {timer.failures > 0 && (
          <p className="warning">
            {t("Backup failures")} · {timer.failures}
          </p>
        )}
      </div>
    )
  );
}
const size = (n: number) =>
  n < 1024
    ? n + " B"
    : n < 1048576
      ? (n / 1024).toFixed(1) + " KiB"
      : (n / 1048576).toFixed(2) + " MiB";
export function StorageManager() {
  const [stats, show] = useState<StorageStats>(),
    [epoch, bump] = useState(0);
  useEffect(() => {
    let active = true;
    void run(async () => {
      const d = await api<StorageStats>("storage");
      if (active) show(d);
    });
    return () => {
      active = false;
    };
  }, [epoch]);
  return (
    <>
      <div className="row wrap">
        <button className="surface" onClick={() => bump((v) => v + 1)}>
          {t("Refresh")}
        </button>
        <button onClick={() => run(() => api("openDataFolder"))}>
          {t("Open data folder")}
        </button>
        <button onClick={() => go("Recently Deleted")}>
          {t("Recently Deleted")}
        </button>
      </div>
      {stats && (
        <section className="panel stack">
          <h3>
            {t("Measured files")} ·{" "}
            {size(stats.database + stats.migrations + stats.scheduled)}
          </h3>
          <div className="pair">
            {(
              [
                ["SQLite", stats.database],
                ["Scheduled backups", stats.scheduled],
                ["Migration backups", stats.migrations],
              ] as const
            ).map(([k, n]) => (
              <p key={k}>
                {t(k)} · {size(n)}
              </p>
            ))}
          </div>
          <h4>{t("Encrypted records")}</h4>
          {[
            ...stats.rows,
            ["Versions", ...stats.history] as [string, number, number],
          ].map(([k, count, n]) => (
            <div className="row" key={k}>
              <span className="grow">
                {t(k === "trash" ? "Recently Deleted" : k)} · {count}
              </span>
              <bdi>{size(n)}</bdi>
            </div>
          ))}
          <small>{t("Storage accounting")}</small>
          <Schedule timer={stats.timer} />
        </section>
      )}
      <button
        className="surface"
        onClick={() =>
          run(async () => {
            await api("backup");
            bump((v) => v + 1);
            toast("Done");
          })
        }
      >
        {t("Create backup")}
      </button>
      <Backups key={epoch} />
    </>
  );
}
type Info = {
  backupTimer?: Timer;
  integrations: Connection[];
  healthy: boolean;
  version: string;
  bytes: number;
  windowsBuild: string;
  webview: string;
  lastAuto: number;
  errors: [number, string][];
};
export function Connections({
  browser,
  epoch,
}: {
  browser: string;
  epoch: number;
}) {
  const [list, update] = useState<Connection[]>([]);
  async function refresh() {
    update(await api<Connection[]>("connections"));
  }
  useEffect(() => {
    void run(refresh);
  }, [epoch]);
  return (
    <>
      <p className="path">{browser}://extensions</p>
      {list.map((i) => (
        <p key={i.name}>
          {i.name} ·{" "}
          {t(
            i.name === "code"
              ? i.seen
                ? "Editor companion"
                : "Installation unknown"
              : i.registered
                ? "Registered"
                : "Unregistered",
          )}{" "}
          · {i.seen ? time(i.seen, true) : t("No handshake")} ·{" "}
          {t(
            !i.registered && i.name !== "code"
              ? "Requires setup"
              : Date.now() - i.seen < 900000
                ? "Connected"
                : "Disconnected",
          )}
          {i.expires > 0 && (
            <small>
              {i.expires < Date.now()
                ? t("Transfer expired")
                : t(
                    i.delivered
                      ? "Transfer available"
                      : "Waiting for companion",
                  ) +
                  " · " +
                  t("Transfer expires in") +
                  " " +
                  Math.ceil((i.expires - Date.now()) / 60000) +
                  " min"}
            </small>
          )}
        </p>
      ))}
      <div className="row wrap">
        <button className="surface" onClick={() => run(refresh)}>
          {t("Refresh")}
        </button>
        <button
          onClick={() =>
            run(async () => {
              if (await ask(t("Unregister") + " " + browser + "?")) {
                await api("unregister", { browser });
                await refresh();
              }
            })
          }
        >
          {t("Unregister")} · {browser}
        </button>
      </div>
    </>
  );
}
export function Backups() {
  const [pass, password] = useState(""),
    [confirm, repeat] = useState(""),
    [list, update] = useState<string[]>([]),
    [preview, show] = useState<{
      token: string;
      projects: string[];
      count: number;
      versions: number;
    }>();
  useEffect(() => {
    void run(async () => update(await api<string[]>("backups")));
  }, []);
  function inspect(scheduled = "", portable = false) {
    void run(async () => {
      show(undefined);
      try {
        show(
          await api("inspect", { scheduled, password: portable ? pass : "" }),
        );
      } finally {
        password("");
        repeat("");
      }
    });
  }
  return (
    <>
      <p>{t("Backup help")}</p>
      <div className="row wrap">
        <button className="surface" onClick={() => inspect()}>
          {t("Review local backup")}
        </button>
      </div>
      <Passphrases
        value={pass}
        setValue={password}
        confirm={confirm}
        repeat={repeat}
      />
      <div className="row wrap">
        <button
          disabled={!validPassphrase(pass) || pass !== confirm}
          className="surface"
          onClick={() =>
            run(async () => {
              try {
                await api("archive", { password: pass });
              } finally {
                password("");
                repeat("");
              }
              toast("Done");
            })
          }
        >
          {t("Export portable backup")}
        </button>
        <button
          disabled={!validPassphrase(pass)}
          onClick={() => inspect("", true)}
        >
          {t("Review portable backup")}
        </button>
      </div>
      {list.map((k) => (
        <button className="start" key={k} onClick={() => inspect(k)}>
          {time(+k.slice(5, 18))} · {t("Review local backup")}
        </button>
      ))}
      {preview && (
        <section className="panel stack">
          <h3>{t("Recovery preview")}</h3>
          <p>{preview.projects.join(" · ")}</p>
          <p>
            {t("All Checkpoints")} · {preview.count} / {t("Versions")} ·{" "}
            {preview.versions}
          </p>
          <button
            className="primary"
            onClick={() =>
              run(async () => {
                if (await ask(t("Recover into new projects") + "?")) {
                  await mutate("recoverBackup", { token: preview.token });
                  go("Projects");
                }
              })
            }
          >
            {t("Recover into new projects")}
          </button>
        </section>
      )}
    </>
  );
}
function navigate(section: string) {
  if (
    section === "Recently Deleted" ||
    section === "Integrations" ||
    section === "Storage"
  )
    go(section);
  else {
    go("Settings");
    set({ section });
  }
}
export function Diagnostics() {
  const [info, update] = useState<Info>();
  const os = useApp((st) => st.lib?.capabilities?.os);
  const report = useApp((st) => st.report);
  const refresh = async () =>
    update(await api<Info>("diagnostics", { export: false }));
  useEffect(() => {
    void run(refresh);
  }, []);
  const code =
    report?.codes.find((v) => v.startsWith("CP-")) || info?.errors[0]?.[1];
  return (
    <>
      <h2>{t("Diagnostics")}</h2>
      <div className="row wrap">
        <button className="primary" onClick={() => run(refresh)}>
          {t("Run diagnostics")}
        </button>
        <button
          className="surface"
          disabled={!info}
          onClick={() =>
            run(async () => {
              await navigator.clipboard.writeText(
                JSON.stringify({ ...info, restore: report?.codes }, null, 2),
              );
              toast("Done");
            })
          }
        >
          {t("Copy sanitized report")}
        </button>
        <button
          className="surface"
          onClick={() => run(() => api("diagnostics", { export: true }))}
        >
          {t("Export")}
        </button>
        <button onClick={() => go("Integrations")}>{t("Integrations")}</button>
        <button
          onClick={() => {
            go("Assistant");
            set({ topic: code });
          }}
        >
          {t("Assistant")}
        </button>
      </div>
      {info && (
        <>
          <h3>
            Checkpoint {info.version} · {os} {info.windowsBuild} · WebView{" "}
            {info.webview}
          </h3>
          <p>
            SQLite · {t(info.healthy ? "Ready" : "CP-102")} ·{" "}
            {(info.bytes / 1048576).toFixed(2)} MB
          </p>
          <p>
            {t("Last automatic save")} ·{" "}
            {info.lastAuto ? time(info.lastAuto) : "—"}
          </p>
          <Schedule timer={info.backupTimer} />
          {info.integrations.map((i) => (
            <p key={i.name}>
              {i.name} ·{" "}
              {t(
                i.name === "code"
                  ? i.seen
                    ? "Editor companion"
                    : "Installation unknown"
                  : i.registered
                    ? "Registered"
                    : "Unregistered",
              )}{" "}
              · {i.seen ? time(i.seen) : t("No handshake")}
            </p>
          ))}
          <h3>{t("Recent errors")}</h3>
          {info.errors.map(([date, code], n) => (
            <p key={n}>
              {time(date)} · {t(code)}
            </p>
          ))}
          {report && (
            <>
              <h3>{t("Restoration report")}</h3>
              <p>{report.codes.map(t).join(" · ")}</p>
              <button
                onClick={() =>
                  run(async () =>
                    modal("restore", await api("full", { id: report.id })),
                  )
                }
              >
                {t("Retry")}
              </button>
            </>
          )}
        </>
      )}
    </>
  );
}

type Ticket = {
  token: string;
  body: string;
  provider: string;
  question: string;
  seq: number;
};
type Pair = { question: string; response: string };
import {
  ArrowUp,
  Copy,
  Minus,
  Maximize2,
  Settings,
  Square,
  Plus,
  X,
  History,
} from "lucide-react";
export function Assistant() {
  const { assistant: open, lib, topic, report, dialog } = useApp(),
    p = lib!.prefs;
  const [q, write] = useState(""),
    [ticket, show] = useState<Ticket>(),
    [chat, append] = useState<Pair[]>([]),
    [past, archive] = useState<Pair[][]>([]),
    [expanded, expand] = useState(false),
    [busy, wait] = useState(false),
    [status, notify] = useState(""),
    [draft, stream] = useState(""),
    [attach, share] = useState(false),
    [context, include] = useState(false),
    [length, limit] = useState(3),
    [history, browse] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null),
    button = useRef<HTMLButtonElement>(null),
    body = useRef<HTMLDivElement>(null),
    active = useRef(""),
    sequence = useRef(0),
    locked = useRef(false);
  const provider = p.privacy ? "offline" : p.ai || "offline",
    offline = provider === "offline",
    hits = retrieve(q);
  const diag = JSON.stringify(
    {
      version: edition,
      capabilities: lib!.capabilities,
      restore:
        report?.details?.slice(0, 15) ??
        report?.codes.filter((c) => /^CP-\d+$/.test(c)).slice(0, 15),
    },
    null,
    2,
  );
  function invalidate() {
    sequence.current++;
    show(undefined);
  }
  function change(value: string) {
    invalidate();
    write(value);
    notify("");
  }
  function stop() {
    invalidate();
    active.current = "";
    locked.current = false;
    wait(false);
    stream("");
    notify("Cancelled");
    void api("stopAnswer").catch(() => undefined);
  }
  function minimize() {
    set({ assistant: false });
    button.current?.focus();
  }
  function fresh(clear = false) {
    if (locked.current) stop();
    if (clear) archive([]);
    else if (p.history && chat.length) archive([chat, ...past].slice(0, 8));
    append([]);
    browse(false);
    change("");
    include(false);
    share(false);
  }
  useEffect(() => {
    const clear = () => fresh(true);
    window.addEventListener("clear-chat", clear);
    return () => window.removeEventListener("clear-chat", clear);
  }, [chat, past, p.history]);
  useEffect(() => {
    if (!p.history) archive([]);
  }, [p.history]);
  useEffect(() => {
    if (locked.current) stop();
    invalidate();
    share(false);
    include(false);
    notify("");
  }, [provider, p.model, p.privacy]);
  useEffect(() => {
    if (open && !dialog) {
      if (topic && !locked.current) {
        change(topic);
        set({ topic: undefined });
      }
      input.current?.focus();
    }
  }, [open, topic, dialog]);
  useEffect(() => {
    const off = listen<{ token: string; delta: string }>("answer", (e) => {
      if (active.current === e.payload.token)
        stream((v) => v + e.payload.delta);
    });
    return () => {
      void off.then((f) => f());
    };
  }, []);
  useEffect(() => {
    if (body.current && (draft || chat.length || ticket))
      body.current.scrollTop = body.current.scrollHeight;
  }, [draft, chat, ticket]);
  function record(question: string, response: string) {
    append((old) => [...old, { question, response }].slice(-20));
    write("");
    share(false);
    stream("");
    show(undefined);
  }
  async function submit() {
    if (!q.trim() || locked.current) return;
    const question = q.trim();
    if (offline) {
      record(
        question,
        hits.length
          ? t(hits[0].title) + "\n" + hits[0].body(p.lang)
          : t("No article"),
      );
      return;
    }
    if (
      ticket &&
      (ticket.seq !== sequence.current || ticket.question !== question)
    )
      return;
    const seq = ++sequence.current;
    locked.current = true;
    wait(true);
    notify("");
    try {
      if (!ticket) {
        const text = [
          context ? JSON.stringify(chat.slice(-length)).slice(-3000) : "",
          ...hits.slice(0, 2).map((a) => a.body(p.lang)),
          attach ? diag : "",
          question,
        ]
          .filter(Boolean)
          .join("\n\n");
        const result = await api<Ticket>("prepare", { text });
        if (sequence.current === seq) show({ ...result, question, seq });
      } else {
        active.current = ticket.token;
        show(undefined);
        stream("");
        const response = await api<string>("sendQuestion", {
          token: ticket.token,
        });
        if (sequence.current === seq) {
          record(question, response);
          notify("Connected");
        }
      }
    } catch (e) {
      if (sequence.current === seq) notify(String(e));
    } finally {
      if (sequence.current === seq) {
        active.current = "";
        locked.current = false;
        wait(false);
      }
    }
  }
  function edit(value: string) {
    if (locked.current && !active.current) {
      locked.current = false;
      wait(false);
    }
    change(value);
  }
  const editOptions = (v: boolean, change: (v: boolean) => void) => {
    invalidate();
    change(v);
  };
  return (
    <>
      <button
        ref={button}
        hidden={!!dialog}
        className={"assistantToggle" + (busy ? " busy" : "")}
        title={t("Assistant") + " · " + (p.assistantKey ?? "Ctrl+Shift+A")}
        aria-label={t("Assistant")}
        aria-expanded={!!open}
        aria-controls="assistant"
        onClick={() => (open ? minimize() : set({ assistant: true }))}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 28 28"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m13 3-9 5v11l10 6 10-6v-6M4 8l10 6 4-2m-4 2v11M22 2v7m-3.5-3.5h7" />
          <path d="m8 14 2 1" />
        </svg>
      </button>
      <section
        hidden={!open || !!dialog}
        id="assistant"
        aria-label={t("Assistant")}
        className={"stack helpdesk" + (expanded ? " expanded" : "")}
      >
        <div className="chatHeader stack">
          <div className="row">
            <strong className="grow">Checkpoint · {t("Assistant")}</strong>
            <button title={t("New conversation")} onClick={() => fresh()}>
              <Plus />
            </button>
            <button
              title={t("Session history")}
              onClick={() => browse(!history)}
            >
              <History />
            </button>
            <button
              title={t("Settings")}
              onClick={() => {
                minimize();
                navigate("AI Assistant");
              }}
            >
              <Settings />
            </button>
            <button title={t("Collapse")} onClick={minimize}>
              <Minus />
            </button>
            <button title={t("Expand")} onClick={() => expand(!expanded)}>
              <Maximize2 />
            </button>
            <button
              title={t("Close")}
              onClick={() => {
                if (busy) stop();
                invalidate();
                minimize();
              }}
            >
              <X />
            </button>
          </div>
          <small>
            {offline ? "Checkpoint" : provider + " · " + p.model} ·{" "}
            {t(
              busy
                ? "Working…"
                : status || (offline ? "offline" : "Not tested"),
            )}
          </small>
        </div>
        <div className="conversation scroll grow" ref={body}>
          {history && (
            <div className="stack">
              <b>{t("Session history")}</b>
              {past.map((c, n) => (
                <button
                  key={n}
                  disabled={busy}
                  onClick={() => {
                    fresh();
                    append(c);
                  }}
                >
                  {c[0].question.slice(0, 50)}
                </button>
              ))}
              <button className="danger" onClick={() => fresh(true)}>
                {t("Clear history")}
              </button>
            </div>
          )}
          {chat.map((pair, n) => (
            <div key={n} className="stack">
              <div className="question" dir="auto">
                {pair.question}
              </div>
              <div className="response" dir="auto">
                {pair.response}
              </div>
              <button
                title={t("Copy")}
                onClick={() =>
                  run(async () => {
                    await navigator.clipboard.writeText(pair.response);
                    toast("Done");
                  })
                }
              >
                <Copy />
                {t("Copy")}
              </button>
            </div>
          ))}
          {busy && (
            <div className="response" aria-live="polite" dir="auto">
              {draft || t("Working…")}
            </div>
          )}
          {!ticket && !busy && (q || !chat.length) && (
            <>
              <small>
                {t("Documentation search")} · {edition}
              </small>
              {!hits.length && <p>{t("No article")}</p>}
              {(hits.length ? hits : articles).slice(0, 6).map((a, n) => (
                <details key={a.title} className="topic" open={!!q && n === 0}>
                  <summary>{t(a.title)}</summary>
                  <p>{a.body(p.lang)}</p>
                  <div className="row">
                    <button
                      className="link"
                      onClick={() => {
                        minimize();
                        navigate(a.section);
                      }}
                    >
                      {t(a.section)}
                    </button>
                    <button onClick={() => change(t(a.title))}>
                      {t("Ask Assistant")}
                    </button>
                  </div>
                </details>
              ))}
            </>
          )}
          {!offline && !ticket && !busy && (
            <>
              <Toggle
                label="Attach report"
                on={attach}
                change={(v) => editOptions(v, share)}
              />
              {attach && <pre>{diag}</pre>}
              {chat.length > 0 && (
                <Toggle
                  label="Share context"
                  on={context}
                  change={(v) => editOptions(v, include)}
                />
              )}
              {context && (
                <label>
                  {t("Previous turns")}
                  <input
                    type="number"
                    min="1"
                    max="6"
                    value={length}
                    onChange={(e) => {
                      invalidate();
                      limit(Math.min(6, Math.max(1, +e.target.value)));
                    }}
                  />
                </label>
              )}
            </>
          )}
          {ticket && (
            <div className="stack">
              <b>
                {ticket.provider} · {t("Review help")}
              </b>
              <pre dir="ltr">{ticket.body}</pre>
              <button onClick={invalidate}>{t("Cancel")}</button>
            </div>
          )}
        </div>
        <div className="composer stack">
          <textarea
            ref={input}
            rows={2}
            aria-label={t("Ask about Checkpoint")}
            placeholder={t("Ask about Checkpoint")}
            value={q}
            disabled={busy && !!active.current}
            maxLength={1500}
            onChange={(e) => edit(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                void submit();
              }
            }}
          />
          <div className="row">
            <small className="grow">
              {t(
                p.privacy
                  ? "Privacy mode"
                  : offline
                    ? "Local only"
                    : "Review required",
              )}
            </small>
            {busy ? (
              <button className="surface" onClick={stop}>
                <Square />
                {t("Cancel")}
              </button>
            ) : (
              <button
                className="primary"
                disabled={!q.trim()}
                onClick={() => void submit()}
              >
                {t(
                  offline
                    ? "Search"
                    : ticket
                      ? "Send approved request"
                      : "Review request",
                )}
                <ArrowUp />
              </button>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
