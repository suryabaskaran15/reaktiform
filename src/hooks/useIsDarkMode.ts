import { useCallback, useSyncExternalStore, type RefObject } from "react";
import { detectDarkMode, subscribeToThemeChanges } from "../utils/theme";

/**
 * Live dark-mode flag for the grid. Re-renders when the host app switches
 * theme (attribute change on <html>/<body> or OS preference change), so
 * JS-styled pieces (select menus, rich text) never keep a stale theme.
 *
 * `override` (the `darkMode` prop) wins when defined. Detection starts at
 * the root's parent so the grid never reads back its own `.dark` class.
 */
export function useIsDarkMode(
  rootRef: RefObject<HTMLElement | null>,
  override?: boolean,
): boolean {
  const getSnapshot = useCallback(
    () => override ?? detectDarkMode(rootRef.current?.parentElement),
    [override, rootRef],
  );
  return useSyncExternalStore(subscribeToThemeChanges, getSnapshot, () =>
    Boolean(override),
  );
}
