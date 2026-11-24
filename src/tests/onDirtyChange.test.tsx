// src/tests/onDirtyChange.test.tsx
// ─────────────────────────────────────────────────────────────
// onDirtyChange — reports the unsaved-rows count to the consumer:
//   - silent on mount while the grid is clean
//   - fires on 0 → N and N → 0 transitions only, never on unrelated renders
// ─────────────────────────────────────────────────────────────
import type { ReactNode } from "react";
import { describe, it, expect, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { GridStoreProvider } from "../store";
import { useReaktiform } from "../hooks/useReaktiform";
import type { ColumnDef } from "../types";

type Item = { id: string; name: string };

const columns: ColumnDef<Item>[] = [
  { key: "name", label: "Name", type: "text" },
];
const data: Item[] = [
  { id: "1", name: "Lorry" },
  { id: "2", name: "Crane" },
];

const wrapper = ({ children }: { children: ReactNode }) => (
  <GridStoreProvider>{children}</GridStoreProvider>
);

describe("onDirtyChange", () => {
  it("stays silent on mount for a clean grid", () => {
    const onDirtyChange = vi.fn();
    renderHook(() => useReaktiform<Item>({ columns, data, onDirtyChange }), {
      wrapper,
    });
    expect(onDirtyChange).not.toHaveBeenCalled();
  });

  it("reports edits and their discard", () => {
    const onDirtyChange = vi.fn();
    const { result, rerender } = renderHook(
      () => useReaktiform<Item>({ columns, data, onDirtyChange }),
      { wrapper },
    );

    act(() => result.current.markDirty("1", "name", "Truck"));
    expect(onDirtyChange).toHaveBeenLastCalledWith(1);

    // a second field edit on the same row does not change the count
    act(() => result.current.markDirty("1", "name", "Van"));
    rerender();
    expect(onDirtyChange).toHaveBeenCalledTimes(1);

    act(() => result.current.markDirty("2", "name", "Hoist"));
    expect(onDirtyChange).toHaveBeenLastCalledWith(2);

    act(() => result.current.discardAll());
    expect(onDirtyChange).toHaveBeenLastCalledWith(0);
    expect(onDirtyChange).toHaveBeenCalledTimes(3);
  });
});
