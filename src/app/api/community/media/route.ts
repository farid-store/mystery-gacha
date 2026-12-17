import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { getPrivateObject } from "@/lib/server/pdf-storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const key = new URL(req.url).searchParams.get("key") ?? "";
    if (!/^community\/[A-Za-z0-9_-]+\/[A-Za-z0-9-]+\.(jpg|png|webp)$/.test(key)) return new Response("Media tidak valid.", { status: 400 });
    const db = adminDb();
    const posts = await db.collection("communityPosts").where("imageKeys", "array-contains", key).limit(1).get();
    if (posts.empty || posts.docs[0].data().status !== "active") return new Response("Media tidak ditemukan.", { status: 404 });
    const post = posts.docs[0].data();
    const profile = (await db.collection("communityProfiles").doc(String(post.authorUid)).get()).data() ?? {};
    if (post.authorUid !== user.uid && profile.visibility === "private") { const follow = await db.collection("communityFollows").doc(user.uid + "_" + String(post.authorUid)).get(); if (follow.data()?.status !== "active") return new Response("Akses media ditolak.", { status: 403 }); }
    const object = await getPrivateObject(key);
    if (!object.Body) return new Response("Media tidak ditemukan.", { status: 404 });
    const type = object.ContentType && ["image/jpeg", "image/png", "image/webp"].includes(object.ContentType) ? object.ContentType : "application/octet-stream";
    return new Response(object.Body.transformToWebStream(), { headers: {
      "Content-Type": type,
      "Content-Length": String(object.ContentLength ?? ""),
      "Content-Disposition": "inline",
      "Cache-Control": "private, max-age=60",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    }});
  } catch (e) { return handleError(e); }
}
