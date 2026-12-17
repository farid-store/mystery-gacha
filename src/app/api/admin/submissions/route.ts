import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { isComplete, failIf, type TaskState, type TxResult } from "@/lib/server/challenges";
import { readJson, str, oneOf, bad } from "@/lib/validate";
import { effectiveLevel } from "@/lib/server/members";
import { notifyUser } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const db = adminDb();

    const [chSnap, vipSnap, pdfSnap] = await Promise.all([
      db
        .collection("challengeSubmissions")
        .where("status", "==", "pending")
        .limit(100)
        .get(),
      db
        .collection("vipIndicatorRequests")
        .where("status", "==", "pending")
        .limit(50)
        .get(),
      db.collection("pdfAdvancePayments").where("status", "==", "pending").limit(50).get(),
    ]);

    const challengeItems = chSnap.docs.map((d) => ({
      id: d.id,
      requestId: d.id,
      featureType: "challenge" as const,
      source: "challenge" as const,
      ...d.data(),
    }));

    const vipItems = vipSnap.docs.map((d) => {
      const v = d.data() as {
        userId?: string;
        userEmail?: string | null;
        scriptTitle?: string;
        tvUsername?: string;
        requestId?: string;
        createdAt?: string;
      };
      return {
        id: d.id,
        requestId: v.requestId ?? d.id,
        featureType: "vip_indicator" as const,
        source: "vip_indicator" as const,
        userId: v.userId ?? d.id,
        userEmail: v.userEmail ?? null,
        challengeTitle: "VIP Indicator · TradingView",
        taskTitle: v.scriptTitle ?? "Golden Zone Confluence [SMC · OTE · FVG]",
        tvUsername: v.tvUsername ?? "",
        answer: v.tvUsername ?? "",
        createdAt: v.createdAt ?? "",
      };
    });

    const pdfItems = pdfSnap.docs.map((d) => {
      const p = d.data();
      return { id: d.id, requestId: p.requestId ?? d.id, featureType: "pdf_advance" as const, source: "pdf_advance" as const, userId: p.userId ?? "",
        userEmail: p.userEmail ?? null, amount: p.amount ?? 0, challengeTitle: "PDF Module · Advance",
        taskTitle: "Pembelian akses PDF Advance", answer: p.proofKey ?? "", createdAt: p.createdAt ?? "" };
    });

    const items = [...challengeItems, ...vipItems, ...pdfItems].sort((a, b) =>
      String((a as { createdAt?: string }).createdAt ?? "").localeCompare(
        String((b as { createdAt?: string }).createdAt ?? "")
      )
    );

    return Response.json({ items });
  } catch (e) {
    return handleError(e);
  }
}

