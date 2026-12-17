import { adminDb, adminAuth } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { readJson, str, int, bad } from "@/lib/validate";
import { INITIAL_CREDITS } from "@/lib/gacha-constants";
import { notifyUser } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";

// Beri kredit virtual: { email, amount }
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const b = await readJson(req);
    const email = str(b.email, 200, "Email").toLowerCase();
    const amount = int(b.amount, 1, 100000, "Jumlah");

    let uid: string;
    try {
      uid = (await adminAuth().getUserByEmail(email)).uid;
    } catch {
      return bad("Email belum terdaftar. Pengguna harus login sekali dulu.");
    }

    const db = adminDb();
    const uRef = db.collection("users").doc(uid);
    const balance = await db.runTransaction(async (tx) => {
      const u = await tx.get(uRef);
      const cur = typeof u.data()?.credits === "number" ? (u.data()!.credits as number) : INITIAL_CREDITS;
      const next = cur + amount;
      tx.set(uRef, { credits: next, email, updatedAt: new Date().toISOString() }, { merge: true });
      return next;
    });

    await notifyUser({ userId: uid, title: "Kredit Gacha ditambahkan", body: `${amount} kredit telah ditambahkan ke saldo akun Anda.`, category: "rewards_gacha", deepLink: "/gacha" });
    await db.collection("adminLogs").add({
      actorUid: admin.uid,
      action: `credits.grant:${amount}`,
      targetType: "user",
      targetId: uid,
      createdAt: new Date().toISOString(),
    });
    return Response.json({ ok: true, balance });
  } catch (e) {
    return handleError(e);
  }
}
