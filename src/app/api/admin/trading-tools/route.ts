import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { MODULES } from "@/terminal/meta";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";

export const dynamic = "force-dynamic";
const REF = () => adminDb().collection("siteSettings").doc("tradingTools");
const VALID = ["member", "verified", "vip"] as const;

function defaults() {
  return {
    minLevels: Object.fromEntries(MODULES.map((m) => [m.key, m.minLevel])) as Record<string, LevelKey>,
    enabled: Object.fromEntries(MODULES.map((m) => [m.key, Boolean(m.ready)])) as Record<string, boolean>,
  };
}

function normalize(data: FirebaseFirestore.DocumentData | undefined) {
  const base = defaults();
  const savedLevels = (data?.minLevels ?? {}) as Record<string, unknown>;
  const savedEnabled = (data?.enabled ?? {}) as Record<string, unknown>;
  const minLevels = { ...base.minLevels };
  const enabled = { ...base.enabled };
  for (const mod of MODULES) {
    const level = savedLevels[mod.key];
    if (typeof level === "string" && level in LEVEL_RANK) minLevels[mod.key] = level as LevelKey;
    if (typeof savedEnabled[mod.key] === "boolean") enabled[mod.key] = savedEnabled[mod.key] as boolean;
  }
  return { minLevels, enabled };
}

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const snap = await REF().get();
    return Response.json(normalize(snap.data()));
  } catch (e) { return handleError(e); }
}

export async function PUT(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const body = await req.json() as { minLevels?: Record<string, unknown>; enabled?: Record<string, unknown> };
    const base = defaults();
    if (!body.minLevels || typeof body.minLevels !== "object" || Array.isArray(body.minLevels) ||
        !body.enabled || typeof body.enabled !== "object" || Array.isArray(body.enabled)) {
      return Response.json({ error: "Pengaturan alat trading tidak valid." }, { status: 400 });
    }
    const clean = { minLevels: { ...base.minLevels }, enabled: { ...base.enabled } };
    for (const mod of MODULES) {
      const level = body.minLevels[mod.key];
      const isEnabled = body.enabled[mod.key];
      if (level !== undefined) {
        if (!VALID.includes(level as LevelKey)) return Response.json({ error: "Level akses tidak valid." }, { status: 400 });
        clean.minLevels[mod.key] = level as LevelKey;
      }
      if (isEnabled !== undefined) {
        if (typeof isEnabled !== "boolean") return Response.json({ error: "Status alat tidak valid." }, { status: 400 });
        clean.enabled[mod.key] = isEnabled;
      }
    }
    await REF().set({ ...clean, updatedAt: new Date().toISOString(), updatedBy: admin.uid }, { merge: true });
    return Response.json({ ok: true, ...clean });
  } catch (e) { return handleError(e); }
}