// { id, source?: "challenge" | "vip_indicator" | "pdf_advance", decision: "approve" | "reject", reason? }
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const db = adminDb();
    const b = await readJson(req);
    const id = str(b.id, 128, "id");
    if (id.includes("/")) bad("id tidak valid.");
    const source = oneOf(
      b.source ?? "challenge",
      ["challenge", "vip_indicator", "pdf_advance"] as const,
      "Sumber"
    );
    const decision = oneOf(b.decision, ["approve", "reject"] as const, "Keputusan");
    const reason = str(b.reason, 300, "Alasan", false);

    if (source === "pdf_advance") {
      const res = await db.runTransaction(async (tx): Promise<TxResult> => {
        const paymentRef = db.collection("pdfAdvancePayments").doc(id);
        const paymentSnap = await tx.get(paymentRef);
        if (!paymentSnap.exists) return { error: "Pengajuan PDF Advance tidak ditemukan.", code: 404 };
        const payment = paymentSnap.data()!;
        if (payment.status !== "pending") return { error: "Bukti PDF Advance sudah direview.", code: 409 };
        const lockRef = db.collection("pdfPaymentLocks").doc(String(payment.userId));
        const userRef = db.collection("users").doc(String(payment.userId));
        const [lockSnap, userSnap] = await Promise.all([tx.get(lockRef), tx.get(userRef)]);
        if (decision === "approve" && effectiveLevel(userSnap.data()) !== "vip") return { error: "Member harus memiliki status VIP aktif saat Advance disetujui.", code: 403 };
        const now = new Date().toISOString();
        tx.update(paymentRef, { status: decision === "approve" ? "approved" : "rejected", reviewedBy: admin.uid, reviewedAt: now, reviewReason: reason });
        if (lockSnap.exists && lockSnap.data()?.paymentId === id) tx.update(lockRef, { status: decision === "approve" ? "approved" : "rejected", updatedAt: now });
        if (decision === "approve") tx.set(db.collection("pdfEntitlements").doc(String(payment.userId)), { userId: payment.userId, status: "approved", source: "advance_payment", paymentId: id, approvedAt: now, updatedAt: now }, { merge: true });
        tx.set(db.collection("notifications").doc(), { audience: "user", userId: payment.userId, category: "payments", title: decision === "approve" ? "Akses PDF Advance aktif" : "Bukti pembayaran PDF Advance ditolak", body: decision === "approve" ? "Pembayaran Anda disetujui. Dokumen PDF Advance sekarang dapat diakses." : "Bukti pembayaran PDF Advance ditolak." + (reason ? " Alasan: " + reason : ""), deepLink: "/pdf-module", createdAt: now });
        return { ok: true };
      });
      failIf(res);
      const reviewedPayment = (await db.collection("pdfAdvancePayments").doc(id).get()).data();
      if (reviewedPayment?.userId) {
        await notifyUser({ userId: String(reviewedPayment.userId), title: decision === "approve" ? "Pembayaran PDF Advance disetujui" : "Bukti pembayaran PDF Advance ditolak", body: decision === "approve" ? "Pembayaran Anda disetujui." : "Bukti pembayaran PDF Advance ditolak." + (reason ? " Alasan: " + reason : ""), category: "payments", deepLink: "/pdf-module", createInbox: false });
        if (decision === "approve") await notifyUser({ userId: String(reviewedPayment.userId), title: "Akses PDF Advance aktif", body: "Modul PDF Advance sekarang dapat diakses dari akun Anda.", category: "pdf_module", deepLink: "/pdf-module" });
      }
      await db.collection("adminLogs").add({ actorUid: admin.uid, action: "pdf_advance." + decision, targetType: "pdfAdvancePayment", targetId: id, createdAt: new Date().toISOString() });
      return Response.json({ ok: true });
    }
    if (source === "vip_indicator") {
      const res = await db.runTransaction(async (tx): Promise<TxResult> => {
        const vipRef = db.collection("vipIndicatorRequests").doc(id);
        const snap = await tx.get(vipRef);
        if (!snap.exists) return { error: "Permintaan VIP tidak ditemukan.", code: 404 };
        const v = snap.data()!;
        if (v.status !== "pending") return { error: "Permintaan sudah direview.", code: 409 };

        const now = new Date().toISOString();
        tx.update(vipRef, {
          status: decision === "approve" ? "approved" : "rejected",
          reviewedBy: admin.uid,
          reviewedAt: now,
          reviewReason: reason,
          updatedAt: now,
        });

        if (v.userId) {
          tx.set(db.collection("notifications").doc(), {
            audience: "user",
            userId: v.userId,
            category: "membership_vip",
            title:
              decision === "approve"
                ? "Akses VIP Indicator disetujui"
                : "Akses VIP Indicator ditolak",
            body:
              decision === "approve"
                ? `Username TradingView "${v.tvUsername}" untuk Golden Zone Confluence [SMC · OTE · FVG] sudah disetujui. Cek tab Invite-only scripts di TradingView.`
                : `Pengajuan username TradingView "${v.tvUsername}" ditolak.${reason ? " Alasan: " + reason : ""}`,
            deepLink: "/vip-indicator",
            createdAt: now,
          });
        }

        return { ok: true };
      });

      failIf(res);
      const reviewedVip = (await db.collection("vipIndicatorRequests").doc(id).get()).data();
      if (reviewedVip?.userId) await notifyUser({ userId: String(reviewedVip.userId), title: decision === "approve" ? "Akses VIP Indicator disetujui" : "Akses VIP Indicator ditolak", body: decision === "approve" ? "Pengajuan VIP Indicator Anda telah disetujui." : "Pengajuan VIP Indicator Anda ditolak." + (reason ? " Alasan: " + reason : ""), category: "membership_vip", deepLink: "/vip-indicator", createInbox: false });

      await db.collection("adminLogs").add({
        actorUid: admin.uid,
        action: `vip_indicator.${decision}`,
        targetType: "vip_indicator_request",
        targetId: id,
        createdAt: new Date().toISOString(),
      });

      return Response.json({ ok: true });
    }

    const res = await db.runTransaction(async (tx): Promise<TxResult> => {
      const subRef = db.collection("challengeSubmissions").doc(id);
      const sub = await tx.get(subRef);
      if (!sub.exists) return { error: "Submission tidak ditemukan.", code: 404 };
      const s = sub.data()!;
      if (s.status !== "pending") return { error: "Submission sudah direview.", code: 409 };

      const progRef = db.collection("challengeProgress").doc(`${s.userId}_${s.challengeId}`);
      const chRef = db.collection("challenges").doc(s.challengeId);
      const [pr, ch] = await Promise.all([tx.get(progRef), tx.get(chRef)]);
      const now = new Date().toISOString();

      tx.update(subRef, {
        status: decision === "approve" ? "approved" : "rejected",
        reviewedBy: admin.uid,
        reviewedAt: now,
        reviewReason: reason,
      });

      if (pr.exists && ch.exists) {
        const p = pr.data()!;
        const states = (p.tasks ?? {}) as Record<string, TaskState>;
        if (states[s.taskId]?.status === "submitted") {
          const newState: TaskState =
            decision === "approve"
              ? { status: "done", answer: s.answer, updatedAt: now }
              : { status: "rejected", answer: s.answer, reason: reason || "Bukti ditolak.", updatedAt: now };
          const merged = { ...states, [s.taskId]: newState };
          let overall = p.overallStatus as string;
          if (overall !== "claimed") {
            overall = isComplete(ch.data() as never, merged) ? "completed" : "in_progress";
          }
          tx.update(progRef, {
            [`tasks.${s.taskId}`]: newState,
            overallStatus: overall,
            updatedAt: now,
          });
        }
      }

      tx.set(db.collection("notifications").doc(), {
        audience: "user",
        userId: s.userId,
        category: "reward_updates",
        title: decision === "approve" ? "Bukti disetujui" : "Bukti ditolak",
        body:
          decision === "approve"
            ? `Tugas "${s.taskTitle}" pada "${s.challengeTitle}" disetujui.`
            : `Tugas "${s.taskTitle}" pada "${s.challengeTitle}" ditolak.${reason ? " Alasan: " + reason : ""}`,
        deepLink: `/challenges/${s.challengeId}`,
        createdAt: now,
      });

      return { ok: true };
    });

    failIf(res);
    const reviewedSubmission = (await db.collection("challengeSubmissions").doc(id).get()).data();
    if (reviewedSubmission?.userId) await notifyUser({ userId: String(reviewedSubmission.userId), title: decision === "approve" ? "Bukti Challenge disetujui" : "Bukti Challenge ditolak", body: decision === "approve" ? `Tugas "${reviewedSubmission.taskTitle ?? ""}" disetujui.` : `Bukti tugas "${reviewedSubmission.taskTitle ?? ""}" ditolak.${reason ? " Alasan: " + reason : ""}`, category: "reward_updates", deepLink: `/challenges/${reviewedSubmission.challengeId ?? ""}`, createInbox: false });

    await db.collection("adminLogs").add({
      actorUid: admin.uid,
      action: `submission.${decision}`,
      targetType: "submission",
      targetId: id,
      createdAt: new Date().toISOString(),
    });
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
