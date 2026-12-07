import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { sessionOut } from "@/lib/server/gacha";
import { INITIAL_CREDITS } from "@/lib/gacha-constants";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const db = adminDb();
    const uRef = db.collection("users").doc(user.uid);

    // Buat akun kredit sekali saja (aman terhadap request ganda)
    const udata = await db.runTransaction(async (tx) => {
      const u = await tx.get(uRef);
      if (u.exists && typeof u.data()?.credits === "number") return u.data()!;
      const fresh = {
        email: user.email ?? null,
        credits: INITIAL_CREDITS,
        createdAt: new Date().toISOString(),
      };
      tx.set(uRef, fresh, { merge: true });
      return { ...(u.data() ?? {}), ...fresh };
    });

    let pending = null;
    if (udata.pendingSessionId) {
      const s = await db.collection("gachaSessions").doc(udata.pendingSessionId as string).get();
      if (s.exists && s.data()?.status === "pending") pending = sessionOut(s.id, s.data()!);
    }

    return Response.json({
      credits: udata.credits as number,
      pending,
      pity: (udata.pity ?? {}) as Record<string, number>,
    });
  } catch (e) {
    return handleError(e);
  }
}
