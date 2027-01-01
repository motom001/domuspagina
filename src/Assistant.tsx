/** The area "assistant": the one key with which CustosHome reaches the tools. */
import { useEffect, useState } from "react";
import { Button, ButtonRow, Notice, SWITCH_TEXTS_DE, SWITCH_TEXTS_EN, Switch } from "@basis-app/ui";
import { PageHead, type Texts } from "@basis-app/workbench";
import { send } from "./api.ts";

export function AssistantPage({
  texts,
  narrow,
}: {
  readonly texts: Texts;
  readonly narrow: boolean;
}) {
  const { t } = texts;
  const [state, setState] = useState<{
    made: number | null;
    asks?: boolean;
    address?: string;
  } | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [failed, setFailed] = useState<"failed" | "not-fresh" | null>(null);
  const run = async (method: string, body?: { asks: boolean }) => {
    setFailed(null);
    try {
      const answer = await send<{
        made: number | null;
        asks?: boolean;
        address?: string;
        key?: string;
      }>(method, "/api/assistant", body);
      setState((before) => ({ ...before, ...answer }));
      if (method === "POST" || method === "DELETE") setKey(answer.key ?? null);
    } catch (e) {
      setFailed(e instanceof Error && e.message === "not-fresh" ? "not-fresh" : "failed");
    }
  };
  useEffect(() => void run("GET"), []);
  const block = JSON.stringify(
    {
      mcpServers: {
        domuspagina: {
          type: "http",
          url: `${state?.address ?? ""}/mcp`,
          headers: { Authorization: `Bearer ${key ?? ""}` },
        },
      },
    },
    null,
    2,
  );
  return (
    <div className="app-form">
      <PageHead title={t("workbench.area.assistant.name")} narrow={narrow} texts={texts}>
        {t("assistant.lead")}
      </PageHead>
      {failed === "failed" && <Notice tone="bad">{t("sites.failed")}</Notice>}
      {failed === "not-fresh" && (
        <Notice tone="warn">
          {t("assistant.fresh")}{" "}
          <a href={`/signin/fresh?next=${encodeURIComponent("/workbench/assistant")}`}>
            {t("assistant.fresh.link")}
          </a>
        </Notice>
      )}
      {state && (
        <p>
          {state.made
            ? `${t("assistant.made")} ${new Date(state.made).toLocaleDateString(texts.language)}.`
            : t("assistant.none")}
        </p>
      )}
      {key && (
        <>
          <Notice tone="warn">{t("assistant.once")}</Notice>
          <pre className="app-log">{block}</pre>
        </>
      )}
      {state && (
        <Switch
          label={t("assistant.asks")}
          hint={t("assistant.asks.help")}
          checked={state.asks === true}
          onChange={(asks) => run("PUT", { asks })}
          texts={texts.language === "de" ? SWITCH_TEXTS_DE : SWITCH_TEXTS_EN}
        />
      )}
      <ButtonRow>
        <Button onClick={() => void run("POST")}>
          {t(state?.made ? "assistant.renew" : "assistant.create")}
        </Button>
        {state?.made && (
          <Button kind="danger" onClick={() => void run("DELETE")}>
            {t("assistant.remove")}
          </Button>
        )}
      </ButtonRow>
    </div>
  );
}
