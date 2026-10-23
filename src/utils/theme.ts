// ─────────────────────────────────────────────────────────────
//  DARK MODE DETECTION
//  Single source of truth for auto-detecting the host app's theme.
//  Supported conventions:
//    • class="dark"                — Tailwind, shadcn, Next.js themes
//    • data-theme="dark"           — Radix UI, shadcn (data attr mode), many libs
//    • data-color-mode="dark"      — GitHub Primer, custom setups
//    • data-bs-theme="dark"        — Bootstrap 5.3+
//    • color-scheme: dark on :root — CSS-only dark mode
//    • OS preference (fallback)    — when no explicit light marker is set
// ─────────────────────────────────────────────────────────────

const THEME_ATTRS = ["class", "data-theme", "data-color-mode", "data-bs-theme"];

function hasDarkMarker(el: Element): boolean {
  return (
    el.classList.contains("dark") ||
    el.getAttribute("data-theme") === "dark" ||
    el.getAttribute("data-color-mode") === "dark" ||
    el.getAttribute("data-bs-theme") === "dark"
  );
}

/**
 * True when the host app is in dark mode.
 *
 * `from` is where the ancestor walk starts. Pass the grid root's PARENT,
 * never the grid root itself — the root carries reaktiform's own `.dark`
 * class when the `darkMode` prop is set, and reading that back would make
 * detection latch onto its own previous answer.
 */
export function detectDarkMode(from?: Element | null): boolean {
  if (typeof document === "undefined") return false;

  // ── 1. Walk up from the grid's container — catches dark mode on any ancestor
  let el: Element | null = from ?? null;
  while (el) {
    if (hasDarkMarker(el)) return true;
    el = el.parentElement;
  }

  // ── 2. Document root elements (covers detached / not-yet-mounted grids)
  const html = document.documentElement;
  if (hasDarkMarker(html) || (document.body && hasDarkMarker(document.body)))
    return true;

  // ── 3. CSS color-scheme property on :root (CSS-only dark mode)
  if (typeof getComputedStyle !== "undefined") {
    const scheme = getComputedStyle(html).colorScheme;
    if (scheme && scheme.includes("dark") && !scheme.includes("light"))
      return true;
  }

  // ── 4. OS-level preference — only when the app hasn't said "light"
  return (
    !html.classList.contains("light") &&
    html.getAttribute("data-theme") !== "light" &&
    typeof window !== "undefined" &&
    !!window.matchMedia?.("(prefers-color-scheme: dark)").matches
  );
}

/**
 * Notifies `onChange` whenever the theme may have changed: a theme
 * attribute flipping on <html>/<body>, or the OS colour scheme changing.
 * Returns the unsubscribe function (useSyncExternalStore contract).
 */
export function subscribeToThemeChanges(onChange: () => void): () => void {
  if (typeof document === "undefined") return () => {};

  const observer =
    typeof MutationObserver !== "undefined"
      ? new MutationObserver(onChange)
      : null;
  observer?.observe(document.documentElement, {
    attributes: true,
    attributeFilter: THEME_ATTRS,
  });
  if (document.body)
    observer?.observe(document.body, {
      attributes: true,
      attributeFilter: THEME_ATTRS,
    });

  const media =
    typeof window !== "undefined"
      ? window.matchMedia?.("(prefers-color-scheme: dark)")
      : undefined;
  media?.addEventListener("change", onChange);

  return () => {
    observer?.disconnect();
    media?.removeEventListener("change", onChange);
  };
}
