import { NextResponse } from "next/server";
import { mt5SourceDb } from "@/lib/firebase/mt5-source-admin";
import { getVerifiedMt5AccountIds, verifyMt5ApiAccess } from "@/lib/server/mt5-source-access";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ accountId: string }> }
) {
  const access = await verifyMt5ApiAccess();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const { accountId } = await context.params;
  if (!/^[A-Za-z0-9._-]{1,128}$/.test(accountId)) {
    return NextResponse.json({ error: "invalid_account_id" }, { status: 400 });
  }

  try {
    if (!access.isAdmin) {
      const allowedIds = await getVerifiedMt5AccountIds(access.uid);
      if (!allowedIds.includes(accountId)) {
        return NextResponse.json({ error: "forbidden" }, { status: 403 });
      }
    }

    const db = mt5SourceDb();
    const accountRef = db.collection("accounts").doc(accountId);
    const requestUrl = new URL(request.url);
    const part = requestUrl.searchParams.get("part");

    if (part === "snapshot") {
      const account = await accountRef.get();
      return NextResponse.json(
        { account: account.exists ? { id: account.id, ...account.data() } : null },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }

    const [history, equityCurve, commands] = await Promise.all([
      accountRef.collection("history").orderBy("closeTime", "desc").limit(4000).get(),
      accountRef.collection("equityCurve").orderBy("ts", "asc").limitToLast(1000).get(),
      accountRef.collection("commands").orderBy("createdAt", "desc").limit(15).get(),
    ]);

    return NextResponse.json(
      {
        history: history.docs.map((item) => ({ id: item.id, ...item.data() })),
        curve: equityCurve.docs.map((item) => ({ id: item.id, ...item.data() })),
        commands: commands.docs.map((item) => ({ id: item.id, ...item.data() })),
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    console.error("[MT5 API] Failed to read source account data:", error);
    return NextResponse.json(
      { error: "mt5_source_unavailable" },
      { status: 503, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
