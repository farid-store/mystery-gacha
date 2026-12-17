import { adminDb } from "@/lib/firebase/admin";
import { requireUser, isSuperAdmin, isModerator, handleError } from "@/lib/auth/server";
import { touchMember, effectiveLevel } from "@/lib/server/members";
import { notifyUser } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const name = (user.name as string | undefined) ?? undefined;
    const d = await touchMember({ uid: user.uid, email: user.email, name });

    const expiry = typeof d.levelExpiresAt === "string" ? d.levelExpiresAt : null;
    if (d.level === "vip" && expiry) {
      const remaining = new Date(expiry).getTime() - Date.now();
      const expiryKey = expiry.replace(/[^0-9]/g, "").slice(0, 14);
      if (remaining <= 0) await notifyUser({ userId: user.uid, title: "Masa berlaku VIP berakhir", body: "Masa berlaku VIP Anda telah berakhir. Periksa halaman Membership untuk memperbarui akses.", category: "membership_vip", deepLink: "/member", notificationId: `vip_expired_${user.uid}_${expiryKey}` });
      else if (remaining <= 3 * 86400000) await notifyUser({ userId: user.uid, title: "VIP segera berakhir", body: "Masa berlaku VIP Anda akan berakhir dalam 3 hari atau kurang.", category: "membership_vip", deepLink: "/member", notificationId: `vip_expiry_${user.uid}_${expiryKey}` });
    }

    const snap = await adminDb()
      .collection("ibSubmissions")
      .where("userId", "==", user.uid)
      .limit(30)
      .get();
    let pending = 0;
    let approved = 0;
    for (const s of snap.docs) {
      const st = s.data().status;
      if (st === "pending") pending++;
      else if (st === "approved") approved++;
    }

    return Response.json({
      uid: user.uid,
      email: user.email ?? null,
      name: name ?? null,
      level: effectiveLevel(d),
      levelExpiresAt: (d.levelExpiresAt as string | null) ?? null,
      isAdmin: isSuperAdmin(user),\n      isModerator: await isModerator(user),
      credits: typeof d.credits === "number" ? d.credits : 0,
      ib: { pending, approved },
    });
  } catch (e) {
    return handleError(e);
  }
}
