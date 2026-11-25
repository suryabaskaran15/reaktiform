// src/tests/panelOnAddSave.test.tsx
// ─────────────────────────────────────────────────────────────
// openPanelOnAdd / closePanelOnSave — detail panel lifecycle:
//   - addRow opens the panel for the new row only when openPanelOnAdd is set
//   - a successful save closes the panel only when closePanelOnSave is set
//     AND the saved row is the one the panel shows
// ─────────────────────────────────────────────────────────────
import type { ReactNode } from "react";
import { describe, it, expect, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { GridStoreProvider } from "../store";
import { useReaktiform } from "../hooks/useReaktiform";
import type { ColumnDef, GridConfig } from "../types";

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

const setup = (extra: Partial<GridConfig<Item>> = {}) =>
  renderHook(
    () =>
      useReaktiform<Item>({
        columns,
        data,
        onUpdate: vi.fn(async () => undefined),
        ...extra,
      }),
    { wrapper },
  );

describe("openPanelOnAdd", () => {
  it("opens the panel for the new row when enabled", () => {
    const { result } = setup({ openPanelOnAdd: true });
    let id = "";
    act(() => {
      id = result.current.addRow();
    });
    expect(id).not.toBe("");
    expect(result.current.panelRowId).toBe(id);
  });

  it("leaves the panel closed by default", () => {
    const { result } = setup();
    act(() => {
      result.current.addRow();
    });
    expect(result.current.panelRowId).toBeNull();
  });
});

describe("panel closes when its row is removed", () => {
  it("closes after discarding the unsaved new row it shows", () => {
    const { result } = setup({ openPanelOnAdd: true });
    let id = "";
    act(() => {
      id = result.current.addRow();
    });
    expect(result.current.panelRowId).toBe(id);
    act(() => result.current.discardRow(id));
    expect(result.current.panelRowId).toBeNull();
  });

  it("stays open when a different new row is discarded", () => {
    const { result } = setup();
    let id = "";
    act(() => {
      id = result.current.addRow();
    });
    act(() => result.current.openPanel("1"));
    act(() => result.current.discardRow(id));
    expect(result.current.panelRowId).toBe("1");
  });
});

describe("closePanelOnSave", () => {
  it("closes the panel after its own row saves when enabled", async () => {
    const { result } = setup({ closePanelOnSave: true });
    act(() => result.current.openPanel("1"));
    act(() => result.current.markDirty("1", "name", "Truck"));
    await act(async () => {
      await result.current.saveRow("1");
    });
    expect(result.current.panelRowId).toBeNull();
  });

  it("keeps the panel open after save by default", async () => {
    const { result } = setup();
    act(() => result.current.openPanel("1"));
    act(() => result.current.markDirty("1", "name", "Truck"));
    await act(async () => {
      await result.current.saveRow("1");
    });
    expect(result.current.panelRowId).toBe("1");
  });

  it("never closes the panel when a different row saves", async () => {
    const { result } = setup({ closePanelOnSave: true });
    act(() => result.current.openPanel("1"));
    act(() => result.current.markDirty("2", "name", "Hoist"));
    await act(async () => {
      await result.current.saveRow("2");
    });
    expect(result.current.panelRowId).toBe("1");
  });
});
