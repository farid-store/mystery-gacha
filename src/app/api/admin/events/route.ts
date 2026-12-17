import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import {
  readJson, str, oneOf, isoDate, internalLink, bad, EVENT_STATUSES,
} from "@/lib/validate";
import { notifyAllUsers } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";

async function log(uid: string, action: string, targetId: string) {
  await adminDb().collection("adminLogs").add({
    actorUid: uid,
    action,
    targetType: "event",
    targetId,
    createdAt: new Date().toISOString(),
  });
}

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const snap = await adminDb().collection("events").limit(200).get();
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
    const now = new Date().toISOString();
    const startAt = isoDate(b.startAt, "Waktu mulai");
    const endAt = isoDate(b.endAt, "Waktu selesai");
    if (startAt && endAt && endAt < startAt) bad("Waktu selesai harus setelah waktu mulai.");

    const data = {
      title: str(b.title, 120, "Judul"),
      description: str(b.description, 2000, "Deskripsi", false),
      status: oneOf(b.status, EVENT_STATUSES, "Status"),
      startAt,
      endAt,
      link: internalLink(b.link, "Link"),
      createdBy: admin.uid,
      createdAt: now,
      updatedAt: now,
    };
    const ref = await adminDb().collection("events").add(data);
    await log(admin.uid, "event.create", ref.id);
    if (data.status === "scheduled" || data.status === "active") await notifyAllUsers({ title: "Event baru diumumkan", body: `Event "${data.title}" telah diumumkan.`, category: "events_giveaways", deepLink: data.link ?? "/events" });
    return Response.json({ id: ref.id });
  } catch (e) {
    return handleError(e);
  }
}

// Ubah status: body { id, status }
export async function PATCH(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const b = await readJson(req);
    const id = str(b.id, 100, "id");
    if (id.includes("/")) bad("id tidak valid.");
    const status = oneOf(b.status, EVENT_STATUSES, "Status");
    const ref = adminDb().collection("events").doc(id);
    const before = await ref.get();
    if (!before.exists) bad("Event tidak ditemukan.");
    await ref.update({ status, updatedAt: new Date().toISOString() });
    await log(admin.uid, `event.status:${status}`, id);
    if ((status === "scheduled" || status === "active") && before.data()?.status !== status) await notifyAllUsers({ title: "Update Event", body: `Status event "${String(before.data()?.title ?? "")}" kini ${status}.`, category: "events_giveaways", deepLink: String(before.data()?.link ?? "/events") });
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
    await adminDb().collection("events").doc(id).delete();
    await log(admin.uid, "event.delete", id);
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
