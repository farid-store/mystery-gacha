import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { MODULES } from "@/terminal/meta";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";

export const dynamic = "force-dynamic";
const REF = () => adminDb().collection("siteSettings").doc("tradingTools");
const VALID = ["member", "verified", "vip"] as const;

function defaults() {
  return Object.fromEntries(MODULES.map((m) => [m.key, m.minLevel])) as Record<string, LevelKey>;
}

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const snap = await REF().get();
    return Response.json({ minLevels: { ...defaults(), ...((snap.data()?.minLevels ?? {}) as Record<string, LevelKey>) } });
  } catch (e) { return handleError(e); }
}

export async function PUT(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const body = await req.json() as { minLevels?: Record<string, unknown> };
    if (!body.minLevels || typeof body.minLevels !== "object" || Array.isArray(body.minLevels)) {
      return Response.json({ error: "Pengaturan akses tidak valid." }, { status: 400 });
    }
    const base = defaults();
    const clean: Record<string, LevelKey> = { ...base };
    for (const [key, value] of Object.entries(body.minLevels)) {
      if (!(key in base) || !VALID.includes(value as LevelKey)) {
        return Response.json({ error: "Alat atau level akses tidak valid." }, { status: 400 });
      }
      clean[key] = value as LevelKey;
    }
    await REF().set({ minLevels: clean, updatedAt: new Date().toISOString(), updatedBy: admin.uid }, { merge: true });
    return Response.json({ ok: true, minLevels: clean });
  } catch (e) { return handleError(e); }
}
