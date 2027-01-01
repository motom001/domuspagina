/**
 * What the app writes into the log about sites. Every event has a name and its text in `shared/texts.ts`
 * (`log.<event>`), so the container log is English and the Workbench shows the entries in the person's language.
 */
import type { Logger } from "@basis-app/workbench/server";
import { TEXTS } from "../shared/texts.ts";

export type EventName = keyof typeof TEXTS.en extends infer K
  ? K extends `log.${infer Name}`
    ? Name
    : never
  : never;
type Values = Readonly<Record<string, unknown>>;

/** Puts the values into the text; a name that is missing stays as it is. */
const fill = (text: string, values: Values) =>
  text.replace(/\{(\w+)\}/gu, (all, name: string) =>
    values[name] === undefined ? all : String(values[name]),
  );

export function record(
  logger: Logger,
  level: "debug" | "info" | "warn" | "error",
  event: EventName,
  values: Values = {},
): void {
  logger[level](fill(TEXTS.en[`log.${event}`], values), { event, ...values }, `log.${event}`);
}

/** For people: `12 KB`, `3 MB`. */
export const size = (bytes: number): string =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${Math.round(bytes / 1024 / 1024)} MB`;
