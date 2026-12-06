import "server-only";
import { adminAuth } from "@/lib/firebase/admin";

export async function requireUser(req: Request) {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) throw new Response("Unauthorized", { status: 401 });
  try {
    return await adminAuth().verifyIdToken(token);
  } catch {
    throw new Response("Unauthorized", { status: 401 });
  }
}

export function isSuperAdmin(user: { email?: string; email_verified?: boolean }) {
  const list = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return !!user.email && user.email_verified === true && list.includes(user.email.toLowerCase());
}

export async function requireAdmin(req: Request) {
  const user = await requireUser(req);
  if (!isSuperAdmin(user)) throw new Response("Forbidden", { status: 403 });
  return user;
}

export function handleError(e: unknown) {
  if (e instanceof Response) return e;
  console.error(e);
  return new Response("Internal Server Error", { status: 500 });
}
