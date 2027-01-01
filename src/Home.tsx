/**
 * The work area: on the left where an app is published, on the right every app this person may open as a tile. Each
 * opens in a tab of its own. On a phone the choice stands above the tiles, so that the apps are there at once.
 */
import { useEffect, useState } from "react";
import { ColumnHead, Count, EntryList, ListEntry, Notice, Tag } from "@basis-app/ui";
import { PHONE_UP_TO, SupportLink, WorkArea, useNarrow, type Texts } from "@basis-app/workbench";
import { APP, STORAGE_PREFIX } from "../shared/app.ts";
import { isOpen, type AppTile, type AppsAnswer } from "../shared/sites.ts";
import { send } from "./api.ts";

const VIEWS = ["all", "internal", "external", "both"] as const;
type View = (typeof VIEWS)[number];
const isIn = (view: View, { ways }: AppTile): boolean =>
  view === "all" || (view === "both" ? ways.length === 2 : ways.includes(view));
const hrefOf = (view: View) => (view === "all" ? "/" : `/?view=${view}`);
/** The view in the address; anything unknown shows all. */
const viewIn = (search: string): View => {
  const wanted = new URLSearchParams(search).get("view");
  return VIEWS.find((view) => view === wanted) ?? "all";
};

export function Home({
  texts,
  search = "",
  person,
}: {
  readonly texts: Texts;
  /** The query of the address; it holds the view. */
  readonly search?: string;
  readonly person: string;
}) {
  const { t } = texts;
  const narrow = useNarrow(PHONE_UP_TO);
  const [answer, setAnswer] = useState<AppsAnswer | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const load = () =>
      send<AppsAnswer>("GET", "/api/apps")
        .then((now) => {
          setAnswer(now);
          setFailed(false);
        })
        .catch(() => setFailed(true));
    void load();
    // A new app shows up without a reload; a page in the background asks nothing.
    const again = () => {
      if (!document.hidden) void load();
    };
    const timer = setInterval(again, 10_000);
    document.addEventListener("visibilitychange", again);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", again);
    };
  }, []);

  const apps = answer?.apps;
  // Without the port for the home network there is only one way, and nothing to tell apart.
  const views = answer?.home === false ? VIEWS.slice(0, 1) : VIEWS;
  const wanted = viewIn(search);
  const view = views.includes(wanted) ? wanted : "all";
  const shown = apps?.filter((app) => isIn(view, app));
  const entries = views.map((id) => ({
    id,
    label: t(`home.${id}`),
    href: hrefOf(id),
    ...(apps ? { count: apps.filter((app) => isIn(id, app)).length } : {}),
  }));
  const tiles = (
    <div className="app-home">
      {narrow ? <h1>{t("home.name")}</h1> : <h2>{t(`home.${view}`)}</h2>}
      {narrow && views.length > 1 && (
        <nav className="app-views" aria-label={t("home.views")}>
          {entries.map(({ id, label, href, count }) => (
            <a key={id} href={href} {...(id === view ? { "aria-current": "page" } : {})}>
              {label} {count !== undefined && <span>{count}</span>}
            </a>
          ))}
        </nav>
      )}
      {failed && <Notice tone="bad">{t("home.failed")}</Notice>}
      {!apps && !failed && <p className="app-quiet">{t("sites.loading")}</p>}
      {shown?.length === 0 && (
        <p className="app-quiet">{t(apps?.length ? "home.none" : "home.empty")}</p>
      )}
      {!!shown?.length && (
        <ul className="app-tiles">
          {shown.map((app) => (
            <li key={app.id}>
              <Tile app={app} texts={texts} marked={answer?.home === true} />
            </li>
          ))}
        </ul>
      )}
      {narrow && (
        <footer className="ba-wb-foot app-foot">
          <SupportLink href={APP.sponsor} texts={texts} />
        </footer>
      )}
    </div>
  );
  if (narrow) return tiles;
  return (
    <WorkArea
      name={t("home.name")}
      texts={texts}
      views={
        <nav className="app-places" aria-label={t("home.views")}>
          <ColumnHead title={t("home.name")} />
          <EntryList>
            {entries.map(({ id, label, href, count }) => (
              <ListEntry
                key={id}
                title={`${label} `}
                href={href}
                current={id === view}
                {...(count === undefined ? {} : { tag: <Count value={count} /> })}
              />
            ))}
          </EntryList>
        </nav>
      }
      page={tiles}
      home="/"
      place="apps"
      person={person}
      storagePrefix={STORAGE_PREFIX}
      support={APP.sponsor}
    />
  );
}

function Tile({
  app,
  texts: { t },
  marked,
}: {
  readonly app: AppTile;
  readonly texts: Texts;
  /** Say where it is published? */
  readonly marked: boolean;
}) {
  const marks = marked && (
    <span className="app-tile__ways">
      {app.ways.map((way) => (
        <Tag key={way} small tone={way === "internal" ? "good" : "info"}>
          {t(`way.${way}`)}
        </Tag>
      ))}
    </span>
  );
  if (!isOpen(app.state) || !app.href)
    return (
      <div className="app-tile app-tile--off">
        <b>{app.name}</b>
        <span>
          {isOpen(app.state) ? t(`home.only.${app.ways[0]}`) : t(`sites.state.${app.state}`)}
        </span>
        {marks}
      </div>
    );
  return (
    <a className="app-tile" href={app.href} target="_blank" rel="noopener">
      <b>{app.name}</b>
      {app.description && <span>{app.description}</span>}
      <span className="ba-sr">{t("home.newTab")}</span>
      {marks}
    </a>
  );
}
