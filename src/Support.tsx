import { useState, useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import { api, go, useApp, set, run, mutate, ask, toast, modal } from "./store";
import { Field, Toggle, time } from "./common";
import { t } from "./locale";
import { edition, articles, retrieve } from "./knowledge";
type Connection = { name: string; seen: number; registered: boolean };
type Info = {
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
          {i.name} · {t(i.registered ? "Registered" : "Unregistered")} ·{" "}
          {i.seen ? time(i.seen, true) : t("No handshake")}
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
      show(await api("inspect", { scheduled, password: portable ? pass : "" }));
      password("");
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
      <Field
        label="Passphrase"
        value={pass}
        type="password"
        change={password}
      />
      <div className="row wrap">
        <button
          disabled={pass.length < 12}
          className="surface"
          onClick={() =>
            run(async () => {
              await api("archive", { password: pass });
              password("");
              toast("Done");
            })
          }
        >
          {t("Export portable backup")}
        </button>
        <button disabled={pass.length < 12} onClick={() => inspect("", true)}>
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
            Checkpoint {info.version} · Windows {info.windowsBuild} · WebView2{" "}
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
          {info.integrations.map((i) => (
            <p key={i.name}>
              {i.name} · {t(i.registered ? "Registered" : "Unregistered")} ·{" "}
              {i.seen ? time(i.seen) : t("No handshake")}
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
type Ticket = { token: string; body: string; provider: string };
let history: string[] = [];
export function Assistant() {
  const { lib, topic, report } = useApp(),
    p = lib!.prefs;
  const [q, change] = useState(
      topic === "Test connection" ? "Test connection" : topic || "",
    ),
    [ticket, review] = useState<Ticket>(),
    [answer, reply] = useState(""),
    [busy, wait] = useState(false),
    [attach, share] = useState(false),
    [chat, remember] = useState(p.history ? history : []);
  const active = useRef("");
  const model = p.ai && p.ai !== "offline" && !p.privacy;
  const hits = retrieve(q);
  const diag = JSON.stringify({
    version: edition,
    restore: report?.codes.slice(0, 20) ?? [],
  });
  useEffect(() => {
    if (!p.history) history = [];
    const off = listen<{ token: string; delta: string }>("answer", (e) => {
      if (active.current === e.payload.token)
        reply((old) => old + e.payload.delta);
    });
    return () => {
      void off.then((f) => f());
      if (active.current) void api("stopAnswer");
    };
  }, []);
  async function prepare() {
    const text = [
      q,
      ...hits.slice(0, 2).map((a) => a.body(p.lang)),
      attach ? diag : "",
    ]
      .filter(Boolean)
      .join("\n");
    review(await api<Ticket>("prepare", { text }));
  }
  async function send() {
    if (!ticket) return;
    active.current = ticket.token;
    wait(true);
    reply("");
    review(undefined);
    try {
      const result = await api<string>("sendQuestion", { token: ticket.token });
      if (active.current !== ticket.token) return;
      reply(result);
      if (p.history) {
        history = [q + "\n" + result, ...chat].slice(0, 10);
        remember(history);
      }
    } catch (e) {
      if (active.current) reply(t(String(e)));
    } finally {
      active.current = "";
      wait(false);
    }
  }
  function reset(v: string) {
    change(v);
    review(undefined);
    reply("");
  }
  return (
    <div className="stack helpdesk">
      <div className="row wrap">
        <h2 className="grow">Checkpoint Assistant</h2>
        <button onClick={() => navigate("AI Assistant")}>
          {t("Settings")}
        </button>
        <button onClick={() => go("Diagnostics")}>{t("Diagnostics")}</button>
      </div>
      <p>
        {t("offline")} · {edition}
        {model ? " / " + p.ai + " · " + p.model : ""}
      </p>
      <input
        autoFocus
        aria-label={t("Search")}
        placeholder={t("Ask about Checkpoint")}
        value={q}
        disabled={busy}
        onChange={(e) => reset(e.target.value)}
      />
      {model && (
        <>
          <Toggle
            label="Attach report"
            on={attach}
            change={(v) => {
              review(undefined);
              share(v);
            }}
          />
          {attach && <pre>{diag}</pre>}
          {busy ? (
            <button
              onClick={() => {
                active.current = "";
                void run(() => api("stopAnswer"));
                reply(t("Cancelled"));
              }}
            >
              {t("Cancel")}
            </button>
          ) : ticket ? (
            <div className="stack panel">
              <b>
                {ticket.provider} · {t("Review help")}
              </b>
              <pre>{ticket.body}</pre>
              <div className="row">
                <button className="primary" onClick={() => run(send)}>
                  {t("Send approved request")}
                </button>
                <button onClick={() => review(undefined)}>{t("Cancel")}</button>
              </div>
            </div>
          ) : (
            <button
              className="surface"
              disabled={!q.trim()}
              onClick={() => run(prepare)}
            >
              {t("Review request")} · {p.ai}
            </button>
          )}
          {answer && (
            <p dir="auto" className="pre panel">
              {answer}
            </p>
          )}
        </>
      )}
      {chat.length > 0 && (
        <details>
          <summary>{t("Session history")}</summary>
          <button
            onClick={() => {
              history = [];
              remember([]);
              reply("");
            }}
          >
            {t("Clear history")}
          </button>
          {chat.map((entry, i) => (
            <p key={i} dir="auto" className="pre">
              {entry}
            </p>
          ))}
        </details>
      )}
      {!hits.length && <p>{t("No article")}</p>}
      {(hits.length ? hits : articles).map((a, n) => (
        <details className="topic" key={a.title} open={n === 0}>
          <summary>{t(a.title)}</summary>
          <p>{a.body(p.lang)}</p>
          <button className="start link" onClick={() => navigate(a.section)}>
            {t(a.section)}
          </button>
        </details>
      ))}
    </div>
  );
}
