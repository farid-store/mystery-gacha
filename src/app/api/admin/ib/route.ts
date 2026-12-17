import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { failIf, type TxResult } from "@/lib/server/challenges";
import { creditsOf } from "@/lib/server/rewards";
import { effectiveLevel } from "@/lib/server/members";
import { LEVEL_RANK, levelInfo, type LevelKey } from "@/lib/brand";
import { readJson, str, oneOf, bad } from "@/lib/validate";
import { notifyUser } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";

function pick(id: string, x: FirebaseFirestore.DocumentData) {
  return {
    id,
    requestId: (x.requestId as string) ?? id,
    featureType: (x.featureType as string) ?? "partner_verification",
    userEmail: (x.userEmail as string | null) ?? null,
    partnerName: x.partnerName as string,
    partnerKind: (x.partnerKind as string) ?? "broker",
    depositAmount: (x.depositAmount as number | null) ?? null,
    tradingVolume: (x.tradingVolume as number | null) ?? null,
    partnerClick: (x.partnerClick as { id?: string; at?: string } | undefined) ?? null,
    accountNo: x.accountNo as string,
    serverName: (x.serverName as string) ?? "",
    note: (x.note as string) ?? "",
    status: x.status as string,
    reviewReason: (x.reviewReason as string) ?? "",
    createdAt: x.createdAt as string,
    reviewedAt: (x.reviewedAt as string | null) ?? null,
  };
}

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const db = adminDb();
    const [p, r] = await Promise.all([
      db.collection("ibSubmissions").where("status", "==", "pending").limit(100).get(),
      db.collection("ibSubmissions").where("status", "in", ["approved", "rejected"]).limit(40).get(),
    ]);
    const pending = p.docs.map((d) => pick(d.id, d.data())).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const recent = r.docs
      .map((d) => pick(d.id, d.data()))
      .sort((a, b) => String(b.reviewedAt ?? "").localeCompare(String(a.reviewedAt ?? "")))
      .slice(0, 20);
    return Response.json({ pending, recent });
  } catch (e) {
    return handleError(e);
  }
}

// { id, decision: "approve" | "reject", reason? }
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const db = adminDb();
    const b = await readJson(req);
    const id = str(b.id, 100, "id");
    if (id.includes("/")) bad("id tidak valid.");
    const decision = oneOf(b.decision, ["approve", "reject"] as const, "Keputusan");
    const reason = str(b.reason, 300, "Alasan", false);

    const res = await db.runTransaction(async (tx): Promise<TxResult> => {
      const sRef = db.collection("ibSubmissions").doc(id);
      const sub = await tx.get(sRef);
      if (!sub.exists) return { error: "Pengajuan tidak ditemukan.", code: 404 };
      const s = sub.data()!;
      if (s.status !== "pending") return { error: "Pengajuan sudah diproses.", code: 409 };

      const pRef = db.collection("partners").doc(s.partnerId as string);
      const uRef = db.collection("users").doc(s.userId as string);
      const aRef = db.collection("ibAccounts").doc(s.accountKey as string);
      const [p, u] = await Promise.all([tx.get(pRef), tx.get(uRef)]);

      const now = new Date().toISOString();
      tx.update(sRef, {
        status: decision === "approve" ? "approved" : "rejected",
        reviewedBy: admin.uid,
        reviewedAt: now,
        reviewReason: reason,
      });

      let body = `Pengajuan akun ${s.accountNo} di ${s.partnerName} ditolak.${reason ? " Alasan: " + reason : ""}`;
      let title = "Verifikasi ditolak";

      if (decision === "approve") {
        const pd = p.data() ?? {};
        const gRaw = String(pd.grantLevel ?? "verified");
        const grant: LevelKey = gRaw in LEVEL_RANK ? (gRaw as LevelKey) : "verified";
        const days = (pd.grantDays as number) ?? 0;
        const bonus = (pd.bonusCredits as number) ?? 0;
        const ud = u.data() ?? {};
        const cur = effectiveLevel(ud);

        const patch: Record<string, unknown> = { updatedAt: now };
        // Level hanya naik, tidak pernah turun
        if (LEVEL_RANK[grant] > LEVEL_RANK[cur]) {
          patch.level = grant;
          patch.levelExpiresAt = days > 0 ? new Date(Date.now() + days * 86400000).toISOString() : null;
          patch.levelSource = `ib:${s.partnerId}`;
        }
        if (bonus > 0) patch.credits = creditsOf(ud) + bonus;
        tx.set(uRef, patch, { merge: true });
        tx.set(aRef, { status: "approved" }, { merge: true });

        title = "Verifikasi disetujui 🎉";
        body = `Akun ${s.accountNo} di ${s.partnerName} terverifikasi. Levelmu: ${levelInfo(
          LEVEL_RANK[grant] > LEVEL_RANK[cur] ? grant : cur
        ).name}.${bonus > 0 ? ` Bonus +${bonus} kredit.` : ""}`;
      } else {
        // Bebaskan nomor akun agar bisa diajukan ulang (mis. salah ketik)
        tx.delete(aRef);
      }

      tx.set(db.collection("notifications").doc(), {
        audience: "user",
        userId: s.userId,
        category: "partners_ib",
        title,
        body,
        deepLink: "/member",
        createdAt: now,
      });
      return { ok: true };
    });

    failIf(res);
    const reviewed = (await db.collection("ibSubmissions").doc(id).get()).data();
    if (reviewed?.userId) {
      await notifyUser({ userId: String(reviewed.userId), title: decision === "approve" ? "Verifikasi Partner disetujui" : "Verifikasi Partner ditolak", body: decision === "approve" ? `Akun ${reviewed.accountNo ?? ""} di ${reviewed.partnerName ?? "Partner"} berhasil diverifikasi.` : `Pengajuan verifikasi ditolak.${reason ? " Alasan: " + reason : ""}`, category: "partners_ib", deepLink: "/member", createInbox: false });
      if (decision === "approve") {
        const currentMember = (await db.collection("users").doc(String(reviewed.userId)).get()).data();
        if (currentMember?.level === "vip") await notifyUser({ userId: String(reviewed.userId), title: "Akses PDF Module tersedia", body: "Benefit PDF sesuai status VIP Anda kini dapat diakses.", category: "pdf_module", deepLink: "/pdf-module" });
      }
    }
    await db.collection("adminLogs").add({
      actorUid: admin.uid,
      action: `ib.${decision}`,
      targetType: "ibSubmission",
      targetId: id,
      createdAt: new Date().toISOString(),
    });
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
