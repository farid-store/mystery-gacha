import { adminDb } from "@/lib/firebase/admin";
import { requireUser, isSuperAdmin, handleError } from "@/lib/auth/server";
import { touchMember, effectiveLevel } from "@/lib/server/members";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const name = (user.name as string | undefined) ?? undefined;
    const d = await touchMember({ uid: user.uid, email: user.email, name });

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
      isAdmin: isSuperAdmin(user),
      credits: typeof d.credits === "number" ? d.credits : 0,
      ib: { pending, approved },
    });
  } catch (e) {
    return handleError(e);
  }
}
