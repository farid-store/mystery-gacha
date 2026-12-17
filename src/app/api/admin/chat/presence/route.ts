import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const cutoff = Date.now() - 45000;
    const snap = await adminDb().collection("chatPresence").get();
    const admins = snap.docs.map((d) => ({ uid: d.id, name: d.data().name ?? "Admin", lastSeenAt: d.data().lastSeenAt }))
      .filter((x) => typeof x.lastSeenAt === "string" && new Date(x.lastSeenAt).getTime() >= cutoff);
    return Response.json({ online: admins.length > 0, admins });
  } catch (e) { return handleError(e); }
}
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const now = new Date().toISOString();
    await adminDb().collection("chatPresence").doc(admin.uid).set({ uid: admin.uid, name: admin.email ?? "Admin", lastSeenAt: now }, { merge: true });
    return Response.json({ ok: true, lastSeenAt: now });
  } catch (e) { return handleError(e); }
}