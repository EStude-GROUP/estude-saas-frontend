"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";

export interface ConfirmOptions {
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** "danger" paints the confirm button red: use it for deletions. */
  tone?: "primary" | "danger";
}

/**
 * Replacement for window.confirm that uses the app's own dialog:
 *
 *   const { confirm, confirmDialog } = useConfirmation();
 *   if (!(await confirm({ title: "Xóa", message: "...", tone: "danger" }))) return;
 *   ...
 *   return <>{...}{confirmDialog}</>;
 *
 * confirm resolves true on the confirm button and false on cancel, close or Escape.
 */
export function useConfirmation() {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((answer: boolean) => void) | null>(null);

  const settle = useCallback((answer: boolean) => {
    resolver.current?.(answer);
    resolver.current = null;
    setOptions(null);
  }, []);

  const confirm = useCallback(
    (next: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        resolver.current?.(false); // a newer question replaces an unanswered one
        resolver.current = resolve;
        setOptions(next);
      }),
    [],
  );

  // Leaving the page with the dialog open counts as "no".
  useEffect(() => () => resolver.current?.(false), []);

  const confirmDialog = (
    <ConfirmationDialog
      open={options !== null}
      title={options?.title ?? ""}
      confirmLabel={options?.confirmLabel}
      cancelLabel={options?.cancelLabel}
      confirmVariant={options?.tone === "danger" ? "danger" : "primary"}
      onClose={() => settle(false)}
      onConfirm={() => settle(true)}
    >
      <div className="whitespace-pre-line">{options?.message}</div>
    </ConfirmationDialog>
  );

  return { confirm, confirmDialog };
}
