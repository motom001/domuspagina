/**
 * A store whose database file can be exchanged while the app runs, for a restore: every part of the app keeps the
 * same store, and after `reopen` its calls reach the new file.
 */
import type { Store } from "@basis-app/server";

export interface ReopenableStore {
  readonly store: Store;
  close(): Promise<void>;
  reopen(): void;
}

type Part = Record<PropertyKey, unknown>;

export function reopenable(open: () => Store): ReopenableStore {
  let current = open();
  const parts = new Map<PropertyKey, unknown>();
  /** Looks the part up again at every call; a method keeps its own `this`. */
  const live = (part: () => Part): Part =>
    new Proxy({} as Part, {
      get(_, name) {
        const value = part()[name];
        return typeof value === "function"
          ? (...args: unknown[]) => (part()[name] as (...a: unknown[]) => unknown)(...args)
          : value;
      },
      has: (_, name) => name in part(),
    });
  const whole = () => current as unknown as Part;
  const store = new Proxy({} as Part, {
    get(_, name) {
      const value = whole()[name];
      if (typeof value === "function" || typeof value !== "object" || value === null)
        return typeof value === "function"
          ? (...args: unknown[]) => (whole()[name] as (...a: unknown[]) => unknown)(...args)
          : value;
      if (!parts.has(name))
        parts.set(
          name,
          live(() => whole()[name] as Part),
        );
      return parts.get(name);
    },
    has: (_, name) => name in whole(),
  }) as unknown as Store;
  return {
    store,
    close: () => current.close(),
    reopen() {
      current = open();
    },
  };
}
