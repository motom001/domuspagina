import { ICON_SHAPES } from "@basis-app/ui";
import { areas } from "./areas.ts";

describe("the areas of the Workbench", () => {
  it("each have an icon that exists", () => {
    for (const { path, icon } of areas.all())
      expect(Object.keys(ICON_SHAPES), path).toContain(icon);
  });
});
