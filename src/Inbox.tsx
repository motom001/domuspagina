/** The area "inbox": do new ZIP files go online at once, or are they shown first? One choice for all sites. */
import { useEffect, useState } from "react";
import { Facts, Field, Notice, SectionTitle, Segments } from "@basis-app/ui";
import { PageHead, type Texts } from "@basis-app/workbench";
import { INBOX_MODES, KEEP, type InboxMode } from "../shared/sites.ts";
import { send } from "./api.ts";

export function InboxPage({ texts, narrow }: { readonly texts: Texts; readonly narrow: boolean }) {
  const { t } = texts;
  const [mode, setMode] = useState<InboxMode | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<"saved" | "failed" | null>(null);
  useEffect(() => {
    send<{ mode: InboxMode }>("GET", "/api/inbox").then(
      (answer) => setMode(answer.mode),
      () => setSaid("failed"),
    );
  }, []);
  const choose = async (next: InboxMode) => {
    setBusy(true);
    setSaid(null);
    try {
      setMode((await send<{ mode: InboxMode }>("PUT", "/api/inbox", { mode: next })).mode);
      setSaid("saved");
    } catch {
      setSaid("failed");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="app-form app-wide">
      <PageHead title={t("workbench.area.inbox.name")} narrow={narrow} texts={texts}>
        {t("inbox.lead")}
      </PageHead>
      {mode && (
        <Field label={t("inbox.legend")} hint={t(`inbox.${mode}.hint`)}>
          {(link) => (
            <Segments
              {...link}
              large
              stack
              value={mode}
              onChange={(next) => void choose(next)}
              choices={INBOX_MODES.map((m) => ({
                value: m,
                label: t(`inbox.${m}`),
                disabled: busy,
              }))}
            />
          )}
        </Field>
      )}
      {said && (
        <Notice tone={said === "saved" ? "good" : "bad"}>
          {t(said === "saved" ? "inbox.saved" : "sites.failed")}
        </Notice>
      )}
      <p className="app-quiet">{t("inbox.each")}</p>
      <SectionTitle>{t("inbox.after")}</SectionTitle>
      <Facts
        rows={[
          { label: "inbox/done", value: t("inbox.after.done") },
          { label: "inbox/failed", value: t("inbox.after.failed") },
          { label: "sites/…/versions", value: t("inbox.after.versions", { keep: KEEP }) },
        ]}
      />
    </div>
  );
}
