/** For the tests: sets up a fresh app through its own route, as the assistant in the browser does. */
import type { createApp } from "./app.ts";

export async function firstAdmin(
  app: ReturnType<typeof createApp>,
  origin: string,
  password: string,
): Promise<void> {
  const answer = await app.handler(
    new Request(`${origin}/api/setup`, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ name: "Sam", email: "admin@example.org", password, locale: "en" }),
    }),
    { address: "127.0.0.1", origin, https: false },
  );
  if (answer?.status !== 201) throw new Error(`The setup answered ${answer?.status}`);
}
