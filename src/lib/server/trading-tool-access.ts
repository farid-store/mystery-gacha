import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { isSuperAdmin } from "@/lib/auth/server";
import { atLeast, effectiveLevel } from "@/lib/server/members";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";
import { MODULES } from "@/terminal/meta";

export async function requireTradingToolAccess(moduleKey: string) {
  const module = MODULES.find((item) => item.key === moduleKey);
  if (!module || !module.ready) redirect("/terminal");

  const cookieStore = await cookies();
  const session = cookieStore.get("gb_session")?.value;
  if (!session) redirect("/member?masuk=1");

  let decoded;
  try {
    decoded = await adminAuth().verifySessionCookie(session, false);
  } catch {
    redirect("/member?masuk=1");
  }

  const settings = await adminDb().collection("siteSettings").doc("tradingTools").get();
  const settingsData = settings.data() ?? {};
  const configured = (settingsData.minLevels ?? {}) as Record<string, LevelKey>;
  const enabled = (settingsData.enabled ?? {}) as Record<string, unknown>;
  if (enabled[module.key] === false) redirect("/terminal");
  const configuredLevel = configured[module.key];
  const minLevel: LevelKey =
    configuredLevel && configuredLevel in LEVEL_RANK ? configuredLevel : module.minLevel;

  if (isSuperAdmin(decoded)) {
    const viewAs = cookieStore.get("gb_viewas")?.value;
    if (viewAs === "member" || viewAs === "verified" || viewAs === "vip") {
      if (LEVEL_RANK[viewAs] < LEVEL_RANK[minLevel]) redirect("/member?butuh=" + minLevel);
    }
    return;
  }

  const member = await adminDb().collection("users").doc(decoded.uid).get();
  if (!atLeast(effectiveLevel(member.data()), minLevel)) redirect("/member?butuh=" + minLevel);
}
