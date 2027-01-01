/**
 * The area "roles": the roles in the middle, one role with its users on the right. The area "rights": the matrix of
 * sites with their two ways and roles over the whole width.
 */
import { Fragment, useCallback, useEffect, useState } from "react";
import {
  Checks,
  ColumnHead,
  EntryList,
  Field,
  Icon,
  ListEntry,
  MULTI_PICKER_TEXTS_DE,
  MULTI_PICKER_TEXTS_EN,
  Notice,
  SaveBar,
  SectionTitle,
  ask,
  useDraft,
  type SaveBarRemove,
} from "@basis-app/ui";
import { PageHead, useWorkbench, type Texts } from "@basis-app/workbench";
import {
  EVERYONE,
  PUBLIC,
  ROLE_LIMITS,
  WAYS,
  implied,
  own,
  sameName,
  type Role,
  type RolesAnswer,
  type Way,
} from "../shared/access.ts";
import { send } from "./api.ts";
import { saveBarTexts, useUnsaved } from "./unsaved.ts";

const NEW = "new";
const CHANGED = "app:roles";

function useRoles(texts: Texts, from: "roles" | "rights" = "roles") {
  const { reloadCounts } = useWorkbench();
  const [state, setState] = useState<RolesAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const failed = texts.t("sites.failed");
  const load = useCallback(async () => {
    try {
      setState(await send("GET", `/api/${from}`));
    } catch {
      setError(failed);
    }
  }, [failed, from]);
  useEffect(() => {
    void load();
    window.addEventListener(CHANGED, load);
    return () => window.removeEventListener(CHANGED, load);
  }, [load]);
  /** Runs a change, then every part of the page reads what holds now. Says whether it worked. */
  const run = async (change: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await change();
      await reloadCounts();
      return true;
    } catch (e) {
      setError((e instanceof Error && e.message) || failed);
      return false;
    } finally {
      await load();
      setBusy(false);
      window.dispatchEvent(new Event(CHANGED));
    }
  };
  return { state, error, busy, run };
}

interface PageProps {
  readonly texts: Texts;
  readonly narrow: boolean;
  readonly hrefOf: (id: string) => string;
  readonly go: (id: string | null) => void;
}

export function RoleList({
  texts,
  current,
  hrefOf,
}: Pick<PageProps, "texts" | "hrefOf"> & { readonly current?: string }) {
  const { t } = texts;
  const { state, error } = useRoles(texts);
  const count = (n: number) => t("roles.count", { count: n });
  const entry = (id: string, title: string, sub: string) => (
    <ListEntry key={id} title={title} sub={sub} current={current === id} href={hrefOf(id)} />
  );
  return (
    <>
      <ColumnHead title={t("workbench.area.roles.name")} />
      <div className="app-buttons app-buttons--column">
        <a className="ba-button ba-button--create" href={hrefOf(NEW)}>
          {t("roles.new")}
        </a>
      </div>
      {error && <Notice tone="bad">{error}</Notice>}
      {!state && !error && <p className="app-quiet">{t("sites.loading")}</p>}
      {state && (
        <EntryList label={t("workbench.area.roles.name")}>
          {entry(EVERYONE, t("roles.everyone"), count(state.people.length))}
          {state.roles.map((role) => entry(role.id, role.name, count(inRole(state, role).length)))}
        </EntryList>
      )}
    </>
  );
}

/** An account that was deleted may still be named in a role. */
const inRole = (state: RolesAnswer, role: Role) =>
  state.people.filter((p) => role.people.includes(p.id));

export function RolePage({ id, ...props }: PageProps & { readonly id?: string }) {
  const { t } = props.texts;
  const roles = useRoles(props.texts);
  const { state, error } = roles;
  if (!state) return <p className="app-quiet">{error ?? t("sites.loading")}</p>;
  const page = { ...props, ...roles, state };
  if (id === undefined)
    return (
      <PageHead title={t("workbench.area.roles.name")} narrow={props.narrow} texts={props.texts}>
        {t("roles.lead")}
      </PageHead>
    );
  if (id === NEW) return <NewRole {...page} />;
  if (id === EVERYONE) return <Everyone {...page} />;
  const role = state.roles.find((r) => r.id === id);
  return role ? (
    <RoleDetail {...page} role={role} />
  ) : (
    <Notice tone="warn">{t("roles.gone")}</Notice>
  );
}

type Loaded = PageProps &
  Omit<ReturnType<typeof useRoles>, "state"> & { readonly state: RolesAnswer };

