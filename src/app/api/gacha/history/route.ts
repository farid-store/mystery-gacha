import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const snap = await adminDb()
      .collection("gachaSessions")
      .where("userId", "==", user.uid)
      .limit(300)
      .get();

    const items = snap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          packageName: x.packageName,
          cost: x.cost,
          reward: x.reward,
          status: x.status,
          createdAt: x.createdAt,
        };
      })
      .filter((i) => i.status === "opened")
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    return Response.json({ items });
  } catch (e) {
    return handleError(e);
  }
}
