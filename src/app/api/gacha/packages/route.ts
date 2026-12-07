import { adminDb } from "@/lib/firebase/admin";
import { handleError } from "@/lib/auth/server";
import { ratesOf, type PoolEntry } from "@/lib/server/gacha";
import { DEFAULT_FOIL } from "@/lib/gacha-constants";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snap = await adminDb()
      .collection("gachaPackages")
      .where("status", "==", "active")
      .limit(50)
      .get();

    const nowIso = new Date().toISOString();

    const items = snap.docs
      .filter((d) => {
        const end = d.data().endAt as string | null | undefined;
        return !end || end >= nowIso; // paket yang sudah berakhir disembunyikan
      })
      .map((d) => {
        const x = d.data();
        const pool = (x.pool ?? []) as PoolEntry[];
        return {
          id: d.id,
          name: x.name as string,
          description: (x.description as string) ?? "",
          cost: x.cost as number,
          foil: (x.foil as string) ?? DEFAULT_FOIL,
          startAt: (x.startAt as string | null) ?? null,
          endAt: (x.endAt as string | null) ?? null,
          pity: x.pityRarity && x.pityEvery ? { rarity: x.pityRarity as string, every: x.pityEvery as number } : null,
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
