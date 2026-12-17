import { adminDb } from "@/lib/firebase/admin";
import { requireSupportStaff, handleError } from "@/lib/auth/server";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const cutoff = Date.now() - 45000;
    const snap = await adminDb().collection("chatPresence").get();
    const online = snap.docs.some((d) => typeof d.data().lastSeenAt === "string" && new Date(d.data().lastSeenAt).getTime() >= cutoff);
    return Response.json({ online });
  } catch (e) { return handleError(e); }
}
export async function POST(req: Request) {
  try {
    const admin = await requireSupportStaff(req);
    const now = new Date().toISOString();
    await adminDb().collection("chatPresence").doc(admin.uid).set({ uid: admin.uid, name: (admin as { name?: string }).name ?? admin.email ?? "Moderator", lastSeenAt: now }, { merge: true });
    return Response.json({ ok: true, lastSeenAt: now });
  } catch (e) { return handleError(e); }
}