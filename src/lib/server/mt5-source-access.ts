import "server-only";

import { cookies } from "next/headers";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { isSuperAdmin } from "@/lib/auth/server";
import { atLeast, effectiveLevel } from "@/lib/server/members";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";
import { MODULES } from "@/terminal/meta";

export type Mt5ApiAccess =
  | { ok: true; uid: string; isAdmin: boolean }
  | { ok: false; status: 401 | 403; error: string };

export async function verifyMt5ApiAccess(): Promise<Mt5ApiAccess> {
  const module = MODULES.find((item) => item.key === "account-dashboard");
  if (!module || !module.ready) return { ok: false, status: 403, error: "forbidden" };

  const cookieStore = await cookies();
  const session = cookieStore.get("gb_session")?.value;
  if (!session) return { ok: false, status: 401, error: "unauthenticated" };

  let decoded;
  try {
    decoded = await adminAuth().verifySessionCookie(session, false);
  } catch {
    return { ok: false, status: 401, error: "unauthenticated" };
  }

  const settings = await adminDb().collection("siteSettings").doc("tradingTools").get();
  const settingsData = settings.data() ?? {};
  const enabled = (settingsData.enabled ?? {}) as Record<string, unknown>;
  if (enabled[module.key] === false) {
    return { ok: false, status: 403, error: "forbidden" };
  }
  const configured = (settingsData.minLevels ?? {}) as Record<string, LevelKey>;
  const configuredLevel = configured[module.key];
  const minLevel: LevelKey =
    configuredLevel && configuredLevel in LEVEL_RANK ? configuredLevel : module.minLevel;

  if (isSuperAdmin(decoded)) {
    const viewAs = cookieStore.get("gb_viewas")?.value;
    if (viewAs === "member" || viewAs === "verified" || viewAs === "vip") {
      if (LEVEL_RANK[viewAs] < LEVEL_RANK[minLevel]) {
        return { ok: false, status: 403, error: "forbidden" };
      }
    }
    return { ok: true, uid: decoded.uid, isAdmin: true };
  }

  const member = await adminDb().collection("users").doc(decoded.uid).get();
  if (!atLeast(effectiveLevel(member.data()), minLevel)) {
    return { ok: false, status: 403, error: "forbidden" };
  }

  return { ok: true, uid: decoded.uid, isAdmin: false };
}

/**
 * The MT5 webhook writes accounts/{login}; the approved partner-verification
 * record stores that same login in accountNo. Never infer ownership from a
 * client-supplied account ID.
 */
export async function getVerifiedMt5AccountIds(uid: string): Promise<string[]> {
  const snapshot = await adminDb()
    .collection("ibSubmissions")
    .where("userId", "==", uid)
    .get();

  return [...new Set(snapshot.docs
    .filter((doc) => doc.data().status === "approved")
    .map((doc) => String(doc.data().accountNo ?? "").trim())
    .filter((accountNo) => /^[A-Za-z0-9._-]{4,32}$/.test(accountNo)))];
}
