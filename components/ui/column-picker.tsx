"use client";

import { useEffect, useState } from "react";
import { Columns3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/form-control";
import { Modal } from "@/components/ui/modal";

export interface ColumnOption { key: string; label: string; hidden?: boolean }

/** Which optional columns a table shows; the choice is remembered per table in this browser. */
export function useColumns(storageKey: string, columns: ColumnOption[]) {
  const [choice, setChoice] = useState<{ key: string; values: Record<string, boolean> }>({ key: "", values: {} });

  useEffect(() => {
    let values: Record<string, boolean> = {};
    try { values = JSON.parse(window.localStorage.getItem(storageKey) ?? "{}") ?? {}; } catch { /* storage unavailable: use the defaults */ }
    setChoice({ key: storageKey, values });
  }, [storageKey]);

  const shown = (key: string) => {
    const column = columns.find((item) => item.key === key);
    if (!column) return false;
    return (choice.key === storageKey ? choice.values[key] : undefined) ?? !column.hidden;
  };

  return {
    columns,
    shown,
    count: columns.filter((column) => shown(column.key)).length,
    set(key: string, value: boolean) {
      const values = { ...(choice.key === storageKey ? choice.values : {}), [key]: value };
      setChoice({ key: storageKey, values });
      try { window.localStorage.setItem(storageKey, JSON.stringify(values)); } catch { /* keep the choice for this visit only */ }
    },
  };
}

export function ColumnPicker({ state }: { state: ReturnType<typeof useColumns> }) {
  const [open, setOpen] = useState(false);
  return <>
    <Button variant="outline" className="!h-[42px] !rounded-lg" onClick={() => setOpen(true)}><Columns3 className="size-4" />Cột hiển thị</Button>
    <Modal open={open} title="Cột hiển thị" description="Chọn các cột muốn xem trong bảng." width="max-w-md" onClose={() => setOpen(false)}>
      <div className="grid gap-3 sm:grid-cols-2">
        {state.columns.map((column) => <label key={column.key} className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <Checkbox type="checkbox" checked={state.shown(column.key)} onChange={(event) => state.set(column.key, event.target.checked)} />{column.label}
        </label>)}
      </div>
    </Modal>
  </>;
}
