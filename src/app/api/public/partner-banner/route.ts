import { adminDb } from "@/lib/firebase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snap = await adminDb().collection("siteSettings").doc("partnerBanner").get();
    const d = snap.data() ?? {};
    return Response.json({
      settings: {
        enabled: d.enabled === true,
        imageUrl: typeof d.imageUrl === "string" ? d.imageUrl : "",
        targetUrl: typeof d.targetUrl === "string" ? d.targetUrl : "",
        imageAlt: typeof d.imageAlt === "string" ? d.imageAlt : "Banner partner Golden Break Capital",
      },
    }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch {
    return Response.json({ settings: { enabled: false, imageUrl: "", targetUrl: "", imageAlt: "Banner partner Golden Break Capital" } });
  }
}
