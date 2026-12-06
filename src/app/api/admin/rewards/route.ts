import { adminDb } from "@/lib/firebase/admin";
import { FieldValue } from "firebase-admin/firestore";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { failIf, type TxResult } from "@/lib/server/challenges";
import { readJson, str, oneOf, int, httpsUrl, bad } from "@/lib/validate";

export const dynamic = "force-dynamic";

const TYPES = ["url", "code", "text", "image", "credits"] as const;
type RType = (typeof TYPES)[number];

async function log(uid: string, action: string, targetId: string) {
  await adminDb().collection("adminLogs").add({
    actorUid: uid, action, targetType: "reward", targetId,
    createdAt: new Date().toISOString(),
  });
}

function payloadOf(type: RType, v: unknown, field: string): string {
  if (typeof v !== "string" || !v.trim()) return bad(`${field} wajib diisi.`);
  const s = v.trim();
  switch (type) {
    case "url": {
      const u = httpsUrl(s, field);
      return u ?? bad(`${field} tidak valid.`);
    }
    case "image":
      if (s.length > 300000 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s)) {
        return bad(`${field}: gambar tidak valid atau terlalu besar.`);
      }
      return s;
    case "credits":
      return String(int(s, 1, 100000, field));
    default:
      if (s.length > 2000) return bad(`${field} maksimal 2000 karakter.`);
      return s;
  }
}

function itemsOf(type: RType, raw: unknown): string[] {
  if (!Array.isArray(raw) || raw.length < 1) bad("Tambahkan minimal 1 item.");
  const max = type === "image" ? 20 : 400;
  if ((raw as unknown[]).length > max) bad(`Maksimal ${max} item sekali unggah.`);
  return (raw as unknown[]).map((it, i) => payloadOf(type, it, `Item ${i + 1}`));
}

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const snap = await adminDb().collection("rewardSecrets").limit(200).get();
    const items = snap.docs
      .map((d) => {
        const x = d.data();
        const unique = x.mode === "unique";
        const p = String(x.payload ?? "");
        return {
          id: d.id,
          title: x.title,
          type: x.type,
          mode: unique ? "unique" : "shared",
          // Isi rahasia tidak pernah dikirim penuh
          preview:
            x.type === "image" ? "🖼️ Gambar"
            : x.type === "credits" ? `+${p} kredit`
            : unique ? "Pool unik"
            : p.length > 3 ? p.slice(0, 3) + "•••" : "•••",
          instructions: x.instructions ?? "",
          stock: unique ? (x.total ?? 0) : (x.stock ?? 0),
          claimed: unique ? (x.nextIndex ?? 0) : (x.claimed ?? 0),
          createdAt: x.createdAt ?? "",
        };
      })
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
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
    const mode = oneOf(b.mode ?? "shared", ["shared", "unique"] as const, "Mode");
    const type = oneOf(b.type, TYPES, "Tipe");
    const base = {
      title: str(b.title, 100, "Judul hadiah"),
      type,
      mode,
      instructions: str(b.instructions, 500, "Petunjuk", false),
      createdBy: admin.uid,
      createdAt: new Date().toISOString(),
    };

    if (mode === "shared") {
      const ref = await db.collection("rewardSecrets").add({
        ...base,
        payload: payloadOf(type, b.payload, "Isi hadiah"),
        stock: int(b.stock, 0, 1000000, "Stok"),
        claimed: 0,
      });
      await log(admin.uid, "reward.create", ref.id);
      return Response.json({ id: ref.id });
    }

    if (type === "credits") bad("Hadiah kredit hanya bisa mode 'satu isi untuk semua'.");
    const payloads = itemsOf(type, b.items);
    const ref = db.collection("rewardSecrets").doc();
    const batch = db.batch();
    batch.set(ref, { ...base, total: payloads.length, nextIndex: 0, claimed: 0 });
    payloads.forEach((p, i) => {
      batch.set(ref.collection("items").doc(String(i).padStart(6, "0")), { payload: p });
    });
    await batch.commit();
    await log(admin.uid, `reward.createUnique:${payloads.length}`, ref.id);
    return Response.json({ id: ref.id });
  } catch (e) {
    return handleError(e);
  }
}

// Shared: { id, addStock }   Unique: { id, addItems: string[] }
export async function PATCH(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const db = adminDb();
    const b = await readJson(req);
    const id = str(b.id, 100, "id");
    if (id.includes("/")) bad("id tidak valid.");
    const ref = db.collection("rewardSecrets").doc(id);

    if (b.addItems !== undefined) {
      const res = await db.runTransaction(async (tx): Promise<TxResult> => {
        const snap = await tx.get(ref);
        if (!snap.exists) return { error: "Hadiah tidak ditemukan.", code: 404 };
        const d = snap.data()!;
        if (d.mode !== "unique") return { error: "Hadiah ini bukan mode unik.", code: 400 };
        let payloads: string[];
        try {
          payloads = itemsOf(d.type as RType, b.addItems);
        } catch (e) {
          return { error: e instanceof Response ? await e.text() : "Item tidak valid.", code: 400 };
        }
        const total = (d.total as number) ?? 0;
        payloads.forEach((p, i) => {
          tx.set(ref.collection("items").doc(String(total + i).padStart(6, "0")), { payload: p });
        });
        tx.update(ref, { total: total + payloads.length });
        return { ok: true };
      });
      failIf(res);
      await log(admin.uid, "reward.addItems", id);
      return Response.json({ ok: true });
    }

    const add = int(b.addStock, 1, 1000000, "Tambah stok");
    const snap = await ref.get();
    if (!snap.exists) bad("Hadiah tidak ditemukan.");
    if (snap.data()!.mode === "unique") bad("Untuk hadiah unik, tambahkan item (bukan stok).");
    await ref.update({ stock: FieldValue.increment(add) });
    await log(admin.uid, `reward.addStock:${add}`, id);
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}

export async function DELETE(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const db = adminDb();
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!id || id.includes("/")) bad("id tidak valid.");
    const ref = db.collection("rewardSecrets").doc(id);
    const snap = await ref.get();
    if (!snap.exists) bad("Hadiah tidak ditemukan.");
    const d = snap.data()!;
    const used = d.mode === "unique" ? (d.nextIndex ?? 0) : (d.claimed ?? 0);
    if (used > 0) bad("Hadiah sudah pernah diklaim, tidak bisa dihapus.");
    await db.recursiveDelete(ref);
    await log(admin.uid, "reward.delete", id);
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
