// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { createTexts, type Router } from "@basis-app/workbench";
import { TEXTS } from "../shared/texts.ts";
import { BackupArea } from "./Backup.tsx";

// The frame around the area is not part of this test.
vi.mock("@basis-app/workbench", async (original) => ({
  ...(await original<object>()),
  PageHead: ({ title }: { title: string }) => <h1>{title}</h1>,
}));

describe("the area backup", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("says what is missing when no folder is mounted, and offers no backup", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ problem: "missing", folder: "/backup" }));
    render(
      <BackupArea
        texts={createTexts("en", TEXTS)}
        narrow={false}
        router={{ go: () => {} } as unknown as Router}
        wanted=""
      />,
    );
    expect(await screen.findByText(/No folder for backups is mounted at \/backup/u)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
