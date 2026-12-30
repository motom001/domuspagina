import { repository, version as released } from "../package.json";

/** The version this page was built with; the image's build sets `VITE_VERSION`, so every image has its own. */
export const version: string = import.meta.env.VITE_VERSION || released;
export { repository };
