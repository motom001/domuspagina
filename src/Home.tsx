/** The work area: every published app as a tile, open to everyone who is signed in. Each opens in a tab of its own. */
import { useEffect, useState } from "react";
import { Notice } from "@basis-app/ui";
import type { Texts } from "@basis-app/workbench";
import { isOpen, type AppTile } from "../shared/sites.ts";
import { send } from "./api.ts";

export function Home({ texts: { t } }: { readonly texts: Texts }) {
  const [apps, setApps] = useState<readonly AppTile[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const load = () =>
      send<{ apps: AppTile[] }>("GET", "/api/apps")
        .then((answer) => {
          setApps(answer.apps);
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

  return (
    <div className="app-home">
      <h1>{t("home.name")}</h1>
      {failed && <Notice tone="bad">{t("home.failed")}</Notice>}
      {!apps && !failed && <p className="app-quiet">{t("sites.loading")}</p>}
      {apps?.length === 0 && <p className="app-quiet">{t("home.empty")}</p>}
      {!!apps?.length && (
        <ul className="app-tiles">
          {apps.map((app) => (
            <li key={app.id}>
              {isOpen(app.state) ? (
                <a className="app-tile" href={`/s/${app.id}/`} target="_blank" rel="noopener">
                  <b>{app.name}</b>
                  {app.description && <span>{app.description}</span>}
                  <span className="ba-sr">{t("home.newTab")}</span>
                </a>
              ) : (
                <div className="app-tile app-tile--off">
                  <b>{app.name}</b>
                  <span>{t(`sites.state.${app.state}`)}</span>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
