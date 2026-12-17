import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { failIf, type TxResult } from "@/lib/server/challenges";
import { readJson, str, bad } from "@/lib/validate";
import { notifyAdmins } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";

// Pengajuan verifikasi milik pengguna
export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const snap = await adminDb()
      .collection("ibSubmissions")
      .where("userId", "==", user.uid)
      .limit(50)
      .get();
    const items = snap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          requestId: x.requestId ?? d.id,
          featureType: x.featureType ?? "partner_verification",
          partnerName: x.partnerName as string,
          accountNo: x.accountNo as string,
          status: x.status as string,
          reason: (x.reviewReason as string) ?? "",
          createdAt: x.createdAt as string,
          reviewedAt: (x.reviewedAt as string | null) ?? null,
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return Response.json({ items });
  } catch (e) {
    return handleError(e);
  }
}

// Kirim nomor akun: { partnerId, accountNo, serverName?, note? }
export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const b = await readJson(req);
    const partnerId = str(b.partnerId, 100, "Partner");
    if (partnerId.includes("/")) bad("Partner tidak valid.");
    const accountNo = str(b.accountNo, 32, "Nomor akun");
    if (!/^[A-Za-z0-9._-]{4,32}$/.test(accountNo)) {
      bad("Nomor akun hanya boleh huruf/angka (4 sampai 32 karakter).");
    }
    const serverName = str(b.serverName, 60, "Server", false);
    const note = str(b.note, 300, "Catatan", false);
    const depositAmount = b.depositAmount === undefined || b.depositAmount === "" ? null : Number(b.depositAmount);
    const tradingVolume = b.tradingVolume === undefined || b.tradingVolume === "" ? null : Number(b.tradingVolume);
    if (depositAmount !== null && (!Number.isFinite(depositAmount) || depositAmount < 0 || depositAmount > 1000000000)) bad("Total deposit tidak valid.");
    if (tradingVolume !== null && (!Number.isFinite(tradingVolume) || tradingVolume < 0 || tradingVolume > 1000000000)) bad("Total volume trading tidak valid.");

    const db = adminDb();
    const mine = await db.collection("ibSubmissions").where("userId", "==", user.uid).limit(50).get();
    const pending = mine.docs.filter((d) => d.data().status === "pending").length;
    if (pending >= 5) bad("Masih ada 5 pengajuan yang menunggu. Tunggu diproses dulu.");

    const subRef = db.collection("ibSubmissions").doc();
    const accountKey = `${partnerId}_${accountNo.toLowerCase()}`;

    const res = await db.runTransaction(async (tx): Promise<TxResult> => {
      const pRef = db.collection("partners").doc(partnerId);
      const aRef = db.collection("ibAccounts").doc(accountKey);
      const uRef = db.collection("users").doc(user.uid);
      const [p, a, u] = await Promise.all([tx.get(pRef), tx.get(aRef), tx.get(uRef)]);
      if (!p.exists || p.data()!.active !== true) return { error: "Partner tidak tersedia.", code: 404 };
      const partnerClick = u.data()?.lastPartnerClick;
      if (!partnerClick || partnerClick.id !== partnerId || typeof partnerClick.at !== "string") return { error: "Klik link partner ini terlebih dahulu melalui website sebelum mengajukan verifikasi.", code: 403 };
      // Satu nomor akun hanya boleh dipakai satu pengguna
      if (a.exists) return { error: "Nomor akun ini sudah pernah didaftarkan.", code: 409 };

      const now = new Date().toISOString();
      tx.set(aRef, { userId: user.uid, submissionId: subRef.id, status: "pending", createdAt: now });
      tx.set(subRef, {
        userId: user.uid,
        userEmail: user.email ?? null,
        requestId: subRef.id,
        featureType: "partner_verification",
        partnerId,
        partnerName: p.data()!.name,
        partnerKind: p.data()!.kind ?? "broker",
        partnerClick: { id: partnerClick.id, at: partnerClick.at },
        depositAmount: p.data()!.kind === "broker" ? depositAmount : null,
        tradingVolume: p.data()!.kind === "broker" ? tradingVolume : null,
        accountNo,
        accountKey,
        serverName,
        note,
        status: "pending",
        createdAt: now,
      });
      return { ok: true };
    });

    failIf(res);
    await notifyAdmins({ title: "Pengajuan Partner / IB baru", body: `${user.email ?? user.uid} mengirim pengajuan verifikasi ${accountNo}.`, category: "partners_ib", deepLink: "/dashboard/ib" });
    return Response.json({ ok: true, id: subRef.id });
  } catch (e) {
    return handleError(e);
  }
}
