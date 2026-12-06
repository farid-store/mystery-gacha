import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import type { PoolEntry } from "@/lib/server/gacha";
import { ownedCounts, progressOf } from "@/lib/server/rewards";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const db = adminDb();

    const snap = await db.collection("redemptions").where("status", "==", "active").limit(100).get();
    const owned = await ownedCounts(user.uid);

    const pkgIds = [...new Set(snap.docs.map((d) => d.data().packageId as string))];
    const pools = new Map<string, PoolEntry[]>();
    if (pkgIds.length > 0) {
      const docs = await db.getAll(...pkgIds.map((id) => db.collection("gachaPackages").doc(id)));
      for (const p of docs) if (p.exists) pools.set(p.id, (p.data()!.pool ?? []) as PoolEntry[]);
    }

    const cs = await db.collection("redemptionClaims").where("userId", "==", user.uid).limit(200).get();
    const claims = new Map(cs.docs.map((d) => [d.data().redemptionId as string, d.data()]));

    const items = snap.docs
      .map((d) => {
        const x = d.data();
        const c = claims.get(d.id);
        return {
          id: d.id,
          title: x.title as string,
          description: (x.description as string) ?? "",
          rewardLabel: (x.rewardLabel as string) ?? "",
          type: x.type as string,
          packageName: x.packageName as string,
          entryTitle: (x.entryTitle as string | null) ?? null,
          entryRarity: (x.entryRarity as string | null) ?? null,
          progress: progressOf(
            { type: x.type, packageId: x.packageId, entryId: x.entryId, count: x.count },
            owned,
            pools.get(x.packageId as string)
          ),
          // Isi hadiah hanya dikirim ke pemilik klaim
          claimed: c
            ? {
                claimedAt: c.claimedAt as string,
                rewardType: (c.rewardType as string) ?? null,
                payload: (c.payload as string) ?? null,
                instructions: (c.instructions as string) ?? "",
              }
            : null,
          createdAt: (x.createdAt as string) ?? "",
        };
      })
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    return Response.json({ items });
  } catch (e) {
    return handleError(e);
  }
}
