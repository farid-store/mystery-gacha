import { NextResponse } from "next/server";
import { mt5SourceDb } from "@/lib/firebase/mt5-source-admin";
import { verifyMt5ApiAccess } from "@/lib/server/mt5-source-access";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  // Login + module access are checked here. MT5 data always comes from the
  // shared admin-owned source, never from a member-to-account relationship.
  const requested = new URL(request.url).searchParams.get("tool");
  const requestedTool = requested === "trading-journal" || requested === "signal-center" || requested === "news" || requested === "performance" || requested === "risk-compliance" || requested === "trade-management" || requested === "account-manager" || requested === "command-intelligence" || requested === "share-center"
    ? requested
    : "account-dashboard";
  const access = await verifyMt5ApiAccess(requestedTool);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  try {
    const snapshot = await mt5SourceDb().collection("accounts").get();
    const accounts = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));

    return NextResponse.json(
      { accounts },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    console.error("[MT5 API] Failed to read shared admin source accounts:", error);
    return NextResponse.json(
      { error: "mt5_source_unavailable" },
      { status: 503, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
