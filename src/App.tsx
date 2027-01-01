/** The page: connection bar, app bar, and below them the work area or the Workbench. */
import { useEffect, useMemo, useState } from "react";
import {
  APP_BAR_TEXTS_DE,
  APP_BAR_TEXTS_EN,
  AppBar,
  CONNECTION_BAR_TEXTS_DE,
  CONNECTION_BAR_TEXTS_EN,
  ConnectionBar,
  MAINTENANCE_BAR_TEXTS_DE,
  MAINTENANCE_BAR_TEXTS_EN,
  MaintenanceBar,
  QUESTION_TEXTS_DE,
  QUESTION_TEXTS_EN,
  Questions,
  type Reachability,
} from "@basis-app/ui";
import {
  AboutDialog,
  BrandMark,
  CustomisePage,
  DesignEditor,
  DesignList,
  HealthPage,
  HiddenNote,
  LanguagesPage,
  LogDetail,
  LogList,
  LoggingPage,
  MaintenancePage,
  NewUser,
  Overview,
  PHONE_UP_TO,
  RegionPage,
  ReportDialog,
  SetUpNotice,
  UserDetail,
  UserList,
  UsersLead,
  VersionsPage,
  Workbench,
  brandTitle,
  createTexts,
  designsApi,
  errorsArea,
  fetchFrame,
  languageApi,
  languagesApi,
  lookApi,
  overviewApi,
  parseLocation,
  regionApi,
  useDesigns,
  useFrame,
  useLanguage,
  useLanguages,
  useLog,
  useLook,
  useNarrow,
  useOverview,
  usePageBelow,
  useRegion,
  useUsers,
  useView,
  useWorkbenchSearch,
  usersApi,
  viewApi,
  type AreaContent,
  type Router,
  type Texts,
  type Where,
} from "@basis-app/workbench";
import { isAccountPage } from "../shared/account.ts";
import { APP, STORAGE_PREFIX } from "../shared/app.ts";
import { areas } from "../shared/areas.ts";
import { TEXTS } from "../shared/texts.ts";
import { aboutApp, manualIn } from "./about.ts";
import { AccountWindow } from "./Account.tsx";
import { AssistantPage } from "./Assistant.tsx";
import { BackupArea } from "./Backup.tsx";
import { Home } from "./Home.tsx";
import { InboxPage } from "./Inbox.tsx";
import { PersonRoles, RightsPage, RoleList, RolePage } from "./Roles.tsx";
import { reportDetails, trail } from "./report.ts";
import { SiteList, SitePage } from "./Sites.tsx";
import { repository, version } from "./version.ts";

/** What `GET /api/account` says about the signed-in person. */
export interface Me {
  readonly account: { readonly id: string; readonly name: string; readonly email: string };
  /** Address of the profile picture; null shows the initials. */
  readonly picture?: string | null | undefined;
  readonly adminAreas: readonly string[] | null;
  /** Required by the sign-in protection and not set up yet. */
  readonly setUp?: "passkey" | "second-factor" | null;
}

interface AreaProps {
  readonly texts: Texts;
  readonly entry: string | undefined;
  readonly narrow: boolean;
  readonly router: Router;
  readonly me: Me;
}

// One client each for the whole page, so nothing is loaded twice.
const api = {
  look: lookApi(),
  language: languageApi(),
  overview: overviewApi(),
  view: viewApi(),
  designs: designsApi(),
  users: usersApi(),
};
const loadFrame = fetchFrame();
const href = (area: string, entry?: string) => areas.href(area, entry);
// A missing entry is left out instead of `undefined` (exactOptionalPropertyTypes).
const current = (entry: string | undefined) => (entry === undefined ? {} : { current: entry });
const idOf = (entry: string | undefined) => (entry === undefined ? {} : { id: entry });

