import type { User } from "firebase/auth";
import { apiFetch } from "@/lib/api";

export type Partner = {
  id: string;
  name: string;
  kind: string;
  url: string;
  tagline: string;
  code: string;
  logo: string;
  instructions: string;
  grantLevel: string;
};

// Buka link IB/afiliasi di tab baru, lalu catat kliknya.
export function openPartner(p: Partner, user: User | null) {
  window.open(p.url, "_blank", "noopener,noreferrer");
  const body = JSON.stringify({ id: p.id });
  if (user) {
    apiFetch(user, "/api/member/partners", { method: "POST", body }).catch(() => {});
  } else {
    fetch("/api/member/partners", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    }).catch(() => {});
  }
}
