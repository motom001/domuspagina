// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { createTexts } from "@basis-app/workbench";
import { TEXTS } from "../shared/texts.ts";
import { Home } from "./Home.tsx";

describe("the work area", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  const show = (apps: object[]) => {
    vi.stubGlobal("fetch", async () => Response.json({ apps }));
    render(<Home texts={createTexts("en", TEXTS)} />);
  };

  it("opens every app in a new tab, except one that is not running", async () => {
    show([
      { id: "garden", name: "Garden", description: "Beds and herbs", state: "files" },
      { id: "meals", name: "Meals", description: "", state: "failed" },
    ]);
    const link = await screen.findByRole("link", { name: /Garden/u });
    expect(link.getAttribute("href")).toBe("/s/garden/");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByText("does not start")).toBeTruthy();
  });

  it("says when there is nothing yet", async () => {
    show([]);
    expect(await screen.findByText(TEXTS.en["home.empty"])).toBeTruthy();
  });
});
