"use client";

import { createContext, useContext, useEffect, useState } from "react";
import {
  browserLocalPersistence,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithRedirect,
  signOut,
  type User,
} from "firebase/auth";
import { auth } from "@/lib/firebase/client";

type AuthCtx = {
  user: User | null;
  loading: boolean;
  login: () => Promise<void>;
  logout: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let redirectCheckComplete = false;
    let observedUser: User | null = auth.currentUser;

    // Observe Firebase state, but don't expose a temporary null state while
    // Google redirect-result processing is still in progress.
    const unsubscribe = onAuthStateChanged(
      auth,
      (nextUser) => {
        observedUser = nextUser;
        if (active && redirectCheckComplete) {
          setUser(nextUser);
          setLoading(false);
        }
      },
      (error) => {
        console.error("[Firebase Auth] Pemantauan sesi gagal:", error);
        if (active && redirectCheckComplete) {
          setLoading(false);
        }
      }
    );

    void getRedirectResult(auth)
      .then((result) => {
        if (result?.user) observedUser = result.user;
      })
      .catch((error: unknown) => {
        console.error("[Firebase Auth] Hasil redirect gagal:", error);
      })
      .finally(() => {
        redirectCheckComplete = true;
        if (active) {
          setUser(auth.currentUser ?? observedUser);
          setLoading(false);
        }
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const login = async () => {
    try {
      await setPersistence(auth, browserLocalPersistence);
      await signInWithRedirect(auth, new GoogleAuthProvider());
    } catch (e) {
      console.error("[Firebase Auth] Login gagal:", e);
      const error = e as { code?: string; message?: string };
      const code = error?.code ?? "auth/unknown";
      const detail = error?.message ?? "Tidak ada detail error dari Firebase.";
      alert(`Login gagal (${code}).\\n${detail}`);
    }
  };

  const logout = async () => {
    await signOut(auth);
  };

  return <Ctx.Provider value={{ user, loading, login, logout }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth harus di dalam AuthProvider");
  return ctx;
}
