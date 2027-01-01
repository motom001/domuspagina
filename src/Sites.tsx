/** The area "sites": the list in the middle, one site with versions, settings and log on the right. */
import { Fragment, useCallback, useEffect, useId, useState, type ReactNode } from "react";
import {
  Button,
  ColumnHead,
  Disclosure,
  EntryList,
  Field,
  ListEntry,
  Notice,
  SWITCH_TEXTS_DE,
  SWITCH_TEXTS_EN,
  SaveBar,
  SectionTitle,
  Switch,
  Tag,
  ask,
  useDraft,
} from "@basis-app/ui";
import { PageHead, useWorkbench, type Texts } from "@basis-app/workbench";
import {
  EVERYONE,
  WAYS,
  homeAddress,
  siteAddress,
  type Publication,
  type Way,
} from "../shared/access.ts";
import {
  INBOX_MODES,
  KEEP,
  type Found,
  type InboxMode,
  type SiteInfo,
  type SitesAnswer,
  type Waiting,
} from "../shared/sites.ts";
import { askPublic } from "./Roles.tsx";
import { send } from "./api.ts";
import { saveBarTexts, useUnsaved } from "./unsaved.ts";

const CHANGED = "app:sites";
const changed = () => window.dispatchEvent(new Event(CHANGED));

function useSites() {
  const [state, setState] = useState<SitesAnswer | null>(null);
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

/** Runs a change and keeps what went wrong in words. Says whether it worked. */
function useChange(texts: Texts) {
  const { reloadCounts } = useWorkbench();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (change: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await change();
      await reloadCounts();
      return true;
    } catch (e) {
      setError((e instanceof Error && e.message) || texts.t("sites.failed"));
      return false;
    } finally {
      setBusy(false);
      changed();
    }
  };
  return { busy, error, run };
}

