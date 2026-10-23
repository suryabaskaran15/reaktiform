// @vitest-environment jsdom
// src/tests/darkModeDetection.test.tsx
// ─────────────────────────────────────────────────────────────
// Theme switches must restyle the grid without a page refresh.
// Detection used to start AT the grid root, which carries reaktiform's own
// `.dark` class — once dark, it read its own class back and stayed dark
// after the app switched to light. It also ran only during render, so a
// theme switch didn't re-render the grid at all.
// ─────────────────────────────────────────────────────────────
import { afterEach, describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { detectDarkMode } from "../utils/theme";
import { useIsDarkMode } from "../hooks/useIsDarkMode";

const html = document.documentElement;

afterEach(() => {
  html.className = "";
  html.removeAttribute("data-theme");
  document.body.innerHTML = "";
});

const mountGrid = () => {
  const container = document.createElement("div");
  const root = document.createElement("div");
  root.setAttribute("data-reaktiform", "");
  container.appendChild(root);
  document.body.appendChild(container);
  return { container, root };
};

describe("detectDarkMode", () => {
  it("ignores the grid root's own .dark class (no self-latching)", () => {
    const { container, root } = mountGrid();
    html.classList.add("light");
    html.setAttribute("data-theme", "light");
    root.classList.add("dark"); // left over from a previous dark render

    expect(detectDarkMode(container)).toBe(false);
  });

  it("detects dark markers on an ancestor of the grid", () => {
    const { container } = mountGrid();
    container.setAttribute("data-theme", "dark");

    expect(detectDarkMode(container)).toBe(true);
  });

  it("detects data-theme='dark' on <html>", () => {
    html.setAttribute("data-theme", "dark");

    expect(detectDarkMode(null)).toBe(true);
  });
});

describe("useIsDarkMode", () => {
  it("follows the host theme when it switches, without a remount", async () => {
    const { root } = mountGrid();
    html.setAttribute("data-theme", "dark");
    const rootRef = { current: root };

    const { result } = renderHook(() => useIsDarkMode(rootRef));
    expect(result.current).toBe(true);

    // The grid paints `.dark` on its root while dark — must not pin it.
    root.classList.add("dark");
    await act(async () => {
      html.classList.add("light");
      html.setAttribute("data-theme", "light");
      await Promise.resolve(); // flush the MutationObserver
    });

    expect(result.current).toBe(false);
  });

  it("lets the darkMode prop override detection", () => {
    html.setAttribute("data-theme", "dark");
    const rootRef = { current: null };

    const { result } = renderHook(() => useIsDarkMode(rootRef, false));
    expect(result.current).toBe(false);
  });
});
