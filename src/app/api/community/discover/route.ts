import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const term = (new URL(req.url).searchParams.get("q") ?? "").trim().replace(/^@/, "").toLocaleLowerCase("id-ID");
    if (term.length < 2 || term.length > 40) return Response.json({ items: [] });

    const db = adminDb();
    // Search both display name (nickname) and username. A bounded scan avoids
    // requiring a new composite index and supports older profiles without
    // precomputed lowercase search fields.
    const snap = await db.collection("communityProfiles").limit(500).get();
    const matches = snap.docs
      .filter(d => d.id !== user.uid && d.data().visibility !== "private")
      .map(d => ({ doc:d, data:d.data() }))
      .filter(({data}) => {
        const nickname = String(data.nickname ?? "").toLocaleLowerCase("id-ID");
        const username = String(data.username ?? "").toLocaleLowerCase("id-ID");
        return nickname.includes(term) || username.includes(term);
      })
      .slice(0, 25);

    const items = await Promise.all(matches.map(async ({doc:d,data:p}) => {
      const follow = await db.collection("communityFollows").doc(user.uid + "_" + d.id).get();
      return { uid:d.id, nickname:p.nickname ?? "Member", username:p.username ?? "", bio:p.bio ?? "", followStatus:follow.data()?.status ?? "none" };
    }));
    return Response.json({ items, scanned: snap.size, hasMore: snap.size === 500 });
  } catch (e) { return handleError(e); }
}
