import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import { effectiveLevel } from "@/lib/server/members";

export async function memberPdfAccess(uid: string) {
  const db = adminDb();
  const [userSnap, ibSnap, advanceSnap] = await Promise.all([
    db.collection("users").doc(uid).get(),
    db.collection("ibSubmissions").where("userId", "==", uid).limit(50).get(),
    db.collection("pdfEntitlements").where("userId", "==", uid).limit(10).get(),
  ]);
  const level = effectiveLevel(userSnap.data());
  const approvedPartner = ibSnap.docs.some((d) => {
    const submission = d.data();
    return submission.status === "approved" && submission.partnerClick?.id === submission.partnerId && typeof submission.partnerClick?.at === "string";
  });
  const approvedAdvance = advanceSnap.docs.some((d) => d.data().status === "approved");
  const vipActive = level === "vip";
  return { starter: vipActive && (approvedPartner || approvedAdvance), advance: vipActive && approvedAdvance };
}

export function canReadPdf(tier: string, access: { starter: boolean; advance: boolean }) {
  if (tier === "starter") return access.starter || access.advance;
  if (tier === "advance") return access.advance;
  return false;
}
