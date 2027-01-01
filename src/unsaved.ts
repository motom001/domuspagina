/**
 * What somebody typed is not lost by going to another page: links of the app ask first. `useDraft` of @basis-app/ui
 * asks by itself when the tab is closed or loaded again, but knows nothing of the pages within the app.
 */
import { useEffect, useId } from "react";
import { SAVE_BAR_TEXTS_DE, SAVE_BAR_TEXTS_EN, ask } from "@basis-app/ui";
import type { Router, Texts } from "@basis-app/workbench";
import { isAccountPage } from "../shared/account.ts";

const drafts = new Set<string>();

/** Says whether this form holds something unsaved. */
export function useUnsaved(changed: boolean): void {
  const id = useId();
  useEffect(() => {
    if (!changed) return;
    drafts.add(id);
    return () => void drafts.delete(id);
  }, [changed, id]);
}

/** The words of the save bar, in the person's language. */
export const saveBarTexts = ({ language }: Pick<Texts, "language">) =>
  language.startsWith("de") ? SAVE_BAR_TEXTS_DE : SAVE_BAR_TEXTS_EN;

/** Before `router.start()`: the router leaves a click alone that was taken here. */
export function guardLinks(router: Router): void {
  document.addEventListener("click", (event) => {
    if (!drafts.size || event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (!(link instanceof HTMLAnchorElement) || link.target || link.hasAttribute("download"))
      return;
    const to = new URL(link.href);
    // Another address loads the page anew, and then the browser asks. "My account" is a window over the page.
    if (to.origin !== location.origin || isAccountPage(to.pathname)) return;
    if (to.pathname !== "/" && !/^\/workbench(\/|$)/u.test(to.pathname)) return;
    if (to.pathname === location.pathname && to.search === location.search) return;
    event.preventDefault();
    const texts = saveBarTexts({ language: document.documentElement.lang });
    void ask({
      title: texts.askDiscardChanges,
      text: texts.askChangesText,
      yes: texts.askYes,
      no: texts.askNo,
      danger: true,
    }).then((yes) => yes && router.go(to.pathname + to.search));
  });
}
