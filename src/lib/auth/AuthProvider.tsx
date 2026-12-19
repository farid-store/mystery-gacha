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
    // Redirect flow returns here after Google authentication.
    void getRedirectResult(auth).catch((error: unknown) => {
      console.error("[Firebase Auth] Hasil redirect gagal:", error);
    });

    return onAuthStateChanged(
      auth,
      (nextUser) => {
        setUser(nextUser);
        setLoading(false);
      },
      (error) => {
        console.error("[Firebase Auth] Pemantauan sesi gagal:", error);
        setLoading(false);
      }
    );
  }, []);

  const login = async () => {
    try {
      // Keep the session across refreshes and browser restarts.
      await setPersistence(auth, browserLocalPersistence);
      await signInWithRedirect(auth, new GoogleAuthProvider());
    } catch (e) {
      console.error("[Firebase Auth] Login gagal:", e);
      const error = e as { code?: string; message?: string };
      const code = error?.code ?? "auth/unknown";
      const detail = error?.message ?? "Tidak ada detail error dari Firebase.";
      alert(`Login gagal ( ${code} ).\\n${detail}`);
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
