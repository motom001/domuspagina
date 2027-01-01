// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Questions } from "@basis-app/ui";
import { createTexts } from "@basis-app/workbench";
import { TEXTS } from "../shared/texts.ts";
import { AssistantPage } from "./Assistant.tsx";

describe("the area AI assistants", () => {
  const sent: string[] = [];
  let made: number | null = 0;
  beforeEach(() => {
    sent.length = 0;
    vi.stubGlobal("fetch", async (_path: string, init?: RequestInit) => {
      if (init?.method !== "GET") sent.push(init?.method ?? "");
      if (init?.method === "POST") made = 1;
      return Response.json({ made, asks: false, address: "https://pages.example.org" });
    });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  const show = () =>
    render(
      <>
        <AssistantPage texts={createTexts("en", TEXTS)} narrow={false} />
        <Questions />
      </>,
    );

  it("makes the first key at once", async () => {
    made = null;
    show();
    expect(await screen.findByText("https://pages.example.org/mcp")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "+ Key" }));
    await vi.waitFor(() => expect(sent).toEqual(["POST"]));
  });

  it("asks before the key in use ends", async () => {
    made = 1;
    show();
    for (const [name, method] of [
      ["Renew key", "POST"],
      ["Remove key", "DELETE"],
    ] as const) {
      const before = [...sent];
      fireEvent.click(await screen.findByRole("button", { name }));
      fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
      await vi.waitFor(() => expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull());
      expect(sent).toEqual(before);
      fireEvent.click(screen.getByRole("button", { name }));
      await screen.findByRole("button", { name: "Cancel" });
      fireEvent.click(screen.getAllByRole("button", { name }).at(-1)!);
      await vi.waitFor(() => expect(sent).toEqual([...before, method]));
    }
  });
});
