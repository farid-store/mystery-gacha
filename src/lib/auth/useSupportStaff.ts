"use client";

import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";

type State =
  | { status: "loading" }
  | { status: "anon" }
  | { status: "denied"; email: string | null }
  | { status: "error"; message: string }
  | { status: "staff"; email: string | null; isAdmin: boolean; user: User };

export function useSupportStaff(): State {
  const { user, loading } = useAuth();
  const [state, setState] = useState<State>({ status: "loading" });
  useEffect(() => {
    if (loading) return;
    if (!user) { setState({ status: "anon" }); return; }
    let cancelled = false;
    (async () => {
      try {
        const me = await apiFetch<{email:string|null;isAdmin:boolean;isModerator:boolean}>(user, "/api/me");
        if (cancelled) return;
        setState(me.isAdmin || me.isModerator
          ? { status: "staff", email: me.email, isAdmin: me.isAdmin, user }
          : { status: "denied", email: me.email });
      } catch (e) { if (!cancelled) setState({ status: "error", message: (e as Error).message }); }
    })();
    return () => { cancelled = true; };
  }, [user, loading]);
  return state;
}
