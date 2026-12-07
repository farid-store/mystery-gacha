import { adminDb } from "@/lib/firebase/admin";
import { FieldValue } from "firebase-admin/firestore";
import { handleError } from "@/lib/auth/server";
import { optionalUser } from "@/lib/server/challenges";
import { readJson, str, bad } from "@/lib/validate";

export const dynamic = "force-dynamic";

// Daftar partner aktif (publik)
export async function GET() {
  try {
    const snap = await adminDb().collection("partners").where("active", "==", true).limit(50).get();
    const items = snap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          name: x.name as string,
          kind: x.kind as string,
          url: x.url as string,
          tagline: (x.tagline as string) ?? "",
          code: (x.code as string) ?? "",
          logo: (x.logo as string) ?? "",
          instructions: (x.instructions as string) ?? "",
          grantLevel: (x.grantLevel as string) ?? "verified",
          createdAt: (x.createdAt as string) ?? "",
        };
      })
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return Response.json({ items });
  } catch (e) {
    return handleError(e);
  }
}

// Hitung klik link partner: { id }
export async function POST(req: Request) {
  try {
    const b = await readJson(req);
    const id = str(b.id, 100, "id");
    if (id.includes("/")) bad("id tidak valid.");
    const db = adminDb();
    const ref = db.collection("partners").doc(id);
    if (!(await ref.get()).exists) return Response.json({ ok: true });
    await ref.update({ clicks: FieldValue.increment(1) });

    const user = await optionalUser(req);
    if (user) {
      await db
        .collection("users")
        .doc(user.uid)
        .set({ lastPartnerClick: { id, at: new Date().toISOString() } }, { merge: true });
    }
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
