"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";

type Kind = "info" | "ok" | "err";
type Item = { id: number; msg: string; kind: Kind };

const Ctx = createContext<(msg: string, kind?: Kind) => void>(() => {});

export function useToast() {
  return useContext(Ctx);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);
  const idRef = useRef(0);

  const push = useCallback((msg: string, kind: Kind = "info") => {
    const id = ++idRef.current;
    setItems((p) => [...p.slice(-2), { id, msg, kind }]);
    setTimeout(() => setItems((p) => p.filter((i) => i.id !== id)), 3800);
  }, []);

  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="toasts">
        {items.map((i) => (
          <div key={i.id} className={`toast ${i.kind === "err" ? "err" : i.kind === "ok" ? "ok" : ""}`}>
            {i.msg}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
