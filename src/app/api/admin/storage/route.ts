import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { listPrivateObjects } from "@/lib/server/pdf-storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const [objects, docs, chats] = await Promise.all([
      listPrivateObjects(1000),
      adminDb().collection("pdfDocuments").limit(1000).get(),
      adminDb().collection("liveChats").limit(1000).get(),
    ]);
    const docByKey = new Map<string, Record<string, unknown>>();
    docs.docs.forEach((d) => {
      const x = d.data();
      if (typeof x.storageKey === "string") docByKey.set(x.storageKey, { id: d.id, ...x });
    });
    const chatById = new Map(chats.docs.map((d) => [d.id, d]));
    const items = await Promise.all(objects.items.map(async (obj) => {
      let source = "Belum teridentifikasi";
      let uploadedBy = "-";
      let ownerType = "unknown";
      let title = obj.key.split("/").pop() ?? obj.key;
      let active = false;
      if (obj.key.startsWith("documents/")) {
        const doc = docByKey.get(obj.key);
        if (doc) {
          source = "Admin · PDF Module";
          uploadedBy = String(doc.createdBy ?? "Admin (lama)");
          ownerType = "admin";
          title = String(doc.title ?? title);
          active = doc.active === true;
        } else {
          source = "File PDF tidak tertaut";
        }
      } else if (obj.key.startsWith("live-chat/")) {
        const [, chatId, filename] = obj.key.split("/");
        const fileId = filename?.replace(/\.[^.]+$/, "");
        const chat = chatById.get(chatId);
        if (chat && fileId) {
          const att = await chat.ref.collection("attachments").doc(fileId).get();
          if (att.exists) {
            const data = att.data()!;
            const uid = String(data.uploadedBy ?? "");
            source = uid && uid !== "guest" ? "Member · Live Chat" : "Pengunjung · Live Chat";
            uploadedBy = uid || "Guest";
            ownerType = uid && uid !== "guest" ? "user" : "guest";
            title = String(data.name ?? title);
            active = true;
          } else source = "Lampiran chat tidak tertaut";
        }
      }
      return { ...obj, source, uploadedBy, ownerType, title, active, deletable: !active && (obj.key.startsWith("documents/") || obj.key.startsWith("live-chat/")) };
    }));
    const filtered = items.filter((x) => !q || [x.key, x.title, x.source, x.uploadedBy].some((v) => String(v).toLowerCase().includes(q)));
    const totalBytes = objects.items.reduce((sum, x) => sum + x.size, 0);
    return Response.json({ items: filtered, totalObjects: objects.items.length, totalBytes, truncated: objects.truncated, scannedAt: new Date().toISOString() });
  } catch (e) { return handleError(e); }
}
