import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

type HistoryItem = {
  id: string;
  requestId: string;
  category: string;
  title: string;
  userId: string;
  userEmail: string | null;
  status: "approved" | "rejected" | "changed";
  createdAt: string;
  reviewedAt: string;
  reviewedBy: string;
  reason: string;
  detail: string;
};

async function reviewedItems(collection: string, category: string, title: string): Promise<HistoryItem[]> {
  const db = adminDb();
  const snap = await db.collection(collection).where("status", "in", ["approved", "rejected"]).orderBy("reviewedAt", "desc").limit(100).get();
  return snap.docs.map((doc) => {
    const x = doc.data();
    return {
      id: doc.id,
      requestId: String(x.requestId ?? doc.id),
      category,
      title,
      userId: String(x.userId ?? ""),
      userEmail: (x.userEmail as string | null) ?? null,
      status: x.status as "approved" | "rejected",
      createdAt: String(x.createdAt ?? ""),
      reviewedAt: String(x.reviewedAt ?? ""),
      reviewedBy: String(x.reviewedBy ?? ""),
      reason: String(x.reviewReason ?? ""),
      detail: "",
    };
  });
}

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const db = adminDb();
    const [ib, challenges, vip, pdf, logs] = await Promise.all([
      reviewedItems("ibSubmissions", "partner", "Verifikasi IB & Partner"),
      reviewedItems("challengeSubmissions", "challenge", "Verifikasi Challenge"),
      reviewedItems("vipIndicatorRequests", "vip_indicator", "VIP Indicator · TradingView"),
      reviewedItems("pdfAdvancePayments", "pdf_advance", "Pembayaran PDF Advance"),
      db.collection("adminLogs").where("targetType", "==", "user").orderBy("createdAt", "desc").limit(200).get(),
    ]);

    const levelLogs = logs.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .filter((x) => String(x.action ?? "").startsWith("member.level:"));

    const memberChanges = await Promise.all(levelLogs.map(async (log) => {
      const uid = String(log.targetId ?? "");
      const member = uid ? await db.collection("users").doc(uid).get() : null;
      const userData = member?.data();
      const parts = String(log.action).split(":");
      return {
        id: String(log.id),
        requestId: String(log.id),
        category: "member_level",
        title: "Perubahan level member oleh admin",
        userId: uid,
        userEmail: (userData?.email as string | null) ?? null,
        status: "changed" as const,
        createdAt: String(log.createdAt ?? ""),
        reviewedAt: String(log.createdAt ?? ""),
        reviewedBy: String(log.actorUid ?? ""),
        reason: "",
        detail: `Level: ${String(parts[1] ?? "member").toUpperCase()} · Masa berlaku: ${parts[2] ?? "0"} hari`,
      };
    }));

    const items = [...ib, ...challenges, ...vip, ...pdf, ...memberChanges]
      .sort((a, b) => new Date(b.reviewedAt || b.createdAt).getTime() - new Date(a.reviewedAt || a.createdAt).getTime())
      .slice(0, 400);

    return Response.json({
      items,
      totals: {
        approved: items.filter((x) => x.status === "approved").length,
        rejected: items.filter((x) => x.status === "rejected").length,
        memberChanges: items.filter((x) => x.status === "changed").length,
      },
    });
  } catch (e) {
    return handleError(e);
  }
}
