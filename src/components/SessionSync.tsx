"use client";

import { useEffect, useRef } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";

// Menyinkronkan cookie sesi server dengan login Firebase di browser.
export function SessionSync() {
  const { user, loading } = useAuth();
  const had = useRef(false);

  useEffect(() => {
    if (loading) return;
    if (user) {
      had.current = true;
      user
        .getIdToken()
        .then((t) => fetch("/api/session", { method: "POST", headers: { Authorization: `Bearer ${t}` } }))
        .catch(() => {});
    } else if (had.current) {
      had.current = false;
      fetch("/api/session", { method: "DELETE" }).catch(() => {});
    }
  }, [user, loading]);

  return null;
}
