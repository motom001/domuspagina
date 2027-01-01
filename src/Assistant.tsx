/**
 * The area "assistant" (AI assistants): the address and the one key with which an AI assistant reaches the tools,
 * usually through CustosHome. Built like the shared page of @basis-app/workbench, which is for assistants that sign
 * in with an account; here a key stands in for that.
 */
import { useEffect, useState } from "react";
import {
  Button,
  ButtonRow,
  Notice,
  SWITCH_TEXTS_DE,
  SWITCH_TEXTS_EN,
  SectionTitle,
  Switch,
  ask,
} from "@basis-app/ui";
import { PageHead, type Texts } from "@basis-app/workbench";
import { send } from "./api.ts";

interface State {
  readonly made: number | null;
  readonly asks?: boolean;
  readonly address?: string;
}

export function AssistantPage({
  texts,
  narrow,
}: {
  readonly texts: Texts;
  readonly narrow: boolean;
}) {
  const { t } = texts;
  const [state, setState] = useState<State | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [failed, setFailed] = useState<"failed" | "not-fresh" | null>(null);
  const run = async (method: string, body?: { asks: boolean }) => {
    setFailed(null);
    try {
      const answer = await send<State & { key?: string }>(method, "/api/assistant", body);
      setState((before) => ({ ...before, ...answer }));
      if (method === "POST" || method === "DELETE") setKey(answer.key ?? null);
    } catch (e) {
      setFailed(e instanceof Error && e.message === "not-fresh" ? "not-fresh" : "failed");
    }
  };
  useEffect(() => void run("GET"), []);
  /** Both end the key in use, and with it the access of whoever has it. */
  const end = async (what: "renew" | "remove", method: string) => {
    const yes = await ask({
      title: t(`assistant.${what}.ask`),
      text: t(`assistant.${what}.text`),
      yes: t(`assistant.${what}`),
      danger: true,
    });
    if (yes) await run(method);
  };
  const address = state?.address ? `${state.address}/mcp` : "";
  const block = JSON.stringify(
    {
      mcpServers: {
        domuspagina: {
          type: "http",
          url: address,
          headers: { Authorization: `Bearer ${key ?? ""}` },
        },
      },
    },
    null,
    2,
  );
  return (
    <div className="app-form app-wide">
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
      {address && (
        <section>
          <SectionTitle>{t("assistant.address")}</SectionTitle>
          <p>{t("assistant.address.lead")}</p>
          <div className="ba-ai__copy">
            <code>{address}</code>
            <Copy what={address} name={t("assistant.address")} texts={texts} />
          </div>
        </section>
      )}
      {state && (
        <section className="app-form">
          <SectionTitle>{t("assistant.key")}</SectionTitle>
          <p>
            {state.made
              ? `${t("assistant.made")} ${new Date(state.made).toLocaleDateString(texts.language)}.`
              : t("assistant.none")}
          </p>
          {key && (
            <>
              <Notice tone="warn">{t("assistant.once")}</Notice>
              <pre className="app-log">{block}</pre>
              <ButtonRow>
                <Copy what={block} name={t("assistant.key")} texts={texts} />
              </ButtonRow>
            </>
          )}
          <ButtonRow>
            {state.made ? (
              <>
                <Button onClick={() => void end("renew", "POST")}>{t("assistant.renew")}</Button>
                <Button kind="danger" onClick={() => void end("remove", "DELETE")}>
                  {t("assistant.remove")}
                </Button>
              </>
            ) : (
              <Button kind="create" onClick={() => void run("POST")}>
                {t("assistant.create")}
              </Button>
            )}
          </ButtonRow>
        </section>
      )}
      {state && (
        <section className="app-form">
          <SectionTitle>{t("assistant.changes")}</SectionTitle>
          <Switch
            label={t("assistant.asks")}
            hint={t("assistant.asks.help")}
            checked={state.asks === true}
            onChange={(asks) => run("PUT", { asks })}
            texts={texts.language.startsWith("de") ? SWITCH_TEXTS_DE : SWITCH_TEXTS_EN}
          />
        </section>
      )}
    </div>
  );
}

/** Copies a text and says so on the button. Without https the browser has no clipboard: then there is no button. */
function Copy({
  what,
  name,
  texts: { t },
}: {
  readonly what: string;
  /** What is copied, for screen readers. */
  readonly name: string;
  readonly texts: Texts;
}) {
  const [copied, setCopied] = useState("");
  if (!navigator.clipboard) return null;
  return (
    <Button
      aria-label={`${t("workbench.ai-assistants.copy")}: ${name}`}
      onClick={() =>
        void navigator.clipboard.writeText(what).then(
          () => setCopied(what),
          () => setCopied(""),
        )
      }
    >
      {t(copied === what ? "workbench.ai-assistants.copied" : "workbench.ai-assistants.copy")}
    </Button>
  );
}
