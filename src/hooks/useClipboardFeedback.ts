"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type ClipboardStatus = "idle" | "ok" | "err";

const RESET_DELAY_MS = 1600;

export function useClipboardFeedback(): {
  status: ClipboardStatus;
  copy: (text: string) => Promise<void>;
} {
  const [status, setStatus] = useState<ClipboardStatus>("idle");
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const copy = useCallback(async (text: string) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    try {
      await navigator.clipboard.writeText(text);
      setStatus("ok");
    } catch {
      setStatus("err");
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setStatus("idle");
    }, RESET_DELAY_MS);
  }, []);

  return { status, copy };
}
