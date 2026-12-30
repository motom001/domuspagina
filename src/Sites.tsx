/** The area "sites": the list in the middle, one site with versions, settings and log on the right. */
import { useCallback, useEffect, useState } from "react";
import {
  Button,
  ButtonRow,
  ColumnHead,
  EntryList,
  ListEntry,
  Notice,
  SectionTitle,
} from "@basis-app/ui";
import { PageHead, useWorkbench, type Texts } from "@basis-app/workbench";
import type { Found, SiteInfo } from "../shared/sites.ts";
import { send } from "./api.ts";

const CHANGED = "app:sites";
const changed = () => window.dispatchEvent(new Event(CHANGED));

function useSites() {
  const [state, setState] = useState<{
    sites: readonly SiteInfo[];
    waiting: readonly string[];
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    try {
      setState(await send("GET", "/api/sites"));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    void load();
    // A version may also come from the assistant or the inbox.
    const timer = setInterval(() => void load(), 10_000);
    window.addEventListener(CHANGED, load);
    return () => {
      clearInterval(timer);
      window.removeEventListener(CHANGED, load);
    };
  }, [load]);
  return { state, failed };
}

/** Runs a change and keeps what went wrong in words. */
function useChange(texts: Texts) {
  const { reloadCounts } = useWorkbench();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (change: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await change();
      await reloadCounts();
    } catch (e) {
      setError((e instanceof Error && e.message) || texts.t("sites.failed"));
    } finally {
      setBusy(false);
      changed();
    }
  };
  return { busy, error, run };
}

export function SiteList({
  texts,
  current,
  hrefOf,
}: {
  readonly texts: Texts;
  readonly current?: string;
  readonly hrefOf: (id: string) => string;
}) {
  const { t } = texts;
  const { state, failed } = useSites();
  const { busy, error, run } = useChange(texts);
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState<{ found: readonly Found[]; at: number } | null>(null);
  const check = async () => {
    setChecking(true);
    setChecked(null);
    await run(async () => {
      const { found } = await send<{ found: Found[] }>("POST", "/api/sites/_check");
      setChecked({ found, at: Date.now() });
    });
    setChecking(false);
  };
  return (
    <>
      <ColumnHead title={t("workbench.area.sites.name")} />
      <p className="app-actions">
        <label className="ba-button ba-button--create ba-button--small">
          {t(busy && !checking ? "sites.uploading" : "sites.upload")}
          <input
            className="app-file"
            type="file"
            accept=".zip"
            disabled={busy}
            onChange={(e) => {
              const [file] = e.target.files ?? [];
              e.target.value = "";
              if (file) void run(() => send("POST", "/api/sites", file));
            }}
          />
        </label>
        <Button small disabled={busy} onClick={() => void check()}>
          {t(checking ? "sites.checking" : "sites.check")}
        </Button>
      </p>
      <div role="status" className="app-found">
        {checked && <Checked {...checked} texts={texts} />}
      </div>
      {error && <Problem text={error} />}
      {failed && <Notice tone="bad">{t("sites.failed")}</Notice>}
      {!state && !failed && <p className="app-quiet">{t("sites.loading")}</p>}
      {state?.sites.length === 0 && <p className="app-quiet">{t("sites.empty")}</p>}
      {!!state?.sites.length && (
        <EntryList label={t("workbench.area.sites.name")}>
          {state.sites.map((site) => (
            <ListEntry
              key={site.id}
              title={site.name}
              sub={`${t(`sites.state.${site.state}`)} · ${t("sites.version")} ${site.current}`}
              current={site.id === current}
              href={hrefOf(site.id)}
            />
          ))}
        </EntryList>
      )}
      {!!state?.waiting.length && (
        <>
          <SectionTitle>{t("sites.waiting")}</SectionTitle>
          {state.waiting.map((name) => (
            <p key={name} className="app-line">
              <span>{name}</span>
              <Button
                small
                disabled={busy}
                onClick={() =>
                  void run(() => send("POST", `/api/sites/_inbox/${encodeURIComponent(name)}`))
                }
              >
                {t("sites.takeover")}
              </Button>
            </p>
          ))}
        </>
      )}
    </>
  );
}

/** What the look for new versions found, one line each. */
function Checked({
  found,
  at,
  texts: { t, language },
}: {
  readonly found: readonly Found[];
  readonly at: number;
  readonly texts: Texts;
}) {
  if (!found.length) {
    const time = new Intl.DateTimeFormat(language, { timeStyle: "short" }).format(at);
    return <Notice tone="info">{t("sites.check.nothing", { time })}</Notice>;
  }
  return found.map((f) => (
    <Notice
      key={f.file}
      tone={f.what === "published" ? "good" : f.what === "refused" ? "bad" : "info"}
    >
      {t(`sites.found.${f.what}`, { ...f })}
    </Notice>
  ));
}

function Problem({ text }: { readonly text: string }) {
  const [first, ...rest] = text.split("\n");
  return (
    <Notice tone="bad">
      {first}
      {rest.length > 0 && <pre className="app-log">{rest.join("\n")}</pre>}
    </Notice>
  );
}

