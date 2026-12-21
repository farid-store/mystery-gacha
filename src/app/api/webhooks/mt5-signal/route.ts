import { timingSafeEqual } from "node:crypto";
import { dispatchMarketAnalysisAlerts } from "@/lib/marketAnalysisAlerts";
import {
  fetchRealtimeSignalsFromFj,
  syncAndDispatchVipAlerts,
  retryVipSignalPushQueue,
} from "@/lib/vipSignalEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(req: Request): boolean {
  const secret = process.env.MT5_SIGNAL_WEBHOOK_SECRET?.trim();
  if (!secret) return false;

  const authorization = req.headers.get("authorization") || "";
  if (!authorization.startsWith("Bearer ")) return false;

  const supplied = Buffer.from(authorization.slice(7));
  const expected = Buffer.from(secret);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export async function POST(req: Request) {
  if (!process.env.MT5_SIGNAL_WEBHOOK_SECRET?.trim()) {
    return Response.json(
      { ok: false, error: "MT5 signal webhook is not configured." },
      { status: 503 }
    );
  }
  if (!isAuthorized(req)) {
    return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return Response.json({ ok: false, error: "Invalid request body." }, { status: 400 });
    }
    const body = parsed as {
      accountId?: unknown;
      stateHash?: unknown;
      retryOnly?: unknown;
    };
    const accountId = typeof body.accountId === "string" ? body.accountId.trim() : "";

    if (!/^[A-Za-z0-9_-]{1,40}$/.test(accountId)) {
      return Response.json({ ok: false, error: "Invalid accountId." }, { status: 400 });
    }

    // Periodic EA snapshots can ask only for retry-queue processing. This
    // avoids re-scanning recipients or rebuilding event state on every tick.
    if (body.retryOnly === true) {
      await retryVipSignalPushQueue();
      return Response.json({ ok: true, accountId, retryOnly: true, eventsDispatched: 0 });
    }

    // Read the exact account just updated by the MT5 webhook writer. Do not
    // pick a different account from the shared accounts collection.
    const { payload, rawAccountData } = await fetchRealtimeSignalsFromFj(
      Date.now(),
      accountId
    );

    if (!payload) {
      return Response.json(
        { ok: false, error: "Updated MT5 account was not found." },
        { status: 404 }
      );
    }
    if (payload.connectionStatus !== "LIVE") {
      return Response.json(
        {
          ok: false,
          error: "MT5 account snapshot is not fresh enough for event dispatch.",
          connectionStatus: payload.connectionStatus,
        },
        { status: 503 }
      );
    }

    const { eventsDispatched } = await syncAndDispatchVipAlerts(payload, rawAccountData);
    let marketAnalysisAlertsDispatched = 0;
    let marketAnalysisAlertError = false;
    try {
      marketAnalysisAlertsDispatched = await dispatchMarketAnalysisAlerts(
        payload,
        String(rawAccountData?.priceSymbol || rawAccountData?.symbol || "XAUUSD")
      );
    } catch (alertError) {
      // Market Analysis alerts must never block the established VIP signal flow.
      marketAnalysisAlertError = true;
      console.error("[mt5-signal] Market Analysis alert dispatch failed:", alertError);
    }

    return Response.json({
      ok: true,
      accountId,
      stateHash: typeof body.stateHash === "string" ? body.stateHash.slice(0, 64) : null,
      eventsDispatched,
      marketAnalysisAlertsDispatched,
      marketAnalysisAlertError,
      connectionStatus: payload.connectionStatus,
    });
  } catch (error) {
    console.error("POST /api/webhooks/mt5-signal failed:", error);
    return Response.json(
      { ok: false, error: "MT5 signal processing failed." },
      { status: 500 }
    );
  }
}
