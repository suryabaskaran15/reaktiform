import { create } from "zustand";
import { devtools, subscribeWithSelector } from "zustand/middleware";
import { immer } from "zustand/middleware/immer";
import { enableMapSet } from "immer";
import type {
  SortState,
  SortingMode,
  FilterValue,
  CFRule,
  ActiveFilters,
  PanelMode,
} from "../types";
import { CF_DEFAULT_COLOR } from "../utils/cfColors";

// ── Enable Immer's MapSet plugin — required for Set/Map in draft state.
// Without this, Immer crashes when mutating hiddenColumns, pinnedColumns,
// selectedIds, or collapsedGroups (all Set<string>) after localStorage restore.
enableMapSet();

// ── History entry shape
export type HistoryEntry = {
  type: "field" | "addRow" | "delRow" | "saveRow";
  rowId: string;
  field?: string;
  oldVal?: unknown;
  newVal?: unknown;
  label: string;
  detail?: string;
  oldData?: Record<string, unknown>;
  newData?: Record<string, unknown>;
  draftSnap?: Record<string, unknown>;
  index?: number;
  snapshot?: Record<string, unknown>;
};

// ── Full grid state shape
export type GridState = {
  // ── Data
  rows: Record<string, unknown>[];
  nextId: number;

  // ── Column state
  hiddenColumns: Set<string>;
  pinnedColumns: Set<string>;
  columnWidths: Record<string, number>;
  columnOrder: string[]; // explicit order of column keys; [] = use definition order

  // ── Sort
  sortState: SortState; // primary sort (single column, backward compat)
  sortModel: SortState[]; // multi-column sort — shift+click headers
  sortingMode: SortingMode;

  // ── Filters
  activeFilters: ActiveFilters;
  searchQuery: string;

  // ── Group
  groupByCol: string | null;
  collapsedGroups: Set<string>;

  // ── Selection
  selectedIds: Set<string>;

  // ── Conditional formatting
  cfRules: CFRule[];

  // ── Aggregations: colKey → mode
  aggregations: Record<string, string>;

  // ── Undo / Redo stacks
  history: HistoryEntry[];
  future: HistoryEntry[];

  // ── Panel
  panelRowId: string | null;

  // ── Keyboard nav
  kbFocusRowId: string | null;
  kbFocusColIdx: number | null;

  // ── Editing — which single cell (if any) has its *Edit widget mounted.
  // Session-only, same category as kbFocus* above — not persisted.
  editingCell: { rowId: string; colKey: string } | null;

  // ── UI flags
  isLoading: boolean;
  isFetching: boolean; // NEW — background refetch indicator
  isSaving: boolean;

  // ── Edit Lock — session-level "child lock", narrows permissions only
  editLocked: boolean;

  // ── Detail panel presentation — user-switchable and persisted, so it lives
  // in the store rather than being read straight off the config prop.
  panelMode: PanelMode;
};

