import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { adminDb } from "@/lib/firebase/admin";

export const dynamic = "force-dynamic";

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

export async function GET(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = adminDb();
  try {
    const configSnap = await db.collection("notificationSettings").doc("global").get();
    const config = configSnap.data()?.priceAlerts;
    if (!config?.enabled || configSnap.data()?.categories?.price_alert === false) return NextResponse.json({ ok: true, status: "disabled", alerts: 0 });
    const interval = Number(config.intervalMinutes) || 5;
    const cooldown = Number(config.cooldownMinutes) || 15;
    const assets = config.assets ?? {};
    const now = Date.now();
    let alerts = 0;
    const infoRes = await fetch("https://fapi.binance.com/fapi/v1/exchangeInfo", { cache: "no-store" });
    if (!infoRes.ok) throw new Error("Binance exchangeInfo unavailable");
    const info = await infoRes.json();
    for (const symbol of ["BTCUSDT", "XAUUSDT", "QQQUSDT"]) {
      const rule = assets[symbol];
      if (!rule?.enabled) continue;
      const contract = info.symbols?.find((s: {symbol:string; status:string}) => s.symbol === symbol && s.status === "TRADING");
      if (!contract) continue;
      const kRes = await fetch(`https://fapi.binance.com/fapi/v1/klines?symbol=${symbol}&interval=1m&limit=${interval + 1}`, { cache: "no-store" });
      if (!kRes.ok) throw new Error(`Binance klines unavailable for ${symbol}`);
      const candles = await kRes.json();
      if (!Array.isArray(candles) || candles.length < 2) continue;
      const first = Number(candles[0][1]);
      const last = Number(candles[candles.length - 1][4]);
      if (!(first > 0 && last > 0)) continue;
      const change = ((last - first) / first) * 100;
      const direction = change >= 0 ? "up" : "down";
      const threshold = Number(direction === "up" ? rule.upPercent : rule.downPercent);
      if (Math.abs(change) < threshold) continue;
      const stateId = `${symbol}_${direction}`;
      const stateRef = db.collection("priceAlertState").doc(stateId);
      const state = await stateRef.get();
      const lastSent = Number(state.data()?.lastSentAtMs ?? 0);
      if (now - lastSent < cooldown * 60000) continue;
      const title = `${symbol} ${direction === "up" ? "naik" : "turun"} signifikan`;
      const body = `${symbol} bergerak ${change > 0 ? "+" : ""}${change.toFixed(2)}% dalam sekitar ${interval} menit (Binance USDⓈ-M Perpetual).`;
      const notif = await db.collection("notifications").add({
        audience: "all", userId: null, title, body, category: "price_alert",
        deepLink: "/notifications", createdAt: new Date().toISOString(), source: "binance_price_alert", symbol, changePercent: change,
      });
      await stateRef.set({ lastSentAtMs: now, notificationId: notif.id, changePercent: change }, { merge: true });
      const messaging = getMessaging();
      let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
      while (true) {
        let query = db.collection("users").where("pushEnabled", "==", true).orderBy("__name__").limit(500);
        if (cursor) query = query.startAfter(cursor);
        const users = await query.get();
        if (users.empty) break;
        cursor = users.docs[users.docs.length - 1];
        const tokenMap = new Map<string, string>();
        users.docs.forEach(d => {
          const userTokens = d.data().fcmTokens;
          if (Array.isArray(userTokens)) userTokens.forEach((t: unknown) => { if (typeof t === "string" && t.trim()) tokenMap.set(t, d.id); });
        });
        const tokens = [...tokenMap.keys()];
        for (let i = 0; i < tokens.length; i += 500) {
          const batch = tokens.slice(i, i + 500);
          const sent = await messaging.sendEachForMulticast({ tokens: batch, data: { title, body, url: "/notifications", tag: `price-${symbol}-${direction}-${now}` }, webpush: { headers: { Urgency: "high" }, fcmOptions: { link: "/notifications" } } });
          const dead: string[] = [];
          sent.responses.forEach((r, idx) => { if (!r.success && ["messaging/registration-token-not-registered", "messaging/invalid-registration-token"].includes(r.error?.code ?? "")) dead.push(batch[idx]); });
          if (dead.length) await Promise.all(users.docs.map(d => db.collection("users").doc(d.id).set({ fcmTokens: FieldValue.arrayRemove(...dead) }, { merge: true })));
        }
        if (users.size < 500) break;
      }
      alerts++;
    }
    return NextResponse.json({ ok: true, alerts });
  } catch (e) {
    console.error("Price alert cron failed", e);
    return NextResponse.json({ ok: false, error: "Price alert check failed" }, { status: 500 });
  }
}
