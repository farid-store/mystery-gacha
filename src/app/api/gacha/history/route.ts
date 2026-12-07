import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

type Rw = { id: string; title: string; rarity: string };

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const snap = await adminDb()
      .collection("gachaSessions")
      .where("userId", "==", user.uid)
      .limit(300)
      .get();

    // Satu sesi 10x dipecah menjadi 10 baris kartu.
    const items = snap.docs
      .flatMap((d) => {
        const x = d.data();
        if (x.status !== "opened") return [];
        const rs = (x.rewards ?? (x.reward ? [x.reward] : [])) as Rw[];
        const n = Math.max(rs.length, 1);
        return rs.map((r, i) => ({
          id: `${d.id}:${i}`,
          packageName: x.packageName as string,
          cost: Math.round(((x.cost as number) ?? 0) / n),
          reward: r,
          status: "opened",
          createdAt: x.createdAt as string,
        }));
      })
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    return Response.json({ items });
  } catch (e) {
    return handleError(e);
  }
}