export function SitePage({
  id,
  texts,
  narrow,
  go,
}: {
  readonly id?: string;
  readonly texts: Texts;
  readonly narrow: boolean;
  readonly go: (id: string | null) => void;
}) {
  const { t } = texts;
  const { state } = useSites();
  const { busy, error, run } = useChange(texts);
  const [sure, setSure] = useState(false);
  if (!id) return <p className="app-quiet">{t("sites.lead")}</p>;
  if (!state) return <p className="app-quiet">{t("sites.loading")}</p>;
  const site = state.sites.find((s) => s.id === id);
  if (!site) return <Notice tone="warn">{t("sites.gone")}</Notice>;
  const path = `/api/sites/${id}`;
  const time = new Intl.DateTimeFormat(texts.language, { dateStyle: "medium", timeStyle: "short" });
  return (
    <div className="app-form app-wide">
      <PageHead
        title={site.name}
        over={t("workbench.area.sites.name")}
        narrow={narrow}
        texts={texts}
      >
        {site.description}
      </PageHead>
      {error && <Problem text={error} />}
      <p>
        {t("sites.state")}: <b>{t(`sites.state.${site.state}`)}</b>
      </p>
      <ButtonRow>
        <a className="ba-button" href={`/s/${id}/`} target="_blank" rel="noopener">
          {t("sites.open")}
        </a>
        <Button disabled={busy} onClick={() => void run(() => send("POST", `${path}/restart`))}>
          {t("sites.restart")}
        </Button>
      </ButtonRow>
      {site.settings.length > 0 && (
        <Settings
          key={site.current}
          site={site}
          texts={texts}
          busy={busy}
          save={(values) => run(() => send("PUT", `${path}/settings`, values))}
        />
      )}
      <SectionTitle>{t("sites.versions")}</SectionTitle>
      <ul className="app-versions">
        {site.versions.map((v) => (
          <li key={v.number} className="app-line">
            <span>
              <b>
                {t("sites.version")} {v.number}
              </b>{" "}
              {v.note}
              <small>
                {time.format(v.at)}, {t(`sites.from.${v.from}`)}
              </small>
            </span>
            {v.number === site.current ? (
              <span className="app-quiet">{t("sites.version.current")}</span>
            ) : (
              <Button
                small
                disabled={busy}
                onClick={() =>
                  void run(() => send("POST", `${path}/version`, { number: v.number }))
                }
              >
                {t("sites.version.back")}
              </Button>
            )}
          </li>
        ))}
      </ul>
      <SiteLog path={path} texts={texts} mark={`${site.current}${site.state}`} />
      <ButtonRow>
        {sure ? (
          <>
            <Button
              kind="danger"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await send("DELETE", path);
                  go(null);
                })
              }
            >
              {t("sites.remove.sure")}
            </Button>
            <Button onClick={() => setSure(false)}>{t("sites.cancel")}</Button>
          </>
        ) : (
          <Button kind="danger" small onClick={() => setSure(true)}>
            {t("sites.remove")}
          </Button>
        )}
      </ButtonRow>
    </div>
  );
}

function Settings({
  site,
  texts: { t },
  busy,
  save,
}: {
  readonly site: SiteInfo;
  readonly texts: Texts;
  readonly busy: boolean;
  readonly save: (values: Record<string, string>) => Promise<void>;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  return (
    <form
      className="app-form"
      onSubmit={(e) => {
        e.preventDefault();
        void save(values).then(() => setValues({}));
      }}
    >
      <SectionTitle>{t("sites.settings")}</SectionTitle>
      {site.settings.map((s) => (
        <label key={s.key} className="app-field">
          <span>
            {s.name}
            {s.required && !s.set ? ` (${t("sites.settings.required")})` : ""}
          </span>
          <input
            type={s.secret ? "password" : "text"}
            autoComplete={s.secret ? "new-password" : "off"}
            placeholder={s.secret && s.set ? t("sites.settings.kept") : ""}
            value={values[s.key] ?? s.value}
            onChange={(e) => setValues({ ...values, [s.key]: e.target.value })}
          />
          {s.help && <small className="app-quiet">{s.help}</small>}
        </label>
      ))}
      <ButtonRow>
        <Button type="submit" disabled={busy || !Object.keys(values).length}>
          {t("sites.settings.save")}
        </Button>
      </ButtonRow>
    </form>
  );
}

function SiteLog({
  path,
  texts: { t },
  mark,
}: {
  readonly path: string;
  readonly texts: Texts;
  readonly mark: string;
}) {
  const [lines, setLines] = useState<readonly string[]>([]);
  useEffect(() => {
    send<{ lines: string[] }>("GET", `${path}/log`)
      .then((answer) => setLines(answer.lines))
      .catch(() => {});
  }, [path, mark]);
  return (
    <details>
      <summary>{t("sites.log")}</summary>
      <pre className="app-log">{lines.join("\n") || t("sites.log.empty")}</pre>
    </details>
  );
}