/** Before a site opens to everybody from outside: what that means. True when the person agrees. */
export const askPublic = ({ t }: Texts, name: string): Promise<boolean> =>
  ask({
    title: t("roles.public.ask", { name }),
    text: (
      <ul>
        <li>{t("roles.public.who")}</li>
        <li>{t("roles.public.data")}</li>
        <li>{t("roles.public.code")}</li>
      </ul>
    ),
    yes: t("roles.public.sure"),
    danger: true,
  });

type Row = RolesAnswer["sites"][number];
/** What stands in the field of a site: a tick for every way, the letter of the only one, or a dash. */
const LOOKS = ["both", "internal", "external", "no"] as const;
type Look = (typeof LOOKS)[number];
const LETTER = {
  both: "roles.matrix.both",
  internal: "roles.matrix.internal",
  external: "roles.matrix.external",
  no: "roles.matrix.no",
} as const;

/** The area "rights": sites as rows, each with its two ways below it, roles as columns. */
export function RightsPage({ texts, narrow, hrefOf }: Omit<PageProps, "go">) {
  const { t } = texts;
  const { state, error, busy, run } = useRoles(texts, "rights");
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  if (!state) return <p className="app-quiet">{error ?? t("sites.loading")}</p>;
  // Without the port for the home network there is one way, so nothing to fold.
  const usable: readonly Way[] = state.home ? WAYS : ["external"];
  const fold = (id: string) => {
    const next = new Set(open);
    if (!next.delete(id)) next.add(id);
    setOpen(next);
  };
  const set = async (site: Row, column: string, ways: readonly Way[], on: boolean) => {
    // At home it is a small step; from outside strangers get in.
    if (
      column === PUBLIC &&
      on &&
      ways.includes("external") &&
      !(await askPublic(texts, site.name))
    )
      return;
    await run(() => send("PUT", `/api/rights/${site.id}`, { column, ways, on }));
  };
  const count = (n: number) => t("roles.count", { count: n });
  const columns = [
    { id: EVERYONE, name: t("roles.everyone"), sub: count(state.people.length) },
    ...state.roles.map((r) => ({ id: r.id, name: r.name, sub: count(inRole(state, r).length) })),
    { id: PUBLIC, name: t("rights.public"), sub: t("rights.public.sub") },
  ];
  const sign = (look: Look) =>
    look === "both" ? "✓" : look === "no" ? "–" : t(`way.${look}.letter`);

  /** One field: for a site with all ways it is published on, or for a single way. */
  const field = (site: Row, column: (typeof columns)[number], way?: Way) => {
    const published = (way ? [way] : usable).filter((w) => site.access[w].on);
    const allows = (w: Way) => implied(site.access[w], column.id) || own(site.access[w], column.id);
    const allowed = published.filter(allows);
    // What a wider column allows already has no switch of its own here.
    const free = published.filter((w) => !implied(site.access[w], column.id));
    const on = published.length > 0 && allowed.length === published.length;
    const single = way ?? (usable.length === 1 ? usable[0] : undefined);
    const look: Look = single
      ? allows(single)
        ? "both"
        : "no"
      : allowed.length === usable.length
        ? "both"
        : (allowed[0] ?? "no");
    const title = !published.length
      ? t(way ? "roles.matrix.off.help" : "roles.matrix.unpublished")
      : !free.length
        ? t("roles.matrix.implied")
        : single
          ? t(look === "both" ? "roles.matrix.yes" : "roles.matrix.no")
          : t(LETTER[look]);
    // Open to strangers stands out.
    const strangers = column.id === PUBLIC && allowed.includes("external");
    return (
      <td key={column.id}>
        <button
          type="button"
          role="checkbox"
          aria-checked={on ? true : allowed.length ? "mixed" : false}
          aria-label={t("roles.matrix.field", {
            site: way ? `${site.name}, ${t(`way.${way}`)}` : site.name,
            role: column.name,
          })}
          title={title}
          className={[
            "app-mark",
            `app-mark--${look === "both" ? "on" : look === "no" ? "off" : "part"}`,
            strangers && "app-mark--open",
            published.length > 0 && !free.length && "app-mark--implied",
          ]
            .filter(Boolean)
            .join(" ")}
          disabled={busy || !free.length}
          onClick={() =>
            void set(site, column.id, free, !free.every((w) => own(site.access[w], column.id)))
          }
        >
          {sign(look)}
        </button>
      </td>
    );
  };

  return (
    <div className="app-form app-matrix-page">
      <PageHead title={t("workbench.area.rights.name")} narrow={narrow} texts={texts}>
        {t("roles.matrix.lead")}
      </PageHead>
      {error && <Notice tone="bad">{error}</Notice>}
      {state.home && state.sites.length > 0 && (
        <ul className="app-legend">
          {LOOKS.map((look) => (
            <li key={look}>
              <span
                aria-hidden="true"
                className={`app-mark app-mark--${look === "both" ? "on" : look === "no" ? "off" : "part"}`}
              >
                {sign(look)}
              </span>{" "}
              {t(LETTER[look])}
            </li>
          ))}
        </ul>
      )}
      {state.sites.length === 0 ? (
        <p className="app-quiet">{t("roles.matrix.none")}</p>
      ) : (
        <div
          className="app-matrix"
          role="region"
          aria-label={t("workbench.area.rights.name")}
          tabIndex={0}
        >
          <table>
            <thead>
              <tr>
                <th scope="col">{t("roles.matrix.site")}</th>
                {columns.map((c) => (
                  <th key={c.id} scope="col">
                    {c.id === PUBLIC ? c.name : <a href={hrefOf(c.id)}>{c.name}</a>}
                    <small>{c.sub}</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {state.sites.map((site) => {
                const published = usable.filter((way) => site.access[way].on);
                const nobody = !published.some(
                  (way) =>
                    site.access[way].public ||
                    [EVERYONE, ...state.roles.map((r) => r.id)].some((id) =>
                      site.access[way].roles.includes(id),
                    ),
                );
                const name = (
                  <>
                    <span className="app-matrix__kind">{t("roles.matrix.row")}</span> {site.name}
                    {nobody && (
                      <small className="app-matrix__nobody">
                        {t(published.length ? "roles.matrix.nobody" : "roles.matrix.unpublished")}
                      </small>
                    )}
                  </>
                );
                const unfolded = usable.length > 1 && open.has(site.id);
                return (
                  <Fragment key={site.id}>
                    <tr className="app-matrix__site">
                      <th scope="row">
                        {usable.length > 1 ? (
                          <button
                            type="button"
                            className="app-matrix__fold"
                            aria-expanded={unfolded}
                            onClick={() => fold(site.id)}
                          >
                            <span>{name}</span>
                          </button>
                        ) : (
                          name
                        )}
                      </th>
                      {columns.map((c) => field(site, c))}
                    </tr>
                    {unfolded &&
                      WAYS.map((way) => (
                        <tr
                          key={way}
                          className={site.access[way].on ? undefined : "app-matrix__closed"}
                        >
                          <th scope="row" className="app-matrix__way">
                            <span className="app-matrix__kind">{t("roles.matrix.way")}</span>{" "}
                            {t(`way.${way}`)}
                            {!site.access[way].on && <small>{t("roles.matrix.off")}</small>}
                          </th>
                          {columns.map((c) => field(site, c, way))}
                        </tr>
                      ))}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** The name of a role with the save bar; a name that is taken is said before anything is sent. */
function NameForm({
  texts,
  others,
  before = "",
  busy,
  save,
  close,
  remove,
}: {
  readonly texts: Texts;
  readonly others: readonly Role[];
  /** The name so far; without it the role is a new one. */
  readonly before?: string;
  readonly busy: boolean;
  readonly save: (name: string) => void;
  /** Leaves a new role without creating it. */
  readonly close?: () => void;
  readonly remove?: SaveBarRemove;
}) {
  const { t } = texts;
  const [name, setName] = useState(before);
  const taken = [t("roles.everyone"), ...others.map((r) => r.name)].some((n) => sameName(n, name));
  const isNew = !before;
  const draft = useDraft(before, name, {
    isNew,
    reset: () => setName(before),
    ...(close ? { close } : {}),
    texts: saveBarTexts(texts),
  });
  useUnsaved(draft.changed);
  return (
    <form
      className="app-form"
      onKeyDown={draft.onKeyDown}
      onSubmit={(e) => {
        e.preventDefault();
        if (!taken && name.trim()) save(name.trim());
      }}
    >
      <Field
        label={t("roles.name")}
        hint={t("roles.name.help")}
        error={taken ? t("roles.name.taken") : undefined}
      >
        <input
          value={name}
          maxLength={ROLE_LIMITS.name}
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <SaveBar
        draft={draft}
        item={t("roles.item")}
        busy={busy}
        invalid={taken || !name.trim()}
        texts={saveBarTexts(texts)}
        {...(remove ? { remove } : {})}
      />
    </form>
  );
}

function NewRole({ texts, narrow, go, state, error, busy, run }: Loaded) {
  const { t } = texts;
  return (
    <div className="app-form app-wide">
      <PageHead title={t("roles.create")} narrow={narrow} texts={texts}>
        {t("roles.lead")}
      </PageHead>
      {error && <Notice tone="bad">{error}</Notice>}
      <NameForm
        texts={texts}
        others={state.roles}
        busy={busy}
        close={() => go(null)}
        save={(name) =>
          void run(async () => go((await send<Role>("POST", "/api/roles", { name })).id))
        }
      />
    </div>
  );
}

function Everyone({ texts, narrow, state }: Loaded) {
  const { t } = texts;
  return (
    <div className="app-form app-wide">
      <PageHead
        title={t("roles.everyone")}
        over={t("workbench.area.roles.name")}
        narrow={narrow}
        texts={texts}
      >
        {t("roles.everyone.lead")}
      </PageHead>
      <SectionTitle>{t("roles.people")}</SectionTitle>
      <ul className="app-versions">
        {state.people.map((p) => (
          <li key={p.id} className="app-line">
            <Person person={p} texts={texts} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function Person({
  person,
  texts: { t },
}: {
  readonly person: RolesAnswer["people"][number];
  readonly texts: Texts;
}) {
  return (
    <span>
      <b>{person.name}</b>
      {person.locked && ` (${t("roles.people.locked")})`}
      <small>{person.email}</small>
    </span>
  );
}

/** Check marks that hold at once; `set` gets the one that changed. */
function Members({
  label,
  items,
  value,
  texts,
  set,
}: {
  readonly label: string;
  readonly items: readonly { readonly id: string; readonly label: string }[];
  readonly value: readonly string[];
  readonly texts: Texts;
  readonly set: (id: string, on: boolean) => void;
}) {
  return (
    <Checks
      label={label}
      items={items}
      value={value.filter((id) => items.some((item) => item.id === id))}
      onChange={(next) => {
        for (const { id } of items)
          if (next.includes(id) !== value.includes(id)) set(id, next.includes(id));
      }}
      texts={texts.language.startsWith("de") ? MULTI_PICKER_TEXTS_DE : MULTI_PICKER_TEXTS_EN}
    />
  );
}

function RoleDetail({ texts, narrow, go, state, error, busy, run, role }: Loaded & { role: Role }) {
  const { t } = texts;
  const path = `/api/roles/${role.id}`;
  return (
    <div className="app-form app-wide">
      <PageHead
        title={role.name}
        over={t("workbench.area.roles.name")}
        narrow={narrow}
        texts={texts}
      >
        {t("roles.lead")}
      </PageHead>
      {error && <Notice tone="bad">{error}</Notice>}
      <Members
        label={t("roles.people")}
        items={state.people.map((p) => ({
          id: p.id,
          label: `${p.name} (${p.email}${p.locked ? `, ${t("roles.people.locked")}` : ""})`,
        }))}
        value={role.people}
        texts={texts}
        set={(id, on) => void run(() => send("PUT", `${path}/people/${id}`, { on }))}
      />
      <NameForm
        key={role.name}
        texts={texts}
        others={state.roles.filter((r) => r.id !== role.id)}
        before={role.name}
        busy={busy}
        save={(name) => void run(() => send("PUT", path, { name }))}
        remove={{
          label: t("roles.remove"),
          icon: <Icon name="trash-2" />,
          confirm: () =>
            ask({
              title: t("roles.remove.ask", { name: role.name }),
              text: t("roles.remove.text"),
              yes: t("roles.remove"),
              danger: true,
            }),
          onClick: async () => {
            if (await run(() => send("DELETE", path))) go(null);
          },
        }}
      />
    </div>
  );
}

/** The roles of one user, below their page in the area "users". */
export function PersonRoles({
  texts,
  person,
  rightsHref,
}: Pick<PageProps, "texts"> & { readonly person: string; readonly rightsHref: string }) {
  const { t } = texts;
  const { state, error, run } = useRoles(texts);
  if (!state?.people.some((p) => p.id === person)) return null;
  return (
    <section className="app-form app-person-roles">
      <SectionTitle>{t("roles.person")}</SectionTitle>
      <p className="app-quiet">
        {t("roles.person.lead")} <a href={rightsHref}>{t("roles.person.manage")}</a>
      </p>
      {error && <Notice tone="bad">{error}</Notice>}
      {state.roles.length === 0 && <p>{t("roles.person.none")}</p>}
      {state.roles.length > 0 && (
        <Members
          label={t("workbench.area.roles.name")}
          items={state.roles.map(({ id, name }) => ({ id, label: name }))}
          value={state.roles.filter((r) => r.people.includes(person)).map((r) => r.id)}
          texts={texts}
          set={(id, on) => void run(() => send("PUT", `/api/roles/${id}/people/${person}`, { on }))}
        />
      )}
    </section>
  );
}
