import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import type { PoolEntry } from "@/lib/server/gacha";
import { readJson, str, oneOf, int, bad } from "@/lib/validate";
import { notifyAllUsers } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";

const STATUSES = ["draft", "active", "archived"] as const;

async function log(uid: string, action: string, targetId: string) {
  await adminDb().collection("adminLogs").add({
    actorUid: uid, action, targetType: "redemption", targetId,
    createdAt: new Date().toISOString(),
  });
}

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const snap = await adminDb().collection("redemptions").limit(200).get();
    const items = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) =>
        String((b as { createdAt?: string }).createdAt ?? "").localeCompare(
          String((a as { createdAt?: string }).createdAt ?? "")
        )
      );
    return Response.json({ items });
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const db = adminDb();
    const b = await readJson(req);

    const type = oneOf(b.type, ["card", "set"] as const, "Jenis penukaran");
    const packageId = str(b.packageId, 100, "Paket");
    const rewardId = str(b.rewardId, 100, "Hadiah");
    if (packageId.includes("/") || rewardId.includes("/")) bad("ID tidak valid.");

    const [pkg, rew] = await Promise.all([
      db.collection("gachaPackages").doc(packageId).get(),
      db.collection("rewardSecrets").doc(rewardId).get(),
    ]);
    if (!pkg.exists) bad("Paket tidak ditemukan.");
    if (!rew.exists) bad("Hadiah tidak ditemukan.");
    const pool = (pkg.data()!.pool ?? []) as PoolEntry[];

    let entryId: string | null = null;
    let count: number | null = null;
    let entryTitle: string | null = null;
    let entryRarity: string | null = null;
    if (type === "card") {
      entryId = str(b.entryId, 20, "Kartu");
      const e = pool.find((x) => x.id === entryId);
      if (!e) bad("Kartu tidak ditemukan di paket itu.");
      count = int(b.count ?? 1, 1, 100, "Jumlah kartu");
      entryTitle = e!.title;
      entryRarity = e!.rarity;
    }

    const now = new Date().toISOString();
    const ref = await db.collection("redemptions").add({
      title: str(b.title, 100, "Judul"),
      description: str(b.description, 500, "Deskripsi", false),
      rewardLabel: str(b.rewardLabel, 100, "Label hadiah", false),
      type,
      packageId,
      packageName: pkg.data()!.name,
      entryId,
      entryTitle,
      entryRarity,
      count,
      rewardId,
      status: oneOf(b.status, STATUSES, "Status"),
      claimedCount: 0,
      createdBy: admin.uid,
      createdAt: now,
    });
    await log(admin.uid, "redemption.create", ref.id);
    if (b.status === "active") await notifyAllUsers({ title: "Reward baru tersedia", body: `Reward "${String(b.title)}" kini tersedia untuk diklaim jika persyaratan terpenuhi.`, category: "reward_updates", deepLink: "/rewards" });
    return Response.json({ id: ref.id });
  } catch (e) {
    return handleError(e);
  }
}

// { id, status }
export async function PATCH(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const b = await readJson(req);
    const id = str(b.id, 100, "id");
    if (id.includes("/")) bad("id tidak valid.");
    const status = oneOf(b.status, STATUSES, "Status");
    const ref = adminDb().collection("redemptions").doc(id);
    const before = await ref.get();
    if (!before.exists) bad("Penukaran tidak ditemukan.");
    await ref.update({ status });
    await log(admin.uid, `redemption.status:${status}`, id);
    if (status === "active" && before.data()?.status !== "active") await notifyAllUsers({ title: "Reward baru tersedia", body: `Reward "${String(before.data()?.title ?? "")}" kini tersedia untuk diklaim jika persyaratan terpenuhi.`, category: "reward_updates", deepLink: "/rewards" });
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}

export async function DELETE(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!id || id.includes("/")) bad("id tidak valid.");
    const ref = adminDb().collection("redemptions").doc(id);
    const snap = await ref.get();
    if (!snap.exists) bad("Penukaran tidak ditemukan.");
    if ((snap.data()!.claimedCount ?? 0) > 0) bad("Sudah ada yang menukar. Arsipkan saja.");
    await ref.delete();
    await log(admin.uid, "redemption.delete", id);
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