// ── Actions shape
export type GridActions = {
  // Row data
  setRows: (rows: Record<string, unknown>[]) => void;
  /**
   * Merge incoming rows into the store without replacing all rows.
   * O(changed rows) — unchanged rows keep their Immer reference,
   * so React skips re-rendering them. Much faster than setRows for
   * large datasets where only a few rows changed (sort, refetch).
   */
  mergeRows: (
    rows: Record<string, unknown>[],
    rowIdKey: string,
    skipDraftIds: Set<string>,
  ) => void;
  addRowToStore: (row: Record<string, unknown>) => void;
  removeRowFromStore: (rowId: string) => void;
  updateRowInStore: (rowId: string, data: Record<string, unknown>) => void;

  // Column
  toggleHideColumn: (colKey: string) => void;
  togglePinColumn: (colKey: string) => void;
  setColumnWidth: (colKey: string, width: number) => void;
  showAllColumns: () => void;
  setColumnOrder: (order: string[]) => void;

  // Sort
  setSort: (colKey: string) => void; // single sort (cycles asc/desc/none)
  setSortMulti: (colKey: string) => void; // multi-sort (shift+click — appends to sortModel)
  clearSort: () => void;

  // Filter
  setFilter: (colKey: string, value: FilterValue) => void;
  clearFilter: (colKey: string) => void;
  clearAllFilters: () => void;
  setFilters: (filters: ActiveFilters) => void;
  setSearchQuery: (query: string) => void;

  // Group
  setGroupBy: (colKey: string | null) => void;
  toggleCollapsedGroup: (groupKey: string) => void;
  clearGroupBy: () => void;

  // Selection
  toggleSelect: (rowId: string) => void;
  toggleSelectAll: (allIds: string[]) => void;
  clearSelection: () => void;
  setSelectedIds: (ids: string[]) => void;

  // Conditional formatting
  addCFRule: () => void;
  updateCFRule: (id: string, updates: Partial<CFRule>) => void;
  deleteCFRule: (id: string) => void;
  setCFRules: (rules: CFRule[]) => void;

  // Aggregation
  setAggregation: (colKey: string, mode: string) => void;

  // History
  pushHistory: (
    entry: HistoryEntry,
    opts?: { preserveFuture?: boolean },
  ) => void;
  popHistory: () => HistoryEntry | undefined;
  pushFuture: (entry: HistoryEntry) => void;
  popFuture: () => HistoryEntry | undefined;
  clearFuture: () => void;

  // Panel
  setPanelRowId: (rowId: string | null) => void;

  // Keyboard nav
  setKbFocus: (rowId: string | null, colIdx: number | null) => void;

  // Editing
  setEditingCell: (rowId: string | null, colKey: string | null) => void;

  // UI flags
  setLoading: (v: boolean) => void;
  setFetching: (v: boolean) => void; // NEW
  setSaving: (v: boolean) => void;
  setSortingMode: (mode: SortingMode) => void; // NEW

  // Edit Lock
  setEditLocked: (v: boolean) => void;
  setPanelMode: (mode: PanelMode) => void;

  // Reset entire store
  reset: () => void;
};

export type GridStore = GridState & GridActions;

// ── Max history entries
const MAX_HISTORY = 50;

// ── Default CF rules (empty — consumer provides their own)
const DEFAULT_CF_RULES: CFRule[] = [];

// ── Initial state factory (called on create + reset)
const initialState = (): GridState => ({
  rows: [],
  nextId: 1,
  hiddenColumns: new Set(),
  pinnedColumns: new Set(),
  columnWidths: {},
  columnOrder: [], // empty = use definition order
  sortState: null,
  sortModel: [],
  sortingMode: "client",
  activeFilters: {},
  searchQuery: "",
  groupByCol: null,
  collapsedGroups: new Set(),
  selectedIds: new Set(),
  cfRules: DEFAULT_CF_RULES,
  aggregations: {},
  history: [],
  future: [],
  panelRowId: null,
  kbFocusRowId: null,
  kbFocusColIdx: null,
  editingCell: null,
  isLoading: false,
  isFetching: false, // NEW
  isSaving: false,
  editLocked: false,
  panelMode: "drawer",
});

