import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { memberPdfAccess, canReadPdf } from "@/lib/server/pdf-access";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const access = await memberPdfAccess(user.uid);
    const snap = await adminDb().collection("pdfDocuments").where("active", "==", true).limit(200).get();
    const items = snap.docs
      .map((d) => {
        const x = d.data();
        const tier = String(x.tier);
        return { id: d.id, title: x.title, description: x.description, tier, pageCount: x.pageCount, size: x.size, createdAt: x.createdAt, accessible: canReadPdf(tier, access) };
      })
      .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")));
    return Response.json({ items, access });
  } catch (e) { return handleError(e); }
}
