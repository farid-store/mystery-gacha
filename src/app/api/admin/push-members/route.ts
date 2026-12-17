import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const status = url.searchParams.get("status") ?? "all";
    const snap = await adminDb().collection("users").orderBy("__name__").limit(1000).get();
    const items = snap.docs.map((doc) => {
      const d = doc.data();
      const tokens = Array.isArray(d.fcmTokens) ? d.fcmTokens.filter((v): v is string => typeof v === "string" && !!v.trim()) : [];
      const active = d.pushEnabled === true && tokens.length > 0;
      return {
        uid: doc.id,
        name: typeof d.name === "string" ? d.name : null,
        email: typeof d.email === "string" ? d.email : null,
        level: typeof d.level === "string" ? d.level : "member",
        pushEnabled: active,
        tokenCount: tokens.length,
        updatedAt: typeof d.pushUpdatedAt === "string" ? d.pushUpdatedAt : null,
      };
    }).filter((x) => {
      const matches = !q || x.uid.toLowerCase().includes(q) || (x.email ?? "").toLowerCase().includes(q) || (x.name ?? "").toLowerCase().includes(q);
      return matches && (status === "all" || (status === "active" ? x.pushEnabled : !x.pushEnabled));
    });
    const all = snap.docs.map((doc) => {
      const d = doc.data(), tokens = Array.isArray(d.fcmTokens) ? d.fcmTokens.filter((v) => typeof v === "string" && !!v.trim()) : [];
      return d.pushEnabled === true && tokens.length > 0;
    });
    return Response.json({
      items,
      summary: { total: snap.size, active: all.filter(Boolean).length, inactive: all.filter((v) => !v).length },
      truncated: snap.size === 1000,
      scannedAt: new Date().toISOString(),
    });
  } catch (e) { return handleError(e); }
}
