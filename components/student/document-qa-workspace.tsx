"use client";

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { MessageCircleQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DocumentQaPanel } from "@/components/student/document-qa-panel";
import type { DocumentQaKind } from "@/types/document-qa";

export interface DocumentQaSource {
  kind: DocumentQaKind;
  id: string;
  name: string;
}

export interface DocumentQaDraft {
  text: string;
  label: string;
  version: number;
}

const QaWorkspaceContext = createContext<{
  open: boolean;
  panelId: string;
  ask: (source?: DocumentQaSource, draft?: { text: string; label: string }) => void;
} | null>(null);

// The same chat stays mounted while minimized, retaining its draft and history.
// Changing documents creates a fresh instance; chat text never crosses sources.
export function DocumentQaWorkspace({ source, children }: { source?: DocumentQaSource | null; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<DocumentQaSource | null>(null);
  const [draft, setDraft] = useState<DocumentQaDraft>();
  const [mobile, setMobile] = useState(true);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const panelId = useId();
  const draftVersion = useRef(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const media = window.matchMedia?.("(min-width: 1024px)");
    if (!media) return;
    const update = () => setMobile(!media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // Switching the responsive presentation requires leaving the top layer first.
    if (dialog.open) dialog.close();
    if (!open) { openerRef.current?.focus({ preventScroll: true }); return; }
    if (mobile) dialog.showModal();
    else dialog.show();
    dialog.querySelector<HTMLTextAreaElement>("textarea")?.focus({ preventScroll: true });
    if (!mobile) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, [open, mobile, selected?.kind, selected?.id]);

  // On-screen keyboards can shrink the visual viewport without changing dvh.
  useEffect(() => {
    if (!open || !mobile || typeof window === "undefined") return;
    const viewport = window.visualViewport;
    const dialog = dialogRef.current;
    if (!viewport || !dialog) return;
    const update = () => {
      dialog.style.height = `${viewport.height}px`;
      dialog.style.top = `${viewport.offsetTop}px`;
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      dialog.style.removeProperty("height");
      dialog.style.removeProperty("top");
    };
  }, [open, mobile, selected?.kind, selected?.id]);

  const ask = (nextSource?: DocumentQaSource, nextDraft?: { text: string; label: string }) => {
    const target = nextSource ?? source ?? selected;
    if (!target) return;
    if (typeof HTMLElement !== "undefined" && document.activeElement instanceof HTMLElement) openerRef.current = document.activeElement;
    const changed = target.kind !== selected?.kind || target.id !== selected?.id;
    if (changed) setDraft(undefined);
    setSelected(target);
    if (nextDraft) setDraft({ ...nextDraft, version: ++draftVersion.current });
    setOpen(true);
  };

  return <QaWorkspaceContext.Provider value={{ open, panelId, ask }}>
    <div data-document-qa-open={open} className={`grid min-w-0 items-start gap-5 ${open ? "lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_400px] 2xl:grid-cols-[minmax(0,1fr)_480px]" : ""}`}>
      <div className="min-w-0 [container-type:inline-size]">{children}</div>
      {selected ? <dialog ref={dialogRef} id={panelId} aria-label={`Hỏi AI về ${selected.name}`} aria-modal={mobile && open ? true : undefined}
        role={mobile ? "dialog" : "complementary"}
        onCancel={(event) => { event.preventDefault(); close(); }}
        onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); close(); } }}
        className={`document-qa m-0 h-dvh max-h-none w-full max-w-none flex-col overflow-hidden border-0 bg-white p-0 text-slate-950 shadow-xl backdrop:bg-slate-950/15 lg:sticky lg:top-20 lg:h-[calc(100dvh-6rem)] lg:rounded-2xl lg:border lg:border-slate-200 lg:shadow-card ${open ? "fixed inset-0 z-[90] flex lg:inset-auto lg:z-30" : "hidden"}`}>
        <DocumentQaPanel key={`${selected.kind}:${selected.id}`} kind={selected.kind} documentId={selected.id} documentName={selected.name}
          docked active={open} draft={draft} onClose={close} />
      </dialog> : null}
    </div>
    {!open && (source || selected) ? <Button onClick={() => ask()} aria-expanded={false} aria-controls={panelId}
      className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-50 !h-12 !rounded-full !px-5 shadow-lg shadow-slate-900/15 sm:right-6 lg:bottom-6">
      <MessageCircleQuestion className="size-5" /> Hỏi AI
    </Button> : null}
  </QaWorkspaceContext.Provider>;
}

export function DocumentQaButton({ source, draft, children = "Hỏi AI về tài liệu" }: {
  source?: DocumentQaSource;
  draft?: { text: string; label: string };
  children?: ReactNode;
}) {
  const workspace = useContext(QaWorkspaceContext);
  if (!workspace) return null;
  return <Button variant="outline" onClick={() => workspace.ask(source, draft)} aria-expanded={workspace.open} aria-controls={workspace.panelId}
    className="h-auto min-h-10 py-2 text-brand-700">
    <MessageCircleQuestion className="size-4 shrink-0" /> {children}
  </Button>;
}
