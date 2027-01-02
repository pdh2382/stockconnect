"use client";

import { useEffect, useState } from "react";

const eventName = "stockconnect:success";

export function notifySuccess(message: string) {
  window.dispatchEvent(new CustomEvent(eventName, { detail: message }));
}

// Keep feedback visible when a refresh removes the originating action or row.
export default function ActionNotice() {
  const [message, setMessage] = useState("");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const show = (event: Event) => {
      clearTimeout(timer);
      setMessage((event as CustomEvent<string>).detail);
      timer = setTimeout(() => setMessage(""), 3500);
    };
    window.addEventListener(eventName, show);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(eventName, show);
    };
  }, []);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-6 z-50 text-center">
      {message && <span className="inline-block rounded-xl bg-slate-900 px-5 py-3 text-sm text-white shadow-lg">{message}</span>}
    </div>
  );
}
