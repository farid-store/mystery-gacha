import { createHash } from "crypto";
import { adminAuth } from "@/lib/firebase/admin";
import { requireSupportStaff } from "@/lib/auth/server";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export async function authorizeLiveChat(req: Request, chat: Record<string, unknown>) {
  try { const admin = await requireSupportStaff(req); return { uid: admin.uid, kind: "admin" as const }; } catch {}
  const header = req.headers.get("authorization") ?? "";
  if (header.startsWith("Bearer ")) {
    try { const user = await adminAuth().verifyIdToken(header.slice(7)); if (chat.userId === user.uid) return { uid: user.uid, kind: "member" as const }; } catch {}
  }
  const token = req.headers.get("x-chat-access-token") ?? "";
  if (token && typeof chat.guestTokenHash === "string" && chat.guestTokenHash === hash(token)) return { uid: null, kind: "guest" as const };
  return null;
}