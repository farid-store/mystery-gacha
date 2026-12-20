import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { MODULES } from "@/terminal/meta";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const [settings, profile] = await Promise.all([
      adminDb().collection("siteSettings").doc("tradingTools").get(),
      adminDb().collection("users").doc(user.uid).get(),
    ]);
    const settingsData = settings.data() ?? {};
    const saved = (settingsData.minLevels ?? {}) as Record<string, LevelKey>;
    const savedEnabled = (settingsData.enabled ?? {}) as Record<string, unknown>;
    const minLevels = Object.fromEntries(MODULES.map((m) => {
      const candidate = saved[m.key];
      const min = candidate && candidate in LEVEL_RANK ? candidate : m.minLevel;
      return [m.key, min];
    })) as Record<string, LevelKey>;
    const enabled = Object.fromEntries(MODULES.map((m) => [
      m.key, typeof savedEnabled[m.key] === "boolean" ? savedEnabled[m.key] : Boolean(m.ready),
    ])) as Record<string, boolean>;
    const raw = profile.data()?.level;
    const level: LevelKey = typeof raw === "string" && raw in LEVEL_RANK ? raw as LevelKey : "member";
    const expires = profile.data()?.levelExpiresAt;
    const effectiveLevel: LevelKey = typeof expires === "string" && new Date().toISOString() > expires ? "member" : level;
    return Response.json({ minLevels, enabled, level: effectiveLevel, isAdmin: (await import("@/lib/auth/server")).isSuperAdmin(user) });
  } catch (e) { return handleError(e); }
}
