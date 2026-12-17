import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { readJson, bad } from "@/lib/validate";

export const dynamic = "force-dynamic";
const REF = () => adminDb().collection("siteSettings").doc("partnerBanner");
const DEFAULTS = {
  enabled: false,
  imageUrl: "https://ma.valetax.com/api.user.marketing.common.getImage?id=1e4362b2-1e61-41b3-b250-8718c928bb99",
  targetUrl: "",
  imageAlt: "Banner partner Golden Break Capital",
};

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const snap = await REF().get();
    return Response.json({ settings: { ...DEFAULTS, ...(snap.data() ?? {}) } });
  } catch (e) { return handleError(e); }
}

export async function PUT(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const b = await readJson(req);
    const imageUrl = String(b.imageUrl ?? "").trim();
    const targetUrl = String(b.targetUrl ?? "").trim();
    const imageAlt = String(b.imageAlt ?? DEFAULTS.imageAlt).trim().slice(0, 160);
    const enabled = b.enabled === true;

    if (enabled && (!imageUrl || !targetUrl)) bad("Isi URL gambar dan URL affiliate sebelum mengaktifkan banner.");
    for (const [label, value] of [["URL gambar", imageUrl], ["URL affiliate", targetUrl]] as const) {
      if (!value) continue;
      try {
        const url = new URL(value);
        if (url.protocol !== "https:" && url.protocol !== "http:") bad(label + " harus menggunakan HTTP atau HTTPS.");
      } catch { bad(label + " tidak valid."); }
    }

    const settings = { enabled, imageUrl, targetUrl, imageAlt: imageAlt || DEFAULTS.imageAlt, updatedAt: new Date().toISOString(), updatedBy: admin.uid };
    await REF().set(settings, { merge: false });
    return Response.json({ ok: true, settings });
  } catch (e) { return handleError(e); }
}
