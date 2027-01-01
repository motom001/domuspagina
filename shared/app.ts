/** What the app says about itself, in one place for the browser and the server. */
export const APP = {
  name: "DomusPagina",
  /** Every setting from the environment starts with it: `DOMUSPAGINA_PORT`, `DOMUSPAGINA_DATA_DIR` … */
  prefix: "DOMUSPAGINA",
  /** "Support the project": where people who like the app can give something. */
  sponsor: "https://github.com/sponsors/motom001",
  /** The app's one colour; the logo in `public/logo.svg` was made from it. */
  colour: "#7a4a1f",
  /** Worked out from it by the starter: text on the colour, and both for dark mode. */
  colourInk: "#ffffff",
  colourDark: "#a28062",
  colourDarkInk: "#111111",
} as const;

/** What the page keeps in the browser (column widths, font size) starts with this. */
export const STORAGE_PREFIX = `${APP.prefix.toLowerCase()}:`;
