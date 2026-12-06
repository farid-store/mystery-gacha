import { adminDb } from "@/lib/firebase/admin";
import { FieldValue } from "firebase-admin/firestore";
import { requireUser, handleError } from "@/lib/auth/server";
import { failIf, type TxResult } from "@/lib/server/challenges";
import { readJson, str, bad } from "@/lib/validate";

export const dynamic = "force-dynamic";

// Dipanggil setelah animasi reveal selesai: menandai sesi "opened".
export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const b = await readJson(req);
    const sessionId = str(b.sessionId, 200, "sessionId");
    if (sessionId.includes("/")) bad("sessionId tidak valid.");

    const db = adminDb();
    const res = await db.runTransaction(async (tx): Promise<TxResult> => {
      const sRef = db.collection("gachaSessions").doc(sessionId);
      const uRef = db.collection("users").doc(user.uid);
      const [s, u] = await Promise.all([tx.get(sRef), tx.get(uRef)]);

      if (!s.exists || s.data()?.userId !== user.uid) return { error: "Sesi tidak ditemukan.", code: 404 };
      if (s.data()?.status === "opened") return { ok: true };

      const now = new Date().toISOString();
      tx.update(sRef, { status: "opened", openedAt: now });
      if (u.exists && u.data()?.pendingSessionId === sessionId) {
        tx.update(uRef, { pendingSessionId: FieldValue.delete(), updatedAt: now });
      }
      return { ok: true };
    });

    failIf(res);
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
