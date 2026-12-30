/**
 * The area "backup": the page of basis-app, and before it what DomusPagina needs first, a mounted folder and the
 * emergency sheet with the key.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Notice } from "@basis-app/ui";
import {
  BackupPage,
  PageHead,
  backupApi,
  useBackup,
  type Router,
  type Texts,
} from "@basis-app/workbench";
import { manualPage, MANUAL_URL } from "../shared/manual.ts";
import { send } from "./api.ts";

const HERE = "/workbench/backup";
const WITH_SHEET = `${HERE}?sheet=1`;

const size = (bytes: number, language: string) =>
  `${(bytes / 1024 / 1024).toLocaleString(language, { maximumFractionDigits: 1 })} MB`;

/** What `GET /api/backup/place` answers. */
interface Place {
  readonly problem: "missing" | "not-writable" | null;
  readonly folder: string;
}
interface Props {
  readonly texts: Texts;
  readonly narrow: boolean;
  readonly router: Router;
  /** The query of the address: `?sheet=1` downloads the emergency sheet, also after the fresh sign-in. */
  readonly wanted: string;
}

export function BackupArea(props: Props) {
  const { texts, narrow } = props;
  const { t } = texts;
  const [place, setPlace] = useState<Place | "failed" | null>(null);
  useEffect(() => {
    send<Place>("GET", "/api/backup/place").then(setPlace, () => setPlace("failed"));
  }, []);
  if (place && place !== "failed" && !place.problem) return <Ready {...props} />;
  return (
    <div className="app-form app-wide">
      <Head texts={texts} narrow={narrow} />
      {place === "failed" && <Notice tone="bad">{t("sites.failed")}</Notice>}
      {place && place !== "failed" && place.problem && (
        <Notice tone="warn">
          {t(`backup.${place.problem}`, { folder: place.folder })}{" "}
          <a
            href={`${MANUAL_URL.replace("{lang}", texts.language.startsWith("de") ? "de" : "en")}${manualPage("backup")}`}
            target="_blank"
            rel="noopener"
          >
            {t("backup.place.help")}
          </a>
        </Notice>
      )}
    </div>
  );
}

const Head = ({ texts, narrow }: { readonly texts: Texts; readonly narrow: boolean }) => (
  <PageHead title={texts.t("workbench.area.backup.name")} narrow={narrow} texts={texts}>
    {texts.t("backup.lead")}
  </PageHead>
);

function Ready({ texts, narrow, router, wanted }: Props) {
  const { t } = texts;
  const routes = useMemo(
    () => backupApi("/api/backup", (input, init) => fetch(input, init), texts.language),
    [texts.language],
  );
  const state = useBackup(routes);
  const { reload } = state;
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<"done" | "failed" | null>(null);
  const asked = useRef(false);

  const download = useCallback(async () => {
    setBusy(true);
    setSaid(null);
    try {
      const answer = await fetch("/api/encryption/sheet", {
        headers: { "accept-language": texts.language },
      });
      if (answer.status === 403) {
        const { error } = (await answer.json()) as { error?: string };
        if (error !== "freshSignIn") throw new Error(error);
        window.location.assign(`/signin/fresh?next=${encodeURIComponent(WITH_SHEET)}`);
        return;
      }
      if (!answer.ok) throw new Error(String(answer.status));
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await answer.blob());
      link.download = texts.language.startsWith("de") ? "notfallblatt.pdf" : "emergency-sheet.pdf";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      setSaid("done");
      await reload();
    } catch {
      setSaid("failed");
    } finally {
      setBusy(false);
    }
  }, [reload, texts.language]);

  // Every sheet ends the code of the one before, so one address makes one sheet, also when React looks twice.
  const sheet = new URLSearchParams(wanted).get("sheet") === "1";
  useEffect(() => {
    if (!sheet) {
      asked.current = false;
      return;
    }
    if (asked.current) return;
    asked.current = true;
    router.go(HERE, true);
    void download();
  }, [download, router, sheet]);

  const have = state.answer?.status.emergencySheet;
  return (
    <BackupPage
      texts={texts}
      narrow={narrow}
      routes={routes}
      state={state}
      emergencySheetHref={WITH_SHEET}
      list={{
        content: ({ metadata }) => {
          const sites = metadata?.sources.find((s) => s.name === "sites")?.counts.sites;
          return sites === undefined ? "–" : t("backup.content", { sites });
        },
      }}
      storageFacts={[
        {
          label: t("backup.accounts"),
          value: size(state.answer?.storage.sources.database ?? 0, texts.language),
        },
        {
          label: t("workbench.area.sites.name"),
          value: size(state.answer?.storage.sources.sites ?? 0, texts.language),
        },
      ]}
      head={
        <>
          <Head texts={texts} narrow={narrow} />
          <p>{t("backup.key")}</p>
          {have === false && <Notice tone="warn">{t("backup.sheet.first")}</Notice>}
          {said && (
            <Notice tone={said === "done" ? "good" : "bad"}>{t(`backup.sheet.${said}`)}</Notice>
          )}
          <p>
            <Button
              kind={have === false ? "primary" : "secondary"}
              busy={busy}
              onClick={() => void download()}
            >
              {t("backup.sheet")}
            </Button>
          </p>
          {have && <p className="app-quiet">{t("backup.sheet.again")}</p>}
          <p className="app-quiet">{t("backup.restore.after")}</p>
        </>
      }
    />
  );
}
