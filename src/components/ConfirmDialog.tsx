"use client";

import { useLayoutEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";

export default function ConfirmDialog({
  title, details, danger, busy, error, onCancel, onConfirm,
}: {
  title: string;
  details: string;
  danger: boolean;
  busy: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector("button")?.focus();
    return () => dialog.close();
  }, []);

  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby={id}
      aria-describedby={id + "-body"}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl bg-surface p-6 text-foreground shadow-xl backdrop:bg-slate-950/50"
    >
      <h2 id={id} className="text-xl font-bold">{title}</h2>
      <p id={id + "-body"} className="my-4 whitespace-pre-line text-sm leading-6 text-secondary">{details}</p>
      {error && <p role="alert" className="mb-4 text-sm text-danger">{error}</p>}
      <div className="flex justify-end gap-3">
        <button type="button" disabled={busy} onClick={onCancel}
          className="rounded-lg border border-border px-5 py-3">취소</button>
        <button type="button" disabled={busy} onClick={onConfirm}
          className={`rounded-lg px-5 py-3 font-bold text-white disabled:opacity-60 ${danger ? "bg-danger" : "bg-primary"}`}>
          {busy ? "처리 중…" : "확인"}
        </button>
      </div>
    </dialog>,
    document.body,
  );
}
