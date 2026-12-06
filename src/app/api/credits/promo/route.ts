import { adminDb } from "@/lib/firebase/admin";
import { FieldValue } from "firebase-admin/firestore";
import { requireUser, handleError } from "@/lib/auth/server";
import { creditsOf } from "@/lib/server/rewards";
import { readJson, str } from "@/lib/validate";
import { wibDay } from "@/lib/economy";

export const dynamic = "force-dynamic";

type R = { error?: string; code?: number; credits?: number; balance?: number };

export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const b = await readJson(req);
    const code = str(b.code, 40, "Kode").toUpperCase();
    if (!/^[A-Z0-9_-]{3,32}$/.test(code)) return new Response("Kode tidak valid.", { status: 400 });

    const db = adminDb();
    const today = wibDay();

    const res = await db.runTransaction(async (tx): Promise<R> => {
      const uRef = db.collection("users").doc(user.uid);
      const pRef = db.collection("promoCodes").doc(code);
      const rRef = db.collection("promoRedemptions").doc(`${user.uid}_${code}`);
      const [u, p, r] = await Promise.all([tx.get(uRef), tx.get(pRef), tx.get(rRef)]);

      const ud = u.data() ?? {};
      const fails = ud.promoFailDay === today ? ((ud.promoFails as number) ?? 0) : 0;
      if (fails >= 8) return { error: "Terlalu banyak percobaan. Coba lagi besok.", code: 429 };

      const now = new Date().toISOString();
      const fail = (msg: string): R => {
        tx.set(uRef, { promoFailDay: today, promoFails: fails + 1 }, { merge: true });
        return { error: msg, code: 400 };
      };

      if (r.exists) return { error: "Kode ini sudah pernah kamu pakai.", code: 409 };
      if (!p.exists || p.data()!.active !== true) return fail("Kode tidak ditemukan atau tidak aktif.");
      const pd = p.data()!;
      if (pd.expiresAt && now > (pd.expiresAt as string)) return fail("Kode sudah kedaluwarsa.");
      if ((pd.maxUses as number) > 0 && ((pd.used as number) ?? 0) >= (pd.maxUses as number)) {
        return fail("Kuota kode sudah habis.");
      }

      const credits = pd.credits as number;
      const balance = creditsOf(u.data()) + credits;

      tx.update(pRef, { used: FieldValue.increment(1) });
      tx.set(rRef, { userId: user.uid, code, credits, redeemedAt: now });
      tx.set(
        uRef,
        { credits: balance, updatedAt: now, ...(u.exists ? {} : { createdAt: now }) },
        { merge: true }
      );
      return { credits, balance };
    });

    if (res.error) return new Response(res.error, { status: res.code ?? 400 });
    return Response.json({ credits: res.credits, balance: res.balance });
  } catch (e) {
    return handleError(e);
  }
}