export function App({
  router,
  reachability,
  me: start,
}: {
  readonly router: Router;
  readonly reachability: Reachability;
  readonly me: Me;
}) {
  // Name and picture may change in "My account".
  const [me, setMe] = useState(start);
  // "My account" is a window: the page below stays the one the person came from.
  const where = usePageBelow(router, isAccountPage, "/");
  const account = where.covered;
  const manages = me.adminAreas === null || me.adminAreas.length > 0;
  // Without the right to manage anything there are only the work area and My account.
  const atHome = where.pathname === "/" || !manages;
  const look = useLook(api.look);
  const own = useLanguage(api.language);
  const { look: chosen, texts: packs } = own;
  const language = chosen?.language ?? (navigator.language.startsWith("de") ? "de" : "en");
  const texts = useMemo(() => createTexts(language, { ...TEXTS, ...packs }), [language, packs]);
  const german = language.startsWith("de");
  const { area } = parseLocation(areas, where.pathname, where.search);

  const search = useWorkbenchSearch({ areas, texts, managed: me.adminAreas });
  const brand = look.look?.brand;
  // The two windows of the menu under the person's name.
  const [open, setOpen] = useState<"report" | "about" | null>(null);

  useEffect(() => trail.visit(where.pathname), [where.pathname]);
  useEffect(() => {
    if (!manages && !account) router.go("/", true);
  }, [account, manages, router]);
  useEffect(() => {
    document.documentElement.lang = language;
    const title = account
      ? "workbench.account.title"
      : atHome
        ? "home.name"
        : areas.get(area)
          ? `workbench.area.${area}.name`
          : "workbench.name";
    document.title = brandTitle(brand, APP.name, texts.t(title));
  }, [account, area, atHome, language, brand, texts]);

  return (
    <div className="app">
      <ConnectionBar
        reachability={reachability}
        appName={APP.name}
        texts={german ? CONNECTION_BAR_TEXTS_DE : CONNECTION_BAR_TEXTS_EN}
      />
      <MaintenanceBar
        admin={manages}
        {...(areas.mayOpen(me.adminAreas, "maintenance-mode")
          ? { href: href("maintenance-mode") }
          : {})}
        onSignedOut={() => window.location.assign("/signin")}
        reachability={reachability}
        texts={german ? MAINTENANCE_BAR_TEXTS_DE : MAINTENANCE_BAR_TEXTS_EN}
      />
      <AppBar
        brand={<BrandMark brand={brand} name={APP.name} />}
        home="/"
        appName={APP.name}
        areas={[
          { id: "home", label: texts.t("home.name"), href: "/" },
          ...(manages
            ? [{ id: "workbench", label: texts.t("workbench.name"), href: "/workbench" }]
            : []),
        ]}
        current={atHome ? "home" : "workbench"}
        {...(atHome ? {} : { search })}
        account={{
          name: me.account.name,
          detail: me.account.email,
          id: me.account.id,
          picture: me.picture ?? null,
          accountHref: "/account",
          items: [
            {
              id: "manual",
              icon: "book-open",
              label: texts.t("manual.name"),
              // A tab of its own, like the apps: nobody loses their place.
              onSelect: () => window.open(manualIn(language), "_blank", "noopener"),
            },
          ],
          report: { onSelect: () => setOpen("report") },
          about: { onSelect: () => setOpen("about") },
          signOut: () => void signOut(),
        }}
        texts={german ? APP_BAR_TEXTS_DE : APP_BAR_TEXTS_EN}
      />
      <SetUpNotice texts={texts} needs={me.setUp} />
      <main className="app-main">
        {atHome ? (
          <Home texts={texts} search={where.search} person={me.account.id} />
        ) : (
          <WorkbenchPage
            router={router}
            where={where}
            reachability={reachability}
            me={me}
            texts={texts}
            look={look}
          />
        )}
      </main>
      {account && (
        <AccountWindow
          texts={texts}
          router={router}
          below={where.path}
          onAccount={({ account: { id, name, email }, picture }) =>
            setMe((old) => ({ ...old, account: { id, name, email }, picture }))
          }
          person={me.account.id}
          look={look}
          language={own}
        />
      )}
      {open === "report" && (
        <ReportDialog texts={texts} details={reportDetails} onClose={() => setOpen(null)} />
      )}
      {open === "about" && (
        <AboutDialog
          texts={texts}
          app={aboutApp(texts)}
          logo={brand?.logo}
          onClose={() => setOpen(null)}
        />
      )}
      {/* `ask()` of @basis-app/ui shows its questions here. */}
      <Questions texts={german ? QUESTION_TEXTS_DE : QUESTION_TEXTS_EN} />
    </div>
  );
}

