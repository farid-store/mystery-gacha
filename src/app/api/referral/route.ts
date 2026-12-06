import { randomInt } from "node:crypto";
import { adminDb } from "@/lib/firebase/admin";
import { FieldValue } from "firebase-admin/firestore";
import { requireUser, handleError } from "@/lib/auth/server";
import { creditsOf } from "@/lib/server/rewards";
import { readJson, str } from "@/lib/validate";
import { REFERRAL_BONUS, REFERRAL_MAX, REFERRAL_WINDOW_DAYS } from "@/lib/economy";

export const dynamic = "force-dynamic";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function genCode() {
  let s = "";
  for (let i = 0; i < 7; i++) s += ALPHABET[randomInt(0, ALPHABET.length)];
  return s;
}

function withinWindow(createdAt: unknown) {
  if (typeof createdAt !== "string") return true; // akun baru dibuat
  return Date.now() - new Date(createdAt).getTime() <= REFERRAL_WINDOW_DAYS * 86400000;
}

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const db = adminDb();
    const uRef = db.collection("users").doc(user.uid);

    let code: string | null = null;
    for (let i = 0; i < 6 && !code; i++) {
      code = await db.runTransaction(async (tx): Promise<string | null> => {
        const u = await tx.get(uRef);
        const existing = u.data()?.referralCode as string | undefined;
        if (existing) return existing;
        const cand = genCode();
        const cRef = db.collection("referralCodes").doc(cand);
        if ((await tx.get(cRef)).exists) return null;
        tx.set(cRef, { uid: user.uid });
        tx.set(
          uRef,
          { referralCode: cand, ...(u.exists ? {} : { createdAt: new Date().toISOString() }) },
          { merge: true }
        );
        return cand;
      });
    }
    if (!code) return new Response("Gagal membuat kode referral.", { status: 500 });

    const ud = (await uRef.get()).data() ?? {};
    return Response.json({
      code,
      count: (ud.referralCount as number) ?? 0,
      canApply: !ud.referredBy && withinWindow(ud.createdAt),
      bonus: REFERRAL_BONUS,
      windowDays: REFERRAL_WINDOW_DAYS,
      max: REFERRAL_MAX,
    });
  } catch (e) {
    return handleError(e);
  }
}

type R = { error?: string; code?: number; bonus?: number };

// Pakai kode teman: { code }
export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const b = await readJson(req);
    const code = str(b.code, 20, "Kode").toUpperCase();
    if (!/^[A-Z0-9]{4,12}$/.test(code)) return new Response("Kode tidak valid.", { status: 400 });

    const db = adminDb();
    const res = await db.runTransaction(async (tx): Promise<R> => {
      const aRef = db.collection("users").doc(user.uid);
      const cRef = db.collection("referralCodes").doc(code);
      const [a, c] = await Promise.all([tx.get(aRef), tx.get(cRef)]);

      if (a.data()?.referredBy) return { error: "Kamu sudah pernah memakai kode teman.", code: 409 };
      if (!withinWindow(a.data()?.createdAt)) {
        return { error: `Kode teman hanya bisa dipakai dalam ${REFERRAL_WINDOW_DAYS} hari pertama.`, code: 400 };
      }
      if (!c.exists) return { error: "Kode teman tidak ditemukan.", code: 404 };
      const refUid = c.data()!.uid as string;
      if (refUid === user.uid) return { error: "Tidak bisa memakai kode sendiri.", code: 400 };

      const rRef = db.collection("users").doc(refUid);
      const r = await tx.get(rRef); // read sebelum write
      if (((r.data()?.referralCount as number) ?? 0) >= REFERRAL_MAX) {
        return { error: "Kode teman ini sudah mencapai batas.", code: 409 };
      }

      const now = new Date().toISOString();
      tx.set(
        aRef,
        {
          credits: creditsOf(a.data()) + REFERRAL_BONUS,
          referredBy: refUid,
          updatedAt: now,
          ...(a.exists ? {} : { createdAt: now }),
        },
        { merge: true }
      );
      tx.set(
        rRef,
        {
          credits: creditsOf(r.data()) + REFERRAL_BONUS,
          referralCount: FieldValue.increment(1),
          updatedAt: now,
        },
        { merge: true }
      );
      tx.set(db.collection("notifications").doc(), {
        audience: "user",
        userId: refUid,
        category: "reward_updates",
        title: "Temanmu bergabung! 🎉",
        body: `Kamu mendapat +${REFERRAL_BONUS} kredit dari kode referralmu.`,
        deepLink: "/rewards",
        createdAt: now,
      });
      return { bonus: REFERRAL_BONUS };
    });

    if (res.error) return new Response(res.error, { status: res.code ?? 400 });
    return Response.json({ bonus: res.bonus });
  } catch (e) {
    return handleError(e);
  }
}
