/**
 * What the app writes into the log about sites. Every event has a name and its text in `shared/texts.ts`
 * (`log.<event>`), so the container log is English and the Workbench shows the entries in the person's language.
 */
import type { Log, Logger, LogEntry, LogFilter } from "@basis-app/workbench/server";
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
  logger[level](fill(TEXTS.en[`log.${event}`], values), { event, ...values });
}

/** For people: `12 KB`, `3 MB`. */
export const size = (bytes: number): string =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${Math.round(bytes / 1024 / 1024)} MB`;

const inGerman = (entry: LogEntry): LogEntry => {
  const texts: Readonly<Record<string, string>> = TEXTS.de;
  const text = texts[`log.${String(entry.details?.event)}`];
  return text ? { ...entry, text: fill(text, entry.details ?? {}) } : entry;
};

/** The same log with its entries in German; the search finds the German words too. */
export function germanLog(log: Log): Log {
  const entries = (filter: LogFilter = {}): LogEntry[] => {
    const found = log.entries(filter).map(inGerman);
    const search = filter.search?.trim().toLowerCase();
    if (!search) return found;
    // The log itself searches the English text and the details; the German text is searched here, in the newest entries.
    const { search: _, ...rest } = filter;
    const known = new Set(found.map((e) => e.nr));
    const more = log
      .entries({ ...rest, max: 2000 })
      .map(inGerman)
      .filter((e) => !known.has(e.nr) && e.text.toLowerCase().includes(search));
    return [...found, ...more].sort((a, b) => b.nr - a.nr).slice(0, filter.max ?? 500);
  };
  return Object.create(log, { entries: { value: entries } }) as Log;
}
