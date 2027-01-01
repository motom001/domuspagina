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
  const show = (apps: object[], search = "") => {
    vi.stubGlobal("fetch", async () => Response.json({ apps, home: true, here: "external" }));
    render(<Home texts={createTexts("en", TEXTS)} person="sam" search={search} />);
  };
  const garden = {
    id: "garden",
    name: "Garden",
    description: "Beds and herbs",
    state: "files",
    ways: ["internal", "external"],
    href: "/s/garden/",
  };
  const tiles = () => [...document.querySelectorAll(".app-tile b")].map((b) => b.textContent);

  it("opens every app in a new tab, except one that is not running", async () => {
    show([
      garden,
      { ...garden, id: "meals", name: "Meals", state: "failed" },
      { ...garden, id: "attic", name: "Attic", ways: ["internal"], href: null },
    ]);
    const link = await screen.findByRole("link", { name: /Garden/u });
    expect(link.getAttribute("href")).toBe("/s/garden/");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(document.querySelectorAll("a.app-tile")).toHaveLength(1);
    expect(screen.getByText("Opens only at home.")).toBeTruthy();
    expect(screen.getByText("does not start")).toBeTruthy();
  });

  it("shows where the apps are published, with their numbers", async () => {
    const more = [
      { ...garden, id: "attic", name: "Attic", ways: ["internal"] },
      { ...garden, id: "shop", name: "Shop", ways: ["external"] },
    ];
    show([garden, ...more], "?view=internal");
    const view = await screen.findByRole("link", { name: /^Internal\s*2/u });
    expect(view.getAttribute("href")).toBe("/?view=internal");
    expect(screen.getByRole("link", { name: /^Internal and external\s*1/u })).toBeTruthy();
    expect(tiles()).toEqual(["Garden", "Attic"]);
    cleanup();
    show([garden, ...more], "?view=both");
    await vi.waitFor(() => expect(tiles()).toEqual(["Garden"]));
    cleanup();
    show([garden, ...more], "?view=unknown");
    await vi.waitFor(() => expect(tiles()).toHaveLength(3));
  });

  it("says when there is nothing yet", async () => {
    show([]);
    expect(await screen.findByText(TEXTS.en["home.empty"])).toBeTruthy();
  });
});
