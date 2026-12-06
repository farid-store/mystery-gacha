import { adminDb } from "@/lib/firebase/admin";
import { handleError } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snap = await adminDb()
      .collection("events")
      .where("status", "in", ["scheduled", "active", "ended"])
      .limit(100)
      .get();

    const items = snap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          title: x.title,
          description: x.description,
          status: x.status,
          startAt: x.startAt ?? null,
          endAt: x.endAt ?? null,
          link: x.link ?? null,
        };
      })
      .sort((a, b) => String(b.startAt ?? "").localeCompare(String(a.startAt ?? "")));

    return Response.json({ items });
  } catch (e) {
    return handleError(e);
  }
}
