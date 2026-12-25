"use client";

import { createContext, useContext, useEffect, useState } from "react";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { useToast } from "@/components/Toast";

type AuthCtx = {
  user: User | null;
  loading: boolean;
  login: () => Promise<void>;
  logout: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const toast = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
  }, []);

  const login = async () => {
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (e) {
      console.error("[Firebase Auth] Login gagal:", e);
      const error = e as { code?: string; message?: string };
      const code = error?.code ?? "auth/unknown";
      const detail = error?.message ?? "Tidak ada detail error dari Firebase.";
      if (code === "auth/popup-closed-by-user") {
        toast("Popup login ditutup sebelum proses selesai. Silakan coba masuk lagi.", "info");
        return;
      }
      toast(`Login gagal (${code}).\n${detail}`, "err");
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