/** The Workbench with the app's own areas and the standard ones; it loads only what admins may see. */
function WorkbenchPage({
  router,
  where,
  reachability,
  me,
  texts,
  look,
}: {
  readonly router: Router;
  readonly where: Where;
  readonly reachability: Reachability;
  readonly me: Me;
  readonly texts: Texts;
  readonly look: ReturnType<typeof useLook>;
}) {
  const location = parseLocation(areas, where.pathname, where.search);
  const { area } = location;
  const frame = useFrame(loadFrame);
  const overview = useOverview(api.overview, true, { reachability });
  const view = useView(api.view, areas);
  const narrow = useNarrow(PHONE_UP_TO);
  const users = useUsers(api.users);
  const designs = useDesigns(api.designs);
  const log = useLog({ visible: area === "log" });

  useEffect(() => {
    if (location.redirect) router.go(location.redirect, true);
  }, [location.redirect, router]);

  const mayManage = (path: string) => frame.managed === null || !!frame.managed?.includes(path);
  // The log and the reports know accounts by their id.
  const nameOf = (id: string) => users.list?.find((u) => u.id === id)?.name ?? id;

  const content = (path: string, entry: string | undefined): AreaContent | null => {
    const props: AreaProps = { texts, entry, narrow, router, me };
    switch (path) {
      case "overview":
        return { list: <Overview state={overview} texts={texts} /> };
      case "customise":
        return {
          page: (
            <CustomisePage view={view} areas={areas} texts={texts} managed={frame.managed ?? []} />
          ),
        };
      case "sites":
        return {
          list: <SiteList texts={texts} {...current(entry)} hrefOf={(id) => href("sites", id)} />,
          page: (
            <SitePage
              key={entry ?? ""}
              texts={texts}
              {...idOf(entry)}
              narrow={narrow}
              go={(id) => router.go(href("sites", id ?? undefined))}
            />
          ),
        };
      case "inbox":
        return { page: <InboxPage texts={texts} narrow={narrow} /> };
      case "assistant":
        return { page: <AssistantPage texts={texts} narrow={narrow} /> };
      case "backup":
        return { page: <BackupArea {...props} wanted={where.search} /> };
      case "users":
        return {
          list: (
            <UserList
              texts={texts}
              users={users}
              {...current(entry)}
              me={me.account.id}
              hrefOf={(id) => href("users", id)}
            />
          ),
          page: <UsersPage {...props} users={users} />,
        };
      case "roles":
        return {
          list: <RoleList texts={texts} {...current(entry)} hrefOf={(id) => href("roles", id)} />,
          page: (
            <RolePage
              key={entry ?? ""}
              texts={texts}
              {...idOf(entry)}
              narrow={narrow}
              hrefOf={(id) => href("roles", id)}
              go={(id) => router.go(href("roles", id ?? undefined))}
            />
          ),
        };
      case "rights":
        return {
          page: <RightsPage texts={texts} narrow={narrow} hrefOf={(id) => href("roles", id)} />,
        };
      case "region":
        return { page: <RegionArea {...props} /> };
      case "languages":
        return { page: <LanguagesArea {...props} /> };
      case "designs":
        return {
          list: (
            <DesignList
              state={designs}
              texts={texts}
              open={entry}
              href={(id) => href("designs", id)}
            />
          ),
          page: entry ? (
            <DesignEditor
              state={designs}
              id={entry}
              texts={texts}
              appName={APP.name}
              restore={() => void look.reload()}
              go={(id) => router.go(href("designs", id ?? undefined))}
            />
          ) : undefined,
        };
      case "log":
        return {
          list: (
            <LogList
              log={log}
              texts={texts}
              {...current(entry)}
              hrefOf={(id) => href("log", id)}
              nameOf={nameOf}
            />
          ),
          page: (
            <LogDetail
              log={log}
              texts={texts}
              {...idOf(entry)}
              narrow={narrow}
              nameOf={nameOf}
              {...(mayManage("logging") ? { settingsHref: href("logging") } : {})}
            />
          ),
        };
      case "logging":
        return {
          page: (
            <LoggingPage
              texts={texts}
              narrow={narrow}
              {...(mayManage("log") ? { logHref: href("log") } : {})}
            />
          ),
        };
      case "errors":
        return errorsArea({
          texts,
          entry,
          narrow,
          app: { name: APP.name, version, repository },
          hrefOf: (id) => href("errors", id),
          onRemoved: () => router.go(href("errors")),
          nameOf,
        });
      case "health":
        return { page: <HealthPage texts={texts} narrow={narrow} /> };
      case "maintenance-mode":
        return { page: <MaintenancePage texts={texts} narrow={narrow} /> };
      case "versions":
        return { page: <VersionsPage texts={texts} narrow={narrow} /> };
      default:
        return null;
    }
  };

  return (
    <Workbench
      areas={areas}
      texts={texts}
      location={location}
      frame={frame}
      notices={overview.notices}
      shown={view.shown}
      navNote={<HiddenNote view={view} areas={areas} texts={texts} managed={frame.managed} />}
      content={content}
      person={me.account.id}
      storagePrefix={STORAGE_PREFIX}
    />
  );
}

async function signOut() {
  await fetch("/signout", { method: "POST" });
  window.location.assign("/signin");
}

function UsersPage({
  texts,
  entry,
  narrow,
  router,
  me,
  users,
}: AreaProps & { readonly users: ReturnType<typeof useUsers> }) {
  if (entry === "new")
    return (
      <NewUser
        texts={texts}
        users={users}
        narrow={narrow}
        hrefOf={(id) => href("users", id)}
        onClose={() => router.go(href("users"))}
      />
    );
  if (entry)
    return (
      <>
        <UserDetail
          texts={texts}
          users={users}
          id={entry}
          areas={areas}
          me={me.account.id}
          viewerManagesAll={me.adminAreas === null}
          narrow={narrow}
          onRemoved={() => router.go(href("users"))}
        />
        {(me.adminAreas === null || me.adminAreas.includes("roles")) && (
          <PersonRoles key={entry} texts={texts} person={entry} rightsHref={href("rights")} />
        )}
      </>
    );
  // Sign-in protection comes along with the users: the Workbench shows its page by itself.
  return <UsersLead texts={texts} narrow={narrow} />;
}

function RegionArea({ texts }: AreaProps) {
  const client = useMemo(() => regionApi("/api/workbench", texts.language), [texts.language]);
  return <RegionPage state={useRegion(client)} texts={texts} />;
}

function LanguagesArea({ texts }: AreaProps) {
  const client = useMemo(() => languagesApi("/api/workbench", texts.language), [texts.language]);
  return <LanguagesPage state={useLanguages(client)} texts={texts} />;
}
