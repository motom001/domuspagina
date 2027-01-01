// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Questions } from "@basis-app/ui";
import { createTexts } from "@basis-app/workbench";
import { EVERYONE, NEW_SITE, type RolesAnswer } from "../shared/access.ts";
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
    { id: "garden", name: "Garden", access: NEW_SITE },
    {
      id: "attic",
      name: "Attic",
      access: {
        internal: { on: true, public: false, roles: ["r1"] },
        external: { on: true, public: false, roles: [] },
      },
    },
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
      <>
        <RightsPage texts={createTexts("en", TEXTS)} narrow={false} hrefOf={(id) => `/${id}`} />
        <Questions />
      </>,
    );
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  const field = (name: string) => screen.findByRole<HTMLButtonElement>("checkbox", { name });

  const sentBy = async (body: string) => vi.waitFor(() => expect(sent.at(-1)).toBe(body));
  const ready = async (name: string) =>
    vi.waitFor(async () => expect((await field(name)).disabled).toBe(false));

  it("shows for a site whether both ways allow it, and sets both with one click", async () => {
    const parents = await field("Attic: Parents");
    expect(parents.textContent).toBe("I");
    expect(parents.getAttribute("aria-checked")).toBe("mixed");
    expect((await field("Attic: All users")).textContent).toBe("–");
    fireEvent.click(parents);
    await sentBy('PUT /api/rights/attic {"column":"r1","ways":["internal","external"],"on":true}');
  });

  it("unfolds the two ways, each with a choice of its own", async () => {
    await field("Attic: Parents");
    expect(screen.queryByRole("checkbox", { name: "Attic, External: Parents" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Attic/u }));
    expect((await field("Attic, Internal: Parents")).textContent).toBe("✓");
    fireEvent.click(await field("Attic, External: Parents"));
    await sentBy('PUT /api/rights/attic {"column":"r1","ways":["external"],"on":true}');
  });

  it("leaves a way alone that the site is not published on", async () => {
    // All users may open it at home already, so there is nothing to choose for a role.
    expect((await field("Garden: Parents")).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /Garden/u }));
    expect((await field("Garden, External: All users")).disabled).toBe(true);
    fireEvent.click(await field("Garden: All users"));
    await sentBy(`PUT /api/rights/garden {"column":"${EVERYONE}","ways":["internal"],"on":false}`);
  });

  it("asks before a site is open to everybody from outside, and only then", async () => {
    fireEvent.click(await field("Garden: Without sign-in"));
    await sentBy('PUT /api/rights/garden {"column":"public","ways":["internal"],"on":true}');
    await ready("Attic: Without sign-in");
    fireEvent.click(await field("Attic: Without sign-in"));
    fireEvent.click(await screen.findByRole("button", { name: "Open without sign-in" }));
    await sentBy(
      'PUT /api/rights/attic {"column":"public","ways":["internal","external"],"on":true}',
    );
    expect(sent).toHaveLength(2);
  });
});
