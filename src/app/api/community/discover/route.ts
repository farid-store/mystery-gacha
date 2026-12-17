import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const term = (new URL(req.url).searchParams.get("q") ?? "").trim().toLowerCase().replace(/^@/, "");
    if (term.length < 2 || term.length > 24 || !/^[a-z0-9_]+$/.test(term)) return Response.json({ items: [] });
    const db = adminDb();
    const snap = await db.collection("communityProfiles").orderBy("username").startAt(term).endAt(term + "\uf8ff").limit(25).get();
    const items = await Promise.all(snap.docs.filter(d => d.id !== user.uid && d.data().visibility !== "private").map(async d => {
      const p = d.data(), follow = await db.collection("communityFollows").doc(user.uid + "_" + d.id).get();
      return { uid: d.id, nickname: p.nickname ?? "Member", username: p.username ?? "", bio: p.bio ?? "", followStatus: follow.data()?.status ?? "none" };
    }));
    return Response.json({ items });
  } catch (e) { return handleError(e); }
}
