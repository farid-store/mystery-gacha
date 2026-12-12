// Mode pratinjau untuk admin: melihat dan menguji situs seolah-olah sebagai level tertentu.
// Server hanya memakai cookie ini untuk akun admin (lihat route /t/[name]).
export type ViewAs = "" | "member" | "verified" | "vip";

const NAME = "gb_viewas";

export function getViewAs(): ViewAs {
  if (typeof document === "undefined") return "";
  const part = document.cookie
    .split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(NAME + "="));
  const v = part ? part.slice(NAME.length + 1) : "";
  return v === "member" || v === "verified" || v === "vip" ? v : "";
}

export function setViewAs(v: ViewAs) {
  document.cookie = v
    ? `${NAME}=${v}; Path=/; Max-Age=86400; SameSite=Lax`
    : `${NAME}=; Path=/; Max-Age=0; SameSite=Lax`;
}
