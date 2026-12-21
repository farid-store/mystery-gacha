import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { readJson, bad } from "@/lib/validate";

export const dynamic = "force-dynamic";
const REF = () => adminDb().collection("notificationSettings").doc("global");
const DEFAULTS = {
  categories: {
    account_security: true, live_chat: true, ticket_support: true, payments: true, partners_ib: true, pdf_module: true,
    membership_vip: true, trading_signals: true, market_analysis: true,
    rewards_gacha: true, events_giveaways: true, announcements: true, new_challenges: true, reward_updates: true, custom: true, price_alert: true,
  },
  priceAlerts: {
    enabled: false,
    intervalMinutes: 5,
    cooldownMinutes: 15,
    assets: {
      BTCUSDT: { enabled: false, upPercent: 1, downPercent: 1 },
      XAUUSDT: { enabled: false, upPercent: 0.5, downPercent: 0.5 },
      QQQUSDT: { enabled: false, upPercent: 0.5, downPercent: 0.5 },
    },
  },
};

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const snap = await REF().get();
    const saved = snap.data() ?? {};
    const savedPrice = (saved.priceAlerts ?? {}) as Record<string, unknown>;
    const savedAssets = (savedPrice.assets ?? {}) as Record<string, unknown>;
    return Response.json({ settings: {
      ...DEFAULTS,
      ...saved,
      categories: { ...DEFAULTS.categories, ...((saved.categories ?? {}) as Record<string, boolean>) },
      priceAlerts: {
        ...DEFAULTS.priceAlerts,
        ...savedPrice,
        assets: { ...DEFAULTS.priceAlerts.assets, ...savedAssets },
      },
    } });
  } catch (e) { return handleError(e); }
}

export async function PUT(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const body = await readJson(req);
    const categories = body.categories;
    const priceAlerts = body.priceAlerts;
    if (!categories || typeof categories !== "object" || !priceAlerts || typeof priceAlerts !== "object") bad("Konfigurasi notifikasi tidak valid.");
    const pa = priceAlerts as Record<string, unknown>;
    const intervalMinutes = Number(pa.intervalMinutes);
    const cooldownMinutes = Number(pa.cooldownMinutes);
    if (![1, 5, 15, 30, 60].includes(intervalMinutes)) bad("Interval harus 1, 5, 15, 30, atau 60 menit.");
    if (!Number.isInteger(cooldownMinutes) || cooldownMinutes < 1 || cooldownMinutes > 1440) bad("Cooldown harus 1–1440 menit.");
    const assets = pa.assets as Record<string, Record<string, unknown>>;
    const cleanAssets: Record<string, unknown> = {};
    for (const symbol of ["BTCUSDT", "XAUUSDT", "QQQUSDT"]) {
      const a = assets?.[symbol];
      if (!a) bad("Konfigurasi aset tidak lengkap.");
      const upPercent = Number(a.upPercent), downPercent = Number(a.downPercent);
      if (!Number.isFinite(upPercent) || upPercent <= 0 || upPercent > 20 || !Number.isFinite(downPercent) || downPercent <= 0 || downPercent > 20) bad("Threshold aset harus lebih dari 0 dan maksimal 20%.");
      cleanAssets[symbol] = { enabled: a.enabled === true, upPercent, downPercent };
    }
    const cleanCategories: Record<string, boolean> = {};
    for (const key of Object.keys(DEFAULTS.categories)) cleanCategories[key] = (categories as Record<string, unknown>)[key] === true;
    const value = {
      categories: cleanCategories,
      priceAlerts: { enabled: pa.enabled === true, intervalMinutes, cooldownMinutes, assets: cleanAssets },
      updatedAt: new Date().toISOString(), updatedBy: admin.uid,
    };
    await REF().set(value, { merge: false });
    return Response.json({ ok: true, settings: value });
  } catch (e) { return handleError(e); }
}
