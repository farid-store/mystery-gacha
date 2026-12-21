import { NextResponse } from "next/server";
import { mt5SourceDb } from "@/lib/firebase/mt5-source-admin";
import { verifyMt5ApiAccess } from "@/lib/server/mt5-source-access";

export const dynamic = "force-dynamic";

export async function GET() {
  const access = await verifyMt5ApiAccess("market-analysis");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });

  try {
    const snapshot = await mt5SourceDb().collection("accounts").get();
    const accounts = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
    return NextResponse.json({ accounts }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[Market Analysis] Failed to read shared Admin MT5 source:", error);
    return NextResponse.json({ error: "mt5_source_unavailable" }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
