import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { effectiveLevel } from "@/lib/server/members";
import { LEVELS } from "@/lib/brand";
import { readJson, str, oneOf, int, bad } from "@/lib/validate";
import { notifyUser } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";

const KEYS = LEVELS.map((l) => l.key);

// Cari member: ?q=email (awalan). Tanpa q = 30 pendaftar terbaru.
export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const q = (new URL(req.url).searchParams.get("q") ?? "").trim().toLowerCase();
    const col = adminDb().collection("users");
    const snap = q
      ? await col.where("emailLower", ">=", q).where("emailLower", "<=", q + "\uf8ff").limit(30).get()
      : await col.orderBy("createdAt", "desc").limit(30).get();

    const items = snap.docs.map((d) => {
      const x = d.data();
      return {
        uid: d.id,
        email: (x.email as string) ?? null,
        name: (x.displayName as string) ?? null,
        level: (x.level as string) ?? "member",
        effective: effectiveLevel(x),
        levelExpiresAt: (x.levelExpiresAt as string | null) ?? null,
        credits: typeof x.credits === "number" ? x.credits : 0,
        adminNote: (x.adminNote as string) ?? "",\n        isModerator: x.role === "moderator",
        createdAt: (x.createdAt as string) ?? "",
      };
    });
    return Response.json({ items });
  } catch (e) {
    return handleError(e);
  }
}

// { uid, level, days?, note? }
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const db = adminDb();
    const b = await readJson(req);
    const uid = str(b.uid, 128, "uid");
    if (uid.includes("/")) bad("uid tidak valid.");
    const level = oneOf(b.level, KEYS, "Level");
    const daysRaw = b.days;
    const days = daysRaw === undefined || daysRaw === null || daysRaw === "" ? 0 : int(daysRaw, 0, 3650, "Masa berlaku");
    const note = str(b.note, 300, "Catatan", false);

    const ref = db.collection("users").doc(uid);
    if (!(await ref.get()).exists) bad("Pengguna tidak ditemukan.");

    await ref.set(
      {
        level,
        levelExpiresAt: level !== "member" && days > 0 ? new Date(Date.now() + days * 86400000).toISOString() : null,
        levelSource: "admin",
        adminNote: note,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    await notifyUser({ userId: uid, title: level === "member" ? "Status Membership diperbarui" : "Membership / VIP diperbarui", body: level === "member" ? "Status membership akun Anda telah diperbarui." : `Status akun Anda sekarang ${level.toUpperCase()}${days > 0 ? ` dengan masa berlaku ${days} hari` : ""}.`, category: "membership_vip", deepLink: "/member" });
    if (level === "vip") await notifyUser({ userId: uid, title: "Akses PDF Module tersedia", body: "Akses PDF sesuai benefit membership Anda kini dapat dibuka.", category: "pdf_module", deepLink: "/pdf-module" });
    await db.collection("adminLogs").add({
      actorUid: admin.uid,
      action: `member.level:${level}:${days}`,
      targetType: "user",
      targetId: uid,
      createdAt: new Date().toISOString(),
    });
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
