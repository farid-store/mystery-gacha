import { adminDb } from "@/lib/firebase/admin";
import { MODULES } from "@/terminal/meta";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snap = await adminDb().collection("siteSettings").doc("tradingTools").get();
    const data = snap.data() ?? {};
    const savedLevels = (data.minLevels ?? {}) as Record<string, unknown>;
    const savedEnabled = (data.enabled ?? {}) as Record<string, unknown>;
    const tools = MODULES.filter((mod) => mod.ready && savedEnabled[mod.key] !== false).map((mod) => {
      const candidate = savedLevels[mod.key];
      const minLevel: LevelKey = typeof candidate === "string" && candidate in LEVEL_RANK ? candidate as LevelKey : mod.minLevel;
      return { ...mod, minLevel };
    });
    return Response.json({ tools }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch {
    return Response.json({ tools: MODULES.filter((mod) => mod.ready) }, { status: 200, headers: { "Cache-Control": "no-store, max-age=0" } });
  }
}
