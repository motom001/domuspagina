// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Questions } from "@basis-app/ui";
import { createTexts } from "@basis-app/workbench";
import { NEW_SITE } from "../shared/access.ts";
import type { SiteInfo, SitesAnswer } from "../shared/sites.ts";
import { TEXTS } from "../shared/texts.ts";
import { SiteList, SitePage } from "./Sites.tsx";

// The frame around the area is not part of this test.
vi.mock("@basis-app/workbench", async (original) => ({
  ...(await original<object>()),
  useWorkbench: () => ({ reloadCounts: async () => {} }),
}));

const version = { at: 0, from: "inbox", note: "", files: 2, bytes: 10 };
const garden: SiteInfo = {
  id: "garden",
  name: "Garden",
  description: "Beds and herbs",
  state: "running",
  current: 2,
  inbox: "ask",
  access: NEW_SITE,
  versions: [
    { ...version, number: 2 },
    { ...version, number: 1 },
  ],
  settings: [],
};
const answer: SitesAnswer = {
  sites: [
    garden,
    { ...garden, id: "attic", name: "Attic" },
    { ...garden, id: "shed", name: "Shed", state: "offline" },
  ],
  waiting: [
    { kind: "zip", file: "garden 3.zip", site: "garden", name: "Garden", description: "", at: 0 },
    {
      kind: "zip",
      file: "pond.zip",
      site: "pond",
      name: "Pond",
      description: "Fish and frogs",
      at: 0,
    },
  ],
  roles: [],
  home: { port: 3001, https: false, url: null },
  inbox: "publish",
  external: "https://pages.example.org",
  here: "internal",
};

describe("the area Sites", () => {
  const calls: string[] = [];
  const texts = createTexts("en", TEXTS);
  beforeEach(() => {
    calls.length = 0;
    vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${path}`);
      return Response.json(path === "/api/sites" ? answer : { lines: [] });
    });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("marks only the site a new version waits for", async () => {
    render(<SiteList texts={texts} hrefOf={(id) => `/${id}`} />);
    const [inList] = await screen.findAllByRole("link", { name: /Garden/u });
    expect(inList?.textContent).toContain("New version");
    expect(screen.getByRole("link", { name: /Attic/u }).textContent).not.toContain("New version");
  });

  it("opens a site that was never online, with nothing but the way online", async () => {
    render(<SiteList texts={texts} hrefOf={(id) => `/${id}`} />);
    expect((await screen.findByRole("link", { name: /Pond/u })).getAttribute("href")).toBe("/pond");
    cleanup();
    render(<SitePage id="pond" texts={texts} narrow={false} go={() => {}} />);
    expect(await screen.findByText("Fish and frogs")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Restart" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove site" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Put online" }));
    await vi.waitFor(() => expect(calls).toContain("POST /api/sites/_inbox/pond.zip"));
  });

  it("has a switch for each way, external off at first", async () => {
    render(<SitePage id="garden" texts={texts} narrow={false} go={() => {}} />);
    const external = await screen.findByRole("switch", { name: /Publish externally/u });
    expect(external.getAttribute("aria-checked")).toBe("false");
    const internal = screen.getByRole("switch", { name: /Publish internally/u });
    expect(internal.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText("http://address-of-domuspagina:3001/s/garden/")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open" }).getAttribute("href")).toBe("/s/garden/");
    fireEvent.click(external);
    await vi.waitFor(() => expect(calls).toContain("PUT /api/sites/garden/published"));
  });

  it("takes a site offline, and shows one that is offline with the way back", async () => {
    render(<SitePage id="attic" texts={texts} narrow={false} go={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "Take offline" }));
    await vi.waitFor(() => expect(calls).toContain("PUT /api/sites/attic/offline"));
    cleanup();
    render(<SitePage id="shed" texts={texts} narrow={false} go={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "Put online" }));
    await vi.waitFor(() => expect(calls).toContain("PUT /api/sites/shed/offline"));
    expect(screen.queryByRole("link", { name: "Open" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Restart" })).toBeNull();
    expect(screen.getByRole("button", { name: "Remove site" })).toBeTruthy();
  });

  it("puts the waiting version online, folds the versions and asks before removing", async () => {
    render(
      <>
        <SitePage id="garden" texts={texts} narrow={false} go={() => {}} />
        <Questions />
      </>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Put online" }));
    await vi.waitFor(() => expect(calls).toContain("POST /api/sites/_inbox/garden%203.zip"));

    expect(screen.queryByRole("button", { name: "Go back to this" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Versions/u }));
    expect(screen.getByRole("button", { name: "Go back to this" })).toBeTruthy();

    await vi.waitFor(() =>
      expect(screen.getByRole<HTMLButtonElement>("button", { name: "Remove site" }).disabled).toBe(
        false,
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Remove site" }));
    expect(await screen.findByText(/Remove Garden for good\?/u)).toBeTruthy();
    expect(calls.some((c) => c.startsWith("DELETE"))).toBe(false);
  });

  it("keeps what was typed into the settings when saving fails, and sends only what changed", async () => {
    const setting = { help: "", required: false, secret: false, set: true };
    const withSettings = {
      ...answer,
      sites: [
        {
          ...garden,
          settings: [
            { ...setting, key: "town", name: "Town", value: "Elsewhere" },
            { ...setting, key: "token", name: "Token", value: "", secret: true },
          ],
        },
      ],
    };
    const sent: string[] = [];
    vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
      if (init?.method !== "PUT")
        return Response.json(path === "/api/sites" ? withSettings : { lines: [] });
      sent.push(String(init.body));
      return Response.json({ error: "Not now." }, { status: 500 });
    });
    render(<SitePage id="garden" texts={texts} narrow={false} go={() => {}} />);
    const town = await screen.findByLabelText<HTMLInputElement>("Town");
    fireEvent.change(town, { target: { value: "Somewhere" } });
    expect(screen.getByText("Unsaved changes")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save and restart" }));
    expect(await screen.findByText("Not now.")).toBeTruthy();
    expect(sent).toEqual(['{"town":"Somewhere"}']);
    expect(town.value).toBe("Somewhere");
  });
});
