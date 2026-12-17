import { FieldValue } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { requireAdmin, isSuperAdmin, handleError } from "@/lib/auth/server";
import { readJson, str } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const snap = await adminDb().collection("users").where("role", "==", "moderator").limit(200).get();
    const items = await Promise.all(snap.docs.map(async (doc) => {
      let email = typeof doc.data().email === "string" ? doc.data().email : null;
      let name = typeof doc.data().name === "string" ? doc.data().name : null;
      try { const auth = await adminAuth().getUser(doc.id); email = auth.email ?? email; name = auth.displayName ?? name; } catch {}
      return { uid: doc.id, email, name, role: "moderator" };
    }));
    return Response.json({ items });
  } catch (e) { return handleError(e); }
}

export async function POST(req: Request) {
  try {
    const actor = await requireAdmin(req);
    const body = await readJson(req);
    const uid = str(body.uid, 128, "UID");
    const enabled = body.enabled === true;
    const target = await adminAuth().getUser(uid);
    if (isSuperAdmin({ email: target.email, email_verified: target.emailVerified })) {
      return new Response("Akun super admin tidak dapat diubah menjadi moderator.", { status: 409 });
    }
    const ref = adminDb().collection("users").doc(uid);
    if (enabled) await ref.set({ role: "moderator", roleUpdatedAt: new Date().toISOString(), roleUpdatedBy: actor.uid }, { merge: true });
    else await ref.set({ role: FieldValue.delete(), roleUpdatedAt: new Date().toISOString(), roleUpdatedBy: actor.uid }, { merge: true });
    await adminDb().collection("adminLogs").add({
      actorUid: actor.uid, action: enabled ? "moderator.grant" : "moderator.revoke",
      targetType: "user", targetId: uid, createdAt: new Date().toISOString(),
    });
    return Response.json({ ok: true, uid, role: enabled ? "moderator" : "member" });
  } catch (e) { return handleError(e); }
}
