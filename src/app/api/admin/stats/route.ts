import { adminDb } from "@/lib/firebase/admin";
import type { Query } from "firebase-admin/firestore";
import { requireAdmin, handleError } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

async function count(q: Query) {
  return (await q.count().get()).data().count;
}

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const db = adminDb();
    const [users, pulls, pending, activeChallenges, activePackages, activeEvents, claims] =
      await Promise.all([
        count(db.collection("users")),
        count(db.collection("gachaSessions")),
        count(db.collection("challengeSubmissions").where("status", "==", "pending")),
        count(db.collection("challenges").where("status", "==", "active")),
        count(db.collection("gachaPackages").where("status", "==", "active")),
        count(db.collection("events").where("status", "==", "active")),
        count(db.collection("challengeClaims")),
      ]);
    return Response.json({ users, pulls, pending, activeChallenges, activePackages, activeEvents, claims });
  } catch (e) {
    return handleError(e);
  }
}
