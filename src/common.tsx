import {
  useState,
  useEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  AppWindow,
  Folder,
  Globe,
  FileText,
  Terminal,
  Code2,
  Layers,
  Briefcase,
  BookOpen,
  Palette,
  X,
  Plus,
  Check,
  LoaderCircle,
} from "lucide-react";
import { modal, set, useApp, get } from "./store";
import type { Item, Project, Save } from "./model";
import { t } from "./locale";
export const icons = { Layers, Briefcase, BookOpen, Code2, Palette, Folder };
export const types = {
  app: AppWindow,
  folder: Folder,
  document: FileText,
  terminal: Terminal,
  tab: Globe,
  code: Code2,
};
export function SymbolIcon({ p }: { p: Project }) {
  const Icon = icons[p.icon as keyof typeof icons] || Layers;
  return (
    <span className="symbol" style={{ "--project": p.color } as CSSProperties}>
      <Icon size={17} />
    </span>
  );
}
export function Glyph({ i }: { i: Item }) {
  const Icon = types[i.kind];
  return i.icon ? (
    <img
      alt=""
      width="18"
      height="18"
      src={"data:image/png;base64," + i.icon}
    />
  ) : (
    <Icon size={17} />
  );
}
export function time(value: number, relative = false) {
  const { lang, clock24 } = get().lib!.prefs;
  if (relative) {
    const min = Math.max(0, Math.round((Date.now() - value) / 60000));
    if (min === 0)
      return lang === "ar"
        ? "الآن"
        : lang === "fr"
          ? "À l’instant"
          : "Just now";
    return new Intl.RelativeTimeFormat(lang, { numeric: "auto" }).format(
      -Math.floor(min / (min >= 1440 ? 1440 : min >= 60 ? 60 : 1)),
      min >= 1440 ? "day" : min >= 60 ? "hour" : "minute",
    );
  }
  return new Date(value).toLocaleString(lang, {
    dateStyle: "medium",
    timeStyle: "short",
    hour12: !clock24,
  });
}
export function Counts({ s }: { s: Save }) {
  return (
    <div className="row counts">
      {(["app", "tab", "folder", "document"] as const).map((k) => {
        const Icon = types[k];
        const n = s.items.filter(
          (i) =>
            i.kind === k ||
            (k === "document" && i.kind === "code") ||
            (k === "app" && i.kind === "terminal"),
        ).length;
        return (
          <span key={k} title={t(k)}>
            <Icon size={14} />
            {n}{" "}
            {get().lib?.prefs.lang === "en"
              ? (k === "document" ? "doc" : k) + (n === 1 ? "" : "s")
              : t(k)}
          </span>
        );
      })}
    </div>
  );
}
export function Field({
  label,
  value,
  change,
  multi = false,
  type = "text",
  placeholder = "",
}: {
  label: string;
  value: string;
  change: (v: string) => void;
  multi?: boolean;
  type?: string;
  placeholder?: string;
}) {
  return (
    <label className="field">
      {t(label)}
      {multi ? (
        <textarea
          rows={3}
          value={value}
          onChange={(e) => change(e.target.value)}
        />
      ) : (
        <input
          type={type}
          value={value}
          placeholder={t(placeholder)}
          onChange={(e) => change(e.target.value)}
        />
      )}
    </label>
  );
}
export function Passphrases({
  value,
  setValue,
  confirm,
  repeat,
}: {
  value: string;
  setValue: (value: string) => void;
  confirm?: string;
  repeat: (value: string) => void;
}) {
  const [shown, toggle] = useState(false);
  const type = shown ? "text" : "password";
  return (
    <>
      <Field label="Passphrase" type={type} value={value} change={setValue} />
      {confirm !== undefined && (
        <Field
          label="Confirm passphrase"
          type={type}
          value={confirm}
          change={repeat}
        />
      )}
      <Toggle label="Show passphrase" on={shown} change={toggle} />
      <small>{t("Passphrase guidance")}</small>
      {confirm && value !== confirm && (
        <p className="warning" role="alert">
          {t("Passphrases differ")}
        </p>
      )}
    </>
  );
}
export function Toggle({
  label,
  on,
  change,
}: {
  label: string;
  on: boolean;
  change: (v: boolean) => void;
}) {
  return (
    <label className="row toggle">
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => change(e.target.checked)}
      />
      {t(label)}
    </label>
  );
}
export function Choice({
  label,
  value,
  items,
  change,
}: {
  label: string;
  value: string;
  items: (string | [string, string])[];
  change: (v: string) => void;
}) {
  return (
    <label className="field">
      {t(label)}
      <select value={value} onChange={(e) => change(e.target.value)}>
        {items.map((i) =>
          typeof i === "string" ? (
            <option key={i} value={i}>
              {t(i)}
            </option>
          ) : (
            <option key={i[0]} value={i[0]}>
              {i[1]}
            </option>
          ),
        )}
      </select>
    </label>
  );
}
export function ProjectSelect({
  value,
  change,
}: {
  value: string;
  change: (v: string) => void;
}) {
  const lib = useApp((s) => s.lib)!;
  return (
    <Choice
      label="Project"
      value={value}
      change={change}
      items={lib.projects.filter((p) => !p.archived).map((p) => [p.id, p.name])}
    />
  );
}
export function Box({
  title,
  children,
  close = () => modal(),
  locked = false,
}: {
  title: string;
  children: ReactNode;
  close?: () => void;
  locked?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  const error = useApp((s) => s.error);
  return (
    <dialog
      ref={ref}
      aria-label={t(title)}
      onCancel={(e) => {
        e.preventDefault();
        if (!locked) close();
      }}
    >
      <div className="row head">
        <h2 className="grow">{t(title)}</h2>
        <button disabled={locked} title={t("Close")} onClick={close}>
          <X />
        </button>
      </div>
      {error && (
        <button
          className="error"
          onClick={() => set({ error: "" })}
          role="alert"
        >
          {t(error)} <X />
        </button>
      )}
      <div className="body stack">{children}</div>
    </dialog>
  );
}
export function Loading() {
  return (
    <div className="row muted" role="status">
      <LoaderCircle className="spin" />
      {t("Working…")}
    </div>
  );
}
export function Empty({
  title,
  action,
  label,
}: {
  title: string;
  action?: () => void;
  label?: string;
}) {
  return (
    <div className="empty stack">
      <Layers size={28} />
      {t(title)}
      {action && (
        <button onClick={action}>
          <Plus />
          {t(label || "New Checkpoint")}
        </button>
      )}
    </div>
  );
}
export function Confirmation() {
  const ask = useApp((s) => s.ask);
  if (!ask) return null;
  function finish(ok: boolean) {
    ask?.resolve(ok);
    set({ ask: undefined });
  }
  return (
    <Box title="Confirm" close={() => finish(false)}>
      <p>{ask.message}</p>
      <div className="foot">
        <button onClick={() => finish(false)}>{t("Cancel")}</button>
        <button className="primary" onClick={() => finish(true)}>
          <Check />
          {t("Confirm")}
        </button>
      </div>
    </Box>
  );
}