const putOnline = (file: string) => send("POST", `/api/sites/_inbox/${encodeURIComponent(file)}`);
/** The ZIP files that wait for one site. */
const waitingFor = (waiting: readonly Waiting[], id: string) =>
  waiting.filter((w) => w.kind === "zip" && w.site === id) as Extract<Waiting, { kind: "zip" }>[];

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
      <div className="app-buttons app-buttons--column">
        <label className="ba-button ba-button--create">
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
        <Button disabled={busy} onClick={() => void check()}>
          {t(checking ? "sites.checking" : "sites.check")}
        </Button>
      </div>
      <div className="app-found">
        {checked && <Checked {...checked} texts={texts} />}
        {error && <Problem text={error} />}
        {failed && <Notice tone="bad">{t("sites.failed")}</Notice>}
      </div>
      {!state && !failed && <p className="app-quiet">{t("sites.loading")}</p>}
      {state?.sites.length === 0 && !state.waiting.length && (
        <p className="app-quiet">{t("sites.empty")}</p>
      )}
      {!!state?.sites.length && (
        <EntryList label={t("workbench.area.sites.name")}>
          {state.sites.map((site) => (
            <ListEntry
              key={site.id}
              title={site.name}
              sub={[
                t(`sites.state.${site.state}`),
                `${t("sites.version")} ${site.current}`,
                publishedOn(site, state)
                  .map((way) => t(`way.${way}`))
                  .join(", ") || t("roles.matrix.unpublished"),
              ].join(" · ")}
              tag={
                <>
                  {waitingFor(state.waiting, site.id).length > 0 && (
                    <Tag tone="good" small>
                      {t("sites.new")}
                    </Tag>
                  )}
                  {site.access.external.on &&
                    site.access.external.public &&
                    site.state !== "offline" && (
                      <Tag tone="warn" small>
                        {t("rights.public")}
                      </Tag>
                    )}
                </>
              }
              current={site.id === current}
              href={hrefOf(site.id)}
            />
          ))}
        </EntryList>
      )}
      {!!state?.waiting.length && (
        <>
          <SectionTitle>{t("sites.waiting")}</SectionTitle>
          {state.waiting.map((w) => (
            <div key={w.file} className="app-wait">
              {w.kind === "zip" ? (
                <EntryList>
                  <ListEntry
                    title={w.name}
                    sub={w.file}
                    {...(state.sites.some((site) => site.id === w.site)
                      ? {}
                      : {
                          tag: (
                            <Tag tone="good" small>
                              {t("sites.new.site")}
                            </Tag>
                          ),
                          // A site that is online is marked in the list above.
                          current: w.site === current,
                        })}
                    href={hrefOf(w.site)}
                  />
                </EntryList>
              ) : (
                <span>{w.file}</span>
              )}
              <Button disabled={busy} onClick={() => void run(() => putOnline(w.file))}>
                {t(
                  w.kind === "zip" &&
                    !state.sites.some((site) => site.id === w.site && site.state === "offline")
                    ? "sites.publish"
                    : "sites.takeover",
                )}
              </Button>
            </div>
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

/** The ways a site is published on; without the port for the home network `internal` leads nowhere. */
const publishedOn = ({ access }: SiteInfo, { home }: SitesAnswer): readonly Way[] =>
  WAYS.filter((way) => access[way].on && (way === "external" || home));

/** Who may open the site on one way, in a few words. */
function whoMayOpen(at: Publication, { roles }: SitesAnswer, { t }: Texts): string {
  if (at.public) return t("sites.access.public");
  const names = at.roles.includes(EVERYONE)
    ? [t("roles.everyone")]
    : roles.filter((r) => at.roles.includes(r.id)).map((r) => r.name);
  return names.join(", ") || t("sites.access.nobody");
}

/** The two switches: where the site is published, with who may open it there and the address. */
function Published({
  site,
  state,
  texts,
  busy,
  set,
}: {
  readonly site: SiteInfo;
  readonly state: SitesAnswer;
  readonly texts: Texts;
  readonly busy: boolean;
  readonly set: (way: Way, on: boolean) => Promise<unknown>;
}) {
  const { t } = texts;
  const on = publishedOn(site, state);
  const address = (way: Way): string => {
    if (way === "internal")
      return state.home ? homeAddress(state.home, t("sites.home.host"), site.id) : "";
    const base = state.external ?? (state.here === "external" ? window.location.origin : null);
    return base ? `${base}/s/${site.id}/` : "";
  };
  return (
    <section className="app-form">
      <SectionTitle>{t("sites.published")}</SectionTitle>
      {on.length === 0 && <Notice tone="warn">{t("sites.published.nowhere")}</Notice>}
      {WAYS.map((way) => {
        const missing = way === "internal" && !state.home;
        return (
          <Switch
            key={way}
            label={t(`sites.published.${way}`)}
            checked={on.includes(way)}
            disabled={busy || missing}
            texts={texts.language.startsWith("de") ? SWITCH_TEXTS_DE : SWITCH_TEXTS_EN}
            hint={
              <>
                {t(missing ? "sites.published.internal.missing" : `sites.published.${way}.what`)}
                {on.includes(way) && (
                  <>
                    <br />
                    {t("sites.published.who", {
                      who: whoMayOpen(site.access[way], state, texts),
                    })}{" "}
                    <a href="/workbench/rights">{t("sites.access.change")}</a>
                    {address(way) && (
                      <>
                        <br />
                        {t("sites.published.address")} <code>{address(way)}</code>
                      </>
                    )}
                  </>
                )}
              </>
            }
            onChange={async (next) => {
              // The kept choice counts at once, so it is asked about here as under "rights".
              if (
                next &&
                way === "external" &&
                site.access.external.public &&
                !(await askPublic(texts, site.name))
              )
                return;
              await set(way, next);
            }}
          />
        );
      })}
    </section>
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
  if (!id) return <p className="app-quiet">{t("sites.lead")}</p>;
  if (!state) return <p className="app-quiet">{t("sites.loading")}</p>;
  const site = state.sites.find((s) => s.id === id);
  const waiting = waitingFor(state.waiting, id);
  const path = `/api/sites/${id}`;
  const time = new Intl.DateTimeFormat(texts.language, { dateStyle: "medium", timeStyle: "short" });
  const [first] = waiting;
  // Never online so far: all there is to do is to put it online.
  if (!site && first)
    return (
      <div className="app-form app-wide">
        <PageHead
          title={first.name}
          over={t("workbench.area.sites.name")}
          narrow={narrow}
          texts={texts}
        >
          {first.description}
        </PageHead>
        {error && <Problem text={error} />}
        <p>
          {t("sites.state")}: <b>{t("sites.state.waiting")}</b>
        </p>
        {waiting.map((w) => (
          <Fragment key={w.file}>
            <p>{t("sites.new.site.text", { file: w.file, time: time.format(w.at) })}</p>
            <div className="app-buttons">
              <Button
                kind="primary"
                disabled={busy}
                onClick={() => void run(() => putOnline(w.file))}
              >
                {t("sites.publish")}
              </Button>
            </div>
          </Fragment>
        ))}
        <p className="app-quiet">{t("sites.new.site.help")}</p>
      </div>
    );
  if (!site)
    return (
      <div className="app-form app-wide">
        {error && <Problem text={error} />}
        {busy ? (
          <p className="app-quiet">{t("sites.publishing")}</p>
        ) : (
          !error && <Notice tone="warn">{t("sites.gone")}</Notice>
        )}
      </div>
    );
  const files = site.state === "files";
  const offline = site.state === "offline";
  const ways = publishedOn(site, state);
  const way = ways.includes(state.here) ? state.here : ways[0];
  const open = way ? siteAddress(id, way, state) : null;
  const remove = async () => {
    const yes = await ask({
      title: t("sites.remove.ask", { name: site.name }),
      text: t("sites.remove.text"),
      yes: t("sites.remove"),
      danger: true,
    });
    if (yes && (await run(() => send("DELETE", path)))) go(null);
  };
  const setOffline = (value: boolean) =>
    void run(() => send("PUT", `${path}/offline`, { offline: value }));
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
      {offline && <Notice tone="info">{t("sites.offline.text")}</Notice>}
      {waiting.map((w) => (
        <div key={w.file} className="app-new">
          <span>
            <Tag tone="good">{t("sites.new")}</Tag>{" "}
            {t("sites.new.text", { file: w.file, time: time.format(w.at) })}
          </span>
          <Button
            {...(offline ? {} : { kind: "primary" })}
            disabled={busy}
            onClick={() => void run(() => putOnline(w.file))}
          >
            {/* For a site that is offline this only stores the version. */}
            {t(offline ? "sites.takeover" : "sites.publish")}
          </Button>
        </div>
      ))}
      <div className="app-buttons">
        {offline ? (
          <Button kind="primary" disabled={busy} onClick={() => setOffline(false)}>
            {t("sites.publish")}
          </Button>
        ) : (
          <>
            {open && (
              <a className="ba-button" href={open} target="_blank" rel="noopener">
                {t("sites.open")}
              </a>
            )}
            <Button
              disabled={busy || files}
              onClick={() => void run(() => send("POST", `${path}/restart`))}
            >
              {t("sites.restart")}
            </Button>
            <Button disabled={busy} onClick={() => setOffline(true)}>
              {t("sites.offline")}
            </Button>
          </>
        )}
        <Button kind="danger" disabled={busy} onClick={() => void remove()}>
          {t("sites.remove")}
        </Button>
      </div>
      <ul className="app-help">
        {offline ? (
          <li>
            <b>{t("sites.publish")}</b> {t("sites.actions.online")}
          </li>
        ) : (
          <>
            <li>
              <b>{t("sites.restart")}</b>{" "}
              {t(files ? "sites.actions.restart.files" : "sites.actions.restart")}
            </li>
            <li>
              <b>{t("sites.offline")}</b> {t("sites.actions.offline")}
            </li>
          </>
        )}
        <li>
          <b>{t("sites.remove")}</b> {t("sites.actions.remove")}
        </li>
      </ul>
      <Published
        site={site}
        state={state}
        texts={texts}
        busy={busy}
        set={(way, on) => run(() => send("PUT", `${path}/published`, { way, on }))}
      />
      <SectionTitle>{t("sites.inbox")}</SectionTitle>
      <Field label={t("sites.inbox.label")} hint={t("sites.inbox.help")}>
        <select
          disabled={busy}
          value={site.inbox ?? ""}
          onChange={(e) => {
            const mode = (e.target.value || null) as InboxMode | null;
            void run(() => send("PUT", `${path}/inbox`, { mode }));
          }}
        >
          <option value="">
            {t("sites.inbox.default", { mode: t(`sites.inbox.${state.inbox}`) })}
          </option>
          {INBOX_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {t(`sites.inbox.${mode}`)}
            </option>
          ))}
        </select>
      </Field>
      {site.settings.length > 0 && (
        <Settings
          site={site}
          texts={texts}
          busy={busy}
          save={(values) => run(() => send("PUT", `${path}/settings`, values))}
        />
      )}
      <Fold
        title={t("sites.versions")}
        hint={t("sites.versions.hint", { current: site.current, count: site.versions.length })}
      >
        <p className="app-quiet">{t("sites.versions.lead", { keep: KEEP, id })}</p>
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
      </Fold>
      <SiteLog path={path} texts={texts} mark={`${site.current}${site.state}`} />
    </div>
  );
}

/** A part of the page that opens and closes; closed at first. */
function Fold({
  title,
  hint,
  children,
}: {
  readonly title: string;
  readonly hint?: string;
  readonly children: ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <section>
      <Disclosure
        framed
        open={open}
        onToggle={() => setOpen(!open)}
        controls={open ? id : undefined}
        hint={hint}
      >
        {title}
      </Disclosure>
      {open && (
        <div id={id} className="ba-disclosure-body">
          {children}
        </div>
      )}
    </section>
  );
}

function Settings({
  site,
  texts,
  busy,
  save,
}: {
  readonly site: SiteInfo;
  readonly texts: Texts;
  readonly busy: boolean;
  readonly save: (values: Record<string, string>) => Promise<boolean>;
}) {
  const { t } = texts;
  /** Only what was typed; a new version may come meanwhile and must not take it away. */
  const [typed, setTyped] = useState<Record<string, string>>({});
  const saved = Object.fromEntries(site.settings.map((s) => [s.key, s.value]));
  const now = Object.fromEntries(site.settings.map((s) => [s.key, typed[s.key] ?? s.value]));
  const reset = () => setTyped({});
  const draft = useDraft(saved, now, { reset, texts: saveBarTexts(texts) });
  useUnsaved(draft.changed);
  return (
    <form
      className="app-form"
      onKeyDown={draft.onKeyDown}
      onSubmit={(e) => {
        e.preventDefault();
        const changes = Object.entries(now).filter(([key, value]) => value !== saved[key]);
        if (changes.length)
          void save(Object.fromEntries(changes)).then((worked) => worked && reset());
      }}
    >
      <SectionTitle>{t("sites.settings")}</SectionTitle>
      <p className="app-quiet">{t("sites.settings.lead")}</p>
      {site.settings.map((s) => (
        <Field
          key={s.key}
          label={`${s.name}${s.required && !s.set ? ` (${t("sites.settings.required")})` : ""}`}
          hint={s.help}
        >
          <input
            type={s.secret ? "password" : "text"}
            autoComplete={s.secret ? "new-password" : "off"}
            placeholder={s.secret && s.set ? t("sites.settings.kept") : ""}
            value={now[s.key] ?? ""}
            onChange={(e) => setTyped({ ...typed, [s.key]: e.target.value })}
          />
        </Field>
      ))}
      <SaveBar
        draft={draft}
        busy={busy}
        texts={saveBarTexts(texts)}
        mainLabel={t(
          site.state === "offline" ? "sites.settings.save.offline" : "sites.settings.save",
        )}
      />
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
    <Fold title={t("sites.log")}>
      <pre className="app-log">{lines.join("\n") || t("sites.log.empty")}</pre>
    </Fold>
  );
}
