// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createTexts } from "@basis-app/workbench";
import { EVERYONE, USUAL, type RolesAnswer } from "../shared/access.ts";
import { TEXTS } from "../shared/texts.ts";
import { RightsPage } from "./Roles.tsx";

// The frame around the area is not part of this test.
vi.mock("@basis-app/workbench", async (original) => ({
  ...(await original<object>()),
  useWorkbench: () => ({ reloadCounts: async () => {} }),
}));

const answer: RolesAnswer = {
  home: { port: 3001, https: false, url: null },
  roles: [{ id: "r1", name: "Parents", people: ["alex"] }],
  people: [{ id: "alex", name: "Alex", email: "alex@example.org", locked: false }],
  sites: [
    { id: "garden", name: "Garden", access: USUAL },
    { id: "attic", name: "Attic", access: { public: false, home: false, roles: [] } },
  ],
};

describe("the matrix of sites and roles", () => {
  const sent: string[] = [];
  beforeEach(() => {
    sent.length = 0;
    vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
      if (init?.method !== "GET") sent.push(`${init?.method} ${path} ${String(init?.body)}`);
      return Response.json(answer);
    });
    render(
      <RightsPage texts={createTexts("en", TEXTS)} narrow={false} hrefOf={(id) => `/${id}`} />,
    );
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  const field = (name: string) => screen.findByRole<HTMLButtonElement>("checkbox", { name });

  it("changes one field and shows what a wider column already allows", async () => {
    const implied = await field("Garden: Parents");
    expect(implied.getAttribute("aria-checked")).toBe("true");
    expect(implied.disabled).toBe(true);
    expect(screen.getByText("nobody may open it")).toBeTruthy();
    fireEvent.click(await field("Attic: Parents"));
    await vi.waitFor(() =>
      expect(sent).toEqual(['PUT /api/rights/attic {"column":"r1","on":true}']),
    );
    await vi.waitFor(async () => expect((await field("Garden: All users")).disabled).toBe(false));
    fireEvent.click(await field("Garden: All users"));
    await vi.waitFor(() =>
      expect(sent[1]).toBe(`PUT /api/rights/garden {"column":"${EVERYONE}","on":false}`),
    );
  });

  it("asks before a site is open without sign-in", async () => {
    fireEvent.click(await field("Garden: Without sign-in"));
    expect(sent).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Open without sign-in" }));
    await vi.waitFor(() =>
      expect(sent).toEqual(['PUT /api/rights/garden {"column":"public","on":true}']),
    );
  });

  it("asks before a site is open at home, and says its address there", async () => {
    fireEvent.click(await field("Garden: Without sign-in, at home only"));
    expect(sent).toEqual([]);
    expect(screen.getByText("http://address-of-domuspagina:3001/s/garden/")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Open at home" }));
    await vi.waitFor(() =>
      expect(sent).toEqual(['PUT /api/rights/garden {"column":"home","on":true}']),
    );
  });
});
