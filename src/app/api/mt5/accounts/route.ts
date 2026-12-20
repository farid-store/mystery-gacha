import { NextResponse } from "next/server";
import { mt5SourceDb } from "@/lib/firebase/mt5-source-admin";
import { getVerifiedMt5AccountIds, verifyMt5ApiAccess } from "@/lib/server/mt5-source-access";

export const dynamic = "force-dynamic";

export async function GET() {
  const access = await verifyMt5ApiAccess();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  try {
    const db = mt5SourceDb();
    let accounts;
    if (access.isAdmin) {
      const snapshot = await db.collection("accounts").get();
      accounts = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
    } else {
      const accountIds = await getVerifiedMt5AccountIds(access.uid);
      const snapshots = await Promise.all(
        accountIds.map((accountId) => db.collection("accounts").doc(accountId).get())
      );
      accounts = snapshots
        .filter((item) => item.exists)
        .map((item) => ({ id: item.id, ...item.data() }));
    }

    return NextResponse.json(
      { accounts },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    console.error("[MT5 API] Failed to read source accounts:", error);
    return NextResponse.json(
      { error: "mt5_source_unavailable" },
      { status: 503, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
