/**
 * The area "roles": the roles in the middle, one role with its users on the right. The area "rights": the matrix of
 * sites and roles over the whole width.
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";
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
import {
  EVERYONE,
  HOME,
  PUBLIC,
  ROLE_LIMITS,
  homeAddress,
  sameName,
  type Role,
  type RolesAnswer,
} from "../shared/access.ts";
import { send } from "./api.ts";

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

/** The area "rights": sites as rows, roles as columns. */
export function RightsPage({ texts, narrow, hrefOf }: Omit<PageProps, "go">) {
  const { t } = texts;
  const { state, error, busy, run } = useRoles(texts, "rights");
  const [asking, setAsking] = useState<{ site: string; column: string } | null>(null);
  if (!state) return <p className="app-quiet">{error ?? t("sites.loading")}</p>;
  const asked = state.sites.find((s) => s.id === asking?.site);
  const home = asking?.column === HOME;
  const sure = t(home ? "roles.home.sure" : "roles.public.sure");
  const set = (site: string, column: string, on: boolean) =>
    run(() => send("PUT", `/api/rights/${site}`, { column, on }));
  const count = (n: number) => t("roles.count", { count: n });
  const columns = [
    { id: EVERYONE, name: t("roles.everyone"), sub: count(state.people.length) },
    ...state.roles.map((r) => ({ id: r.id, name: r.name, sub: count(inRole(state, r).length) })),
    // Without the port for the home network the choice would do nothing.
    ...(state.home === null
      ? []
      : [{ id: HOME, name: t("rights.home"), sub: t("rights.home.sub") }]),
    { id: PUBLIC, name: t("rights.public"), sub: t("rights.public.sub") },
  ];
  return (
    <div className="app-form app-matrix-page">
      <PageHead title={t("workbench.area.rights.name")} narrow={narrow} texts={texts}>
        {t("roles.matrix.lead")}
      </PageHead>
      {error && <Notice tone="bad">{error}</Notice>}
      {asked && (
        <div className="app-sure" role="group" aria-label={sure}>
          <p>
            <b>{t(home ? "roles.home.ask" : "roles.public.ask", { name: asked.name })}</b>
          </p>
          {home && state.home ? (
            <ul>
              <li>{t("roles.home.who")}</li>
              <li>
                {t("roles.home.address")}{" "}
                <code>{homeAddress(state.home, t("sites.home.host"), asked.id)}</code>
              </li>
              <li>{t("roles.home.port", { port: String(state.home.port) })}</li>
            </ul>
          ) : (
            <ul>
              <li>{t("roles.public.who")}</li>
              <li>{t("roles.public.data")}</li>
              <li>{t("roles.public.code")}</li>
            </ul>
          )}
          <div className="app-buttons">
            <Button
              kind="danger"
              disabled={busy}
              onClick={() =>
                void set(asked.id, home ? HOME : PUBLIC, true).then(() => setAsking(null))
              }
            >
              {sure}
            </Button>
            <Button autoFocus onClick={() => setAsking(null)}>
              {t("sites.cancel")}
            </Button>
          </div>
        </div>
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
                    {c.id === PUBLIC || c.id === HOME ? (
                      c.name
                    ) : (
                      <a href={hrefOf(c.id)}>{c.name}</a>
                    )}
                    <small>{c.sub}</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {state.sites.map(({ id, name, access }) => {
                const everyone = access.roles.includes(EVERYONE);
                const nobody =
                  !access.public &&
                  !access.home &&
                  !everyone &&
                  !state.roles.some((r) => access.roles.includes(r.id));
                return (
                  <tr key={id}>
                    <th scope="row">
                      {name}
                      {nobody && (
                        <small className="app-matrix__nobody">{t("roles.matrix.nobody")}</small>
                      )}
                    </th>
                    {columns.map((c) => {
                      // A wider column already lets these people in; their own field stays kept.
                      const implied =
                        c.id !== PUBLIC &&
                        (access.public || (c.id !== EVERYONE && c.id !== HOME && everyone));
                      const open = c.id === PUBLIC || c.id === HOME;
                      const own =
                        c.id === PUBLIC
                          ? access.public
                          : c.id === HOME
                            ? access.home
                            : access.roles.includes(c.id);
                      const on = implied || own;
                      const look = implied ? "implied" : !on ? "off" : open ? "open" : "on";
                      return (
                        <td key={c.id}>
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={on}
                            aria-label={t("roles.matrix.field", { site: name, role: c.name })}
                            className={`app-mark app-mark--${look}`}
                            disabled={busy || implied}
                            {...(implied ? { title: t("roles.matrix.implied") } : {})}
                            onClick={() =>
                              open && !on
                                ? setAsking({ site: id, column: c.id })
                                : void set(id, c.id, !on)
                            }
                          >
                            {t(on ? "roles.matrix.yes" : "roles.matrix.no")}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** The name of a role with its button; a name that is taken is said before anything is sent. */
function NameForm({
  texts: { t },
  others,
  before = "",
  busy,
  action,
  save,
}: {
  readonly texts: Texts;
  readonly others: readonly Role[];
  readonly before?: string;
  readonly busy: boolean;
  readonly action: string;
  readonly save: (name: string) => void;
}) {
  const [name, setName] = useState(before);
  const taken = [t("roles.everyone"), ...others.map((r) => r.name)].some((n) => sameName(n, name));
  return (
    <form
      className="app-form"
      onSubmit={(e) => {
        e.preventDefault();
        save(name.trim());
      }}
    >
      <label className="app-field">
        <span>{t("roles.name")}</span>
        <input
          value={name}
          maxLength={ROLE_LIMITS.name}
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
        />
        <small className="app-quiet">{t("roles.name.help")}</small>
      </label>
      {taken && <Notice tone="warn">{t("roles.name.taken")}</Notice>}
      <ButtonRow>
        <Button
          type="submit"
          kind={before ? "secondary" : "primary"}
          disabled={busy || taken || !name.trim() || name.trim() === before}
        >
          {action}
        </Button>
      </ButtonRow>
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
        action={t("roles.create")}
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

function RoleDetail({ texts, narrow, go, state, error, busy, run, role }: Loaded & { role: Role }) {
  const { t } = texts;
  const [sure, setSure] = useState(false);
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
      <Ticks legend={t("roles.people")} busy={busy}>
        {state.people.map((p) => (
          <label key={p.id}>
            <input
              type="checkbox"
              checked={role.people.includes(p.id)}
              onChange={(e) => {
                const on = e.target.checked;
                void run(() => send("PUT", `${path}/people/${p.id}`, { on }));
              }}
            />
            <Person person={p} texts={texts} />
          </label>
        ))}
      </Ticks>
      <NameForm
        key={role.name}
        texts={texts}
        others={state.roles.filter((r) => r.id !== role.id)}
        before={role.name}
        busy={busy}
        action={t("roles.save")}
        save={(name) => void run(() => send("PUT", path, { name }))}
      />
      <div className="app-buttons">
        <Button kind="danger" disabled={busy || sure} onClick={() => setSure(true)}>
          {t("roles.remove")}
        </Button>
      </div>
      {sure && (
        <div className="app-sure" role="group" aria-label={t("roles.remove")}>
          <p>{t("roles.remove.ask", { name: role.name })}</p>
          <div className="app-buttons">
            <Button
              kind="danger"
              disabled={busy}
              onClick={() =>
                void run(() => send("DELETE", path)).then((worked) => worked && go(null))
              }
            >
              {t("roles.remove.sure")}
            </Button>
            <Button autoFocus onClick={() => setSure(false)}>
              {t("sites.cancel")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Ticks({
  legend,
  busy,
  children,
}: {
  readonly legend: string;
  readonly busy: boolean;
  readonly children: ReactNode;
}) {
  return (
    <fieldset className="app-choice" disabled={busy}>
      <legend>{legend}</legend>
      {children}
    </fieldset>
  );
}

/** The roles of one user, below their page in the area "users". */
export function PersonRoles({
  texts,
  person,
  rightsHref,
}: Pick<PageProps, "texts"> & { readonly person: string; readonly rightsHref: string }) {
  const { t } = texts;
  const { state, error, busy, run } = useRoles(texts);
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
        <Ticks legend={t("workbench.area.roles.name")} busy={busy}>
          {state.roles.map((role) => (
            <label key={role.id}>
              <input
                type="checkbox"
                checked={role.people.includes(person)}
                onChange={(e) => {
                  const on = e.target.checked;
                  void run(() => send("PUT", `/api/roles/${role.id}/people/${person}`, { on }));
                }}
              />
              <span>{role.name}</span>
            </label>
          ))}
        </Ticks>
      )}
    </section>
  );
}
