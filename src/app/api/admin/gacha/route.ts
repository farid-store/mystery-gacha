import { adminDb } from "@/lib/firebase/admin";
import { FieldValue } from "firebase-admin/firestore";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { failIf, type TxResult } from "@/lib/server/challenges";
import type { PoolEntry } from "@/lib/server/gacha";
import { readJson, str, oneOf, int, isoDate, bad } from "@/lib/validate";
import { RARITIES, PACKAGE_STATUSES, RARITY_RANK, DEFAULT_FOIL } from "@/lib/gacha-constants";

export const dynamic = "force-dynamic";

async function log(uid: string, action: string, targetId: string) {
  await adminDb().collection("adminLogs").add({
    actorUid: uid, action, targetType: "gachaPackage", targetId,
    createdAt: new Date().toISOString(),
  });
}

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const snap = await adminDb().collection("gachaPackages").limit(100).get();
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
    const b = await readJson(req);

    const raw = b.pool;
    if (!Array.isArray(raw) || raw.length < 1 || raw.length > 30) bad("Pool harus berisi 1 sampai 30 item.");

    const pool: PoolEntry[] = (raw as unknown[]).map((r, i) => {
      if (!r || typeof r !== "object") bad(`Item ${i + 1} tidak valid.`);
      const e = r as Record<string, unknown>;
      const stockRaw = e.stock;
      return {
        id: `p${i + 1}`,
        title: str(e.title, 60, `Item ${i + 1}: judul`),
        rarity: oneOf(e.rarity, RARITIES, `Item ${i + 1}: rarity`),
        weight: int(e.weight, 1, 1000000, `Item ${i + 1}: bobot`),
        stock:
          stockRaw === undefined || stockRaw === null || stockRaw === ""
            ? null
            : int(stockRaw, 0, 1000000, `Item ${i + 1}: stok`),
      };
    });

    // Warna foil
    const foilRaw = b.foil;
    let foil = DEFAULT_FOIL;
    if (foilRaw !== undefined && foilRaw !== null && foilRaw !== "") {
      if (typeof foilRaw !== "string" || !/^#[0-9a-fA-F]{6}$/.test(foilRaw)) bad("Warna foil tidak valid.");
      foil = foilRaw as string;
    }

    // Jadwal tayang
    const startAt = isoDate(b.startAt, "Waktu mulai");
    const endAt = isoDate(b.endAt, "Waktu berakhir");
    if (startAt && endAt && endAt <= startAt) bad("Waktu berakhir harus setelah waktu mulai.");

    // Garansi (pity)
    let pityRarity: (typeof RARITIES)[number] | null = null;
    let pityEvery: number | null = null;
    const pityRaw = b.pityEvery;
    if (pityRaw !== undefined && pityRaw !== null && pityRaw !== "") {
      const every = int(pityRaw, 2, 200, "Garansi setiap");
      const pr = oneOf(b.pityRarity, ["rare", "epic", "legendary"] as const, "Rarity garansi");
      if (!pool.some((e) => RARITY_RANK[e.rarity] >= RARITY_RANK[pr])) {
        bad("Pool tidak punya kartu dengan rarity garansi itu.");
      }
      pityEvery = every;
      pityRarity = pr;
    }

    const now = new Date().toISOString();
    const ref = await adminDb().collection("gachaPackages").add({
      name: str(b.name, 80, "Nama paket"),
      description: str(b.description, 500, "Deskripsi", false),
      cost: int(b.cost, 1, 100000, "Harga (kredit)"),
      status: oneOf(b.status, PACKAGE_STATUSES, "Status"),
      foil,
      startAt,
      endAt,
      pityRarity,
      pityEvery,
      pool,
      poolVersion: 1,
      createdBy: admin.uid,
      createdAt: now,
      updatedAt: now,
    });
    await log(admin.uid, "gacha.create", ref.id);
    return Response.json({ id: ref.id });
  } catch (e) {
    return handleError(e);
  }
}

// Ubah status: { id, status }  atau  restock: { id, restock: { entryId, amount } }
export async function PATCH(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const db = adminDb();
    const b = await readJson(req);
    const id = str(b.id, 100, "id");
    if (id.includes("/")) bad("id tidak valid.");
    const ref = db.collection("gachaPackages").doc(id);

    if (b.restock !== undefined) {
      if (!b.restock || typeof b.restock !== "object") bad("restock tidak valid.");
      const r = b.restock as Record<string, unknown>;
      const entryId = str(r.entryId, 20, "entryId");
      const amount = int(r.amount, 1, 1000000, "Jumlah");

      const res = await db.runTransaction(async (tx): Promise<TxResult> => {
        const snap = await tx.get(ref);
        if (!snap.exists) return { error: "Paket tidak ditemukan.", code: 404 };
        const pool = (snap.data()!.pool ?? []) as PoolEntry[];
        const idx = pool.findIndex((e) => e.id === entryId);
        if (idx < 0) return { error: "Item tidak ditemukan.", code: 404 };
        if (pool[idx].stock === null) return { error: "Stok item ini tidak terbatas.", code: 400 };
        const next = pool.map((e, i) => (i === idx ? { ...e, stock: (e.stock as number) + amount } : e));
        tx.update(ref, {
          pool: next,
          poolVersion: FieldValue.increment(1),
          updatedAt: new Date().toISOString(),
        });
        return { ok: true };
      });
      failIf(res);
      await log(admin.uid, `gacha.restock:${entryId}:${amount}`, id);
      return Response.json({ ok: true });
    }

    const status = oneOf(b.status, PACKAGE_STATUSES, "Status");
    if (!(await ref.get()).exists) bad("Paket tidak ditemukan.");
    await ref.update({ status, updatedAt: new Date().toISOString() });
    await log(admin.uid, `gacha.status:${status}`, id);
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
    await adminDb().collection("gachaPackages").doc(id).delete();
    await log(admin.uid, "gacha.delete", id);
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
