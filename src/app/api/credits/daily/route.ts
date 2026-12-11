import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { creditsOf } from "@/lib/server/rewards";
import { effectiveLevel } from "@/lib/server/members";
import { DAILY_REWARDS, CHECKIN_MULT, wibDay } from "@/lib/economy";

export const dynamic = "force-dynamic";

type Ck = { lastDay?: string; streak?: number };

function stateOf(ck: Ck) {
  const today = wibDay();
  const yesterday = wibDay(Date.now() - 86400000);
  const alive = ck.lastDay === today || ck.lastDay === yesterday;
  return { today, yesterday, streak: alive ? (ck.streak ?? 0) : 0, claimedToday: ck.lastDay === today };
}

const scaled = (base: number, mult: number) => Math.round(base * mult);

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const u = await adminDb().collection("users").doc(user.uid).get();
    const s = stateOf((u.data()?.checkin ?? {}) as Ck);
    const mult = CHECKIN_MULT[effectiveLevel(u.data())];
    const rewards = DAILY_REWARDS.map((r) => scaled(r, mult));
    return Response.json({
      claimedToday: s.claimedToday,
      streak: s.streak,
      multiplier: mult,
      rewards,
      nextReward: rewards[s.streak % rewards.length],
    });
  } catch (e) {
    return handleError(e);
  }
}

type R = { error?: string; code?: number; reward?: number; streak?: number; balance?: number };

export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const db = adminDb();
    const uRef = db.collection("users").doc(user.uid);

    const res = await db.runTransaction(async (tx): Promise<R> => {
      const u = await tx.get(uRef);
      const ck = (u.data()?.checkin ?? {}) as Ck;
      const s = stateOf(ck);
      if (s.claimedToday) return { error: "Kamu sudah check-in hari ini.", code: 409 };

      const streak = (ck.lastDay === s.yesterday ? (ck.streak ?? 0) : 0) + 1;
      const base = DAILY_REWARDS[(streak - 1) % DAILY_REWARDS.length];
      const reward = scaled(base, CHECKIN_MULT[effectiveLevel(u.data())]);
      const balance = creditsOf(u.data()) + reward;
      const now = new Date().toISOString();

      tx.set(
        uRef,
        {
          credits: balance,
          checkin: { lastDay: s.today, streak },
          updatedAt: now,
          ...(u.exists ? {} : { createdAt: now }),
        },
        { merge: true }
      );
      return { reward, streak, balance };
    });

    if (res.error) return new Response(res.error, { status: res.code ?? 400 });
    return Response.json({ reward: res.reward, streak: res.streak, balance: res.balance });
  } catch (e) {
    return handleError(e);
  }
}
