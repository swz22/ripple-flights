"use client";

import { useEffect, useState } from "react";

type Status = "checking" | "online" | "offline";

// Unset in production until the backend is hosted; the pill is hidden then.
const API_URL = process.env.NEXT_PUBLIC_API_URL;

const LABELS: Record<Status, string> = {
  checking: "Checking API…",
  online: "API online",
  offline: "API offline",
};

const DOT_COLORS: Record<Status, string> = {
  checking: "bg-zinc-400",
  online: "bg-emerald-400",
  offline: "bg-rose-400",
};

/** Small pill showing whether the backend's /health endpoint responds. */
export function ApiStatus() {
  const [status, setStatus] = useState<Status>("checking");

  useEffect(() => {
    if (!API_URL) return;
    const controller = new AbortController();
    fetch(`${API_URL}/health`, { signal: controller.signal })
      .then((res) => setStatus(res.ok ? "online" : "offline"))
      .catch(() => {
        if (!controller.signal.aborted) setStatus("offline");
      });
    return () => controller.abort();
  }, []);

  if (!API_URL) return null;

  return (
    <output className="inline-flex items-center gap-2 rounded-full border border-current/15 px-3 py-1 text-sm text-muted">
      <span className={`size-2 rounded-full ${DOT_COLORS[status]}`} aria-hidden="true" />
      {LABELS[status]}
    </output>
  );
}