// ── Create the store
// One store per grid instance — created via createGridStore factory
export const createGridStore = (initialOverrides?: Partial<GridState>) =>
  create<GridStore>()(
    devtools(
      subscribeWithSelector(
        immer((set, get) => ({
          ...initialState(),
          ...initialOverrides,

          // ── Row data ──────────────────────────────────────
          setRows: (rows) =>
            set((state) => {
              state.rows = rows;
            }),

          // Order-preserving merge — O(changed rows) for row *content*, still
          // O(all rows) to rebuild the array shell (unavoidable — that's the
          // whole point of adopting the new order). Immer's structural sharing
          // means untouched row objects keep the same reference, so
          // React.memo components don't re-render for them.
          //
          // Rebuilds `state.rows` in `incoming`'s order on every call, rather
          // than patching values at each row's old index. A same-id-set
          // resort (e.g. re-visiting a react-query cache hit) used to be a
          // no-op for order — every row already existed, so it only got its
          // fields patched in place, leaving the render frozen at whatever
          // order the store started with.
          mergeRows: (incoming, rowIdKey, skipDraftIds) =>
            set((state) => {
              // Snapshot of the store's current rows, by id, for O(1) lookup
              const existingById = new Map<string, Record<string, unknown>>();
              for (const row of state.rows) {
                const id = String(
                  (row as Record<string, unknown>)[rowIdKey] ?? "",
                );
                existingById.set(id, row as Record<string, unknown>);
              }

              const consumedIds = new Set<string>();
              const merged: Record<string, unknown>[] = [];

              for (const item of incoming) {
                const id = String(
                  (item as Record<string, unknown>)[rowIdKey] ?? "",
                );
                consumedIds.add(id);

                const existing = existingById.get(id);
                if (existing === undefined) {
                  // New row — insert at its incoming position
                  merged.push(item as Record<string, unknown>);
                  continue;
                }

                if (skipDraftIds.has(id)) {
                  // Mid-edit / mid-save — keep content, adopt new position
                  merged.push(existing);
                  continue;
                }

                // Patch field by field — Immer only marks changed fields dirty
                for (const key of Object.keys(item as object)) {
                  if (key.startsWith("_")) continue; // preserve meta fields
                  const newVal = (item as Record<string, unknown>)[key];
                  if (existing[key] !== newVal) {
                    existing[key] = newVal;
                  }
                }
                // Reset transient save state
                existing["_saved"] = true;
                existing["_draft"] = null;
                existing["_new"] = false;
                existing["_errors"] = {};
                merged.push(existing);
              }

              // Rows the server doesn't know about (unsaved `_new` rows) or
              // that are protected but briefly missing from incoming (active
              // draft, or mid-save id dropped from this page) — preserve
              // them. New rows are pinned to the front, matching
              // addRowToStore's unshift convention, so an in-progress "add
              // row" doesn't jump to the bottom on a resort. Clean rows no
              // longer in incoming (deleted server-side) are dropped.
              const leadingNewRows: Record<string, unknown>[] = [];
              const trailingProtected: Record<string, unknown>[] = [];
              for (const row of state.rows as Record<string, unknown>[]) {
                const id = String(row[rowIdKey] ?? "");
                if (consumedIds.has(id)) continue;

                const hasDraft =
                  row["_draft"] !== null && row["_draft"] !== undefined;
                if (row["_new"]) {
                  leadingNewRows.push(row);
                } else if (hasDraft || skipDraftIds.has(id)) {
                  trailingProtected.push(row);
                }
              }

              state.rows = [...leadingNewRows, ...merged, ...trailingProtected];
            }),

          addRowToStore: (row) =>
            set((state) => {
              state.rows.unshift(row);
              state.nextId += 1;
            }),

          removeRowFromStore: (rowId) =>
            set((state) => {
              state.rows = state.rows.filter(
                (r) => (r as Record<string, unknown>)["_id"] !== rowId,
              );
              state.selectedIds.delete(rowId);
              // A panel showing a row that no longer exists would fall back to
              // its empty "Select a row" state — close it instead (discarding
              // an unsaved new row, deleting, undoing an add).
              if (state.panelRowId === rowId) state.panelRowId = null;
            }),

          updateRowInStore: (rowId, data) =>
            set((state) => {
              const idx = state.rows.findIndex(
                (r) => (r as Record<string, unknown>)["_id"] === rowId,
              );
              if (idx !== -1) {
                state.rows[idx] = { ...state.rows[idx], ...data };
              }
            }),

          // ── Column ────────────────────────────────────────
          toggleHideColumn: (colKey) =>
            set((state) => {
              if (state.hiddenColumns.has(colKey)) {
                state.hiddenColumns.delete(colKey);
              } else {
                state.hiddenColumns.add(colKey);
              }
            }),

          togglePinColumn: (colKey) =>
            set((state) => {
              if (state.pinnedColumns.has(colKey)) {
                state.pinnedColumns.delete(colKey);
              } else {
                state.pinnedColumns.add(colKey);
              }
            }),

          setColumnWidth: (colKey, width) =>
            set((state) => {
              state.columnWidths[colKey] = width;
            }),

          showAllColumns: () =>
            set((state) => {
              state.hiddenColumns.clear();
            }),

          setColumnOrder: (order) =>
            set((state) => {
              state.columnOrder = order;
            }),

          // ── Sort ──────────────────────────────────────────
          // Single sort: 3-state cycle none → asc → desc → none
          setSort: (colKey) =>
            set((state) => {
              if (!state.sortState || state.sortState.colKey !== colKey) {
                state.sortState = { colKey, direction: "asc" };
              } else if (state.sortState.direction === "asc") {
                state.sortState.direction = "desc";
              } else {
                state.sortState = null;
              }
              // Keep sortModel in sync
              state.sortModel = state.sortState ? [state.sortState] : [];
            }),

          // Multi-sort: shift+click appends/toggles a column in the sort stack
          setSortMulti: (colKey) =>
            set((state) => {
              const idx = state.sortModel.findIndex(
                (s) => s!.colKey === colKey,
              );
              if (idx === -1) {
                // Not in model — add ascending
                state.sortModel.push({ colKey, direction: "asc" });
              } else if (state.sortModel[idx]!.direction === "asc") {
                // Was asc — go desc
                state.sortModel[idx]!.direction = "desc";
              } else {
                // Was desc — remove from model
                state.sortModel.splice(idx, 1);
              }
              // Keep legacy sortState in sync with first sort entry
              state.sortState = state.sortModel[0] ?? null;
            }),

          clearSort: () =>
            set((state) => {
              state.sortState = null;
              state.sortModel = [];
            }),

          // ── Filter ────────────────────────────────────────
          setFilter: (colKey, value) =>
            set((state) => {
              state.activeFilters[colKey] = value;
            }),

          clearFilter: (colKey) =>
            set((state) => {
              delete state.activeFilters[colKey];
            }),

          clearAllFilters: () =>
            set((state) => {
              state.activeFilters = {};
            }),

          setFilters: (filters) =>
            set((state) => {
              state.activeFilters = filters;
            }),

          setSearchQuery: (query) =>
            set((state) => {
              state.searchQuery = query;
            }),

          // ── Group ─────────────────────────────────────────
          setGroupBy: (colKey) =>
            set((state) => {
              state.groupByCol = colKey;
              state.collapsedGroups.clear();
            }),

          toggleCollapsedGroup: (groupKey) =>
            set((state) => {
              if (state.collapsedGroups.has(groupKey)) {
                state.collapsedGroups.delete(groupKey);
              } else {
                state.collapsedGroups.add(groupKey);
              }
            }),

          clearGroupBy: () =>
            set((state) => {
              state.groupByCol = null;
              state.collapsedGroups.clear();
            }),

          // ── Selection ─────────────────────────────────────
          toggleSelect: (rowId) =>
            set((state) => {
              if (state.selectedIds.has(rowId)) {
                state.selectedIds.delete(rowId);
              } else {
                state.selectedIds.add(rowId);
              }
            }),

          toggleSelectAll: (allIds) =>
            set((state) => {
              if (state.selectedIds.size === allIds.length) {
                state.selectedIds.clear();
              } else {
                allIds.forEach((id) => state.selectedIds.add(id));
              }
            }),

          clearSelection: () =>
            set((state) => {
              state.selectedIds.clear();
            }),

          setSelectedIds: (ids) =>
            set((state) => {
              state.selectedIds = new Set(ids);
            }),

          // ── CF Rules ──────────────────────────────────────
          addCFRule: () =>
            set((state) => {
              const newRule: CFRule = {
                id: `cf_${Date.now()}`,
                label: `Rule ${state.cfRules.length + 1}`,
                conditions: [{ field: "", op: "eq", value: "" }],
                logic: "AND",
                tone: CF_DEFAULT_COLOR.tone,
                backgroundColor: CF_DEFAULT_COLOR.bg,
                textColor: CF_DEFAULT_COLOR.text,
                enabled: true,
              };
              state.cfRules.push(newRule);
            }),

          updateCFRule: (id, updates) =>
            set((state) => {
              const idx = state.cfRules.findIndex((r) => r.id === id);
              if (idx !== -1) {
                const existing = state.cfRules[idx];
                if (existing) {
                  // Merge updates individually to satisfy exactOptionalPropertyTypes
                  if (updates.label !== undefined)
                    existing.label = updates.label;
                  if (updates.conditions !== undefined)
                    existing.conditions = updates.conditions;
                  if (updates.logic !== undefined)
                    existing.logic = updates.logic;
                  // `in` check: a custom colour clears tone back to undefined
                  if ("tone" in updates) {
                    if (updates.tone) existing.tone = updates.tone;
                    else delete existing.tone;
                  }
                  if (updates.backgroundColor !== undefined)
                    existing.backgroundColor = updates.backgroundColor;
                  if (updates.textColor !== undefined)
                    existing.textColor = updates.textColor;
                  if (updates.enabled !== undefined)
                    existing.enabled = updates.enabled;
                }
              }
            }),

          deleteCFRule: (id) =>
            set((state) => {
              state.cfRules = state.cfRules.filter((r) => r.id !== id);
            }),

          setCFRules: (rules) =>
            set((state) => {
              state.cfRules = rules;
            }),

          // ── Aggregation ───────────────────────────────────
          setAggregation: (colKey, mode) =>
            set((state) => {
              state.aggregations[colKey] = mode;
            }),

          // ── History ───────────────────────────────────────
          // A genuine new edit invalidates the redo stack (standard undo/redo
          // semantics). `redo()` also appends to history to move an entry
          // back from `future`, but must NOT clear the remaining future
          // entries — pass `preserveFuture: true` for that path.
          pushHistory: (entry, opts) =>
            set((state) => {
              state.history.push(entry);
              if (state.history.length > MAX_HISTORY) {
                state.history.shift();
              }
              if (!opts?.preserveFuture) {
                state.future = [];
              }
            }),

          popHistory: () => {
            const state = get();
            if (!state.history.length) return undefined;
            const entry = state.history[state.history.length - 1];
            set((s) => {
              s.history.pop();
            });
            return entry;
          },

          pushFuture: (entry) =>
            set((state) => {
              state.future.push(entry);
            }),

          popFuture: () => {
            const state = get();
            if (!state.future.length) return undefined;
            const entry = state.future[state.future.length - 1];
            set((s) => {
              s.future.pop();
            });
            return entry;
          },

          clearFuture: () =>
            set((state) => {
              state.future = [];
            }),

          // ── Panel ─────────────────────────────────────────
          setPanelRowId: (rowId) =>
            set((state) => {
              state.panelRowId = rowId;
            }),

          // ── Keyboard nav ──────────────────────────────────
          setKbFocus: (rowId, colIdx) =>
            set((state) => {
              state.kbFocusRowId = rowId;
              state.kbFocusColIdx = colIdx;
            }),

          // ── Editing ───────────────────────────────────────
          setEditingCell: (rowId, colKey) =>
            set((state) => {
              state.editingCell =
                rowId !== null && colKey !== null ? { rowId, colKey } : null;
            }),

          // ── UI flags ──────────────────────────────────────
          setLoading: (v) =>
            set((state) => {
              state.isLoading = v;
            }),

          setFetching: (v) =>
            set((state) => {
              state.isFetching = v;
            }),

          setSaving: (v) =>
            set((state) => {
              state.isSaving = v;
            }),

          setSortingMode: (mode) =>
            set((state) => {
              state.sortingMode = mode;
            }),

          // ── Edit Lock ─────────────────────────────────────
          setEditLocked: (v) =>
            set((state) => {
              state.editLocked = v;
            }),

          // ── Detail panel mode ─────────────────────────────
          setPanelMode: (mode) =>
            set((state) => {
              state.panelMode = mode;
            }),

          // ── Reset ─────────────────────────────────────────
          reset: () =>
            set(() => ({
              ...initialState(),
            })),
        })),
      ),
      { name: "reaktiform-grid" },
    ),
  );

// ── Type of the store instance
export type GridStoreInstance = ReturnType<typeof createGridStore>;
