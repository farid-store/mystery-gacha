import { adminDb } from "@/lib/firebase/admin";
import { handleError } from "@/lib/auth/server";
import { ratesOf, type PoolEntry } from "@/lib/server/gacha";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snap = await adminDb()
      .collection("gachaPackages")
      .where("status", "==", "active")
      .limit(50)
      .get();

    const items = snap.docs
      .map((d) => {
        const x = d.data();
        const pool = (x.pool ?? []) as PoolEntry[];
        return {
          id: d.id,
          name: x.name as string,
          description: (x.description as string) ?? "",
          cost: x.cost as number,
          rates: ratesOf(pool),
          items: pool.map((e) => ({
            title: e.title,
            rarity: e.rarity,
            soldOut: e.stock !== null && e.stock <= 0,
          })),
          createdAt: (x.createdAt as string) ?? "",
        };
      })
      .sort((a, b) => a.cost - b.cost);

    return Response.json({ items });
  } catch (e) {
    return handleError(e);
  }
}
