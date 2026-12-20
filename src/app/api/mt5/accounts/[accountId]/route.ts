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

    const [history, commands] = await Promise.all([
      accountRef.collection("history").orderBy("closeTime", "desc").limit(4000).get(),
      accountRef.collection("commands").orderBy("createdAt", "desc").limit(15).get(),
    ]);

    const equityRef = accountRef.collection("equityCurve");

    // Routine refreshes only fetch the newest points. The client merges these
    // into its cached lifetime series, avoiding a full-history scan every poll.
    if (part === "incremental") {
      const recentCurve = await equityRef.orderBy("ts", "asc").limitToLast(1000).get();
      return NextResponse.json(
        {
          history: history.docs.map((item) => ({ id: item.id, ...item.data() })),
          curve: recentCurve.docs.map((item) => ({ id: item.id, ...item.data() })),
          curveMeta: { incremental: true },
          commands: commands.docs.map((item) => ({ id: item.id, ...item.data() })),
        },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }

    // Initial lifetime scan: read all points up to 50k. For exceptionally
    // long histories, retain the true first point and newest 49,999 points.
    const EQUITY_PAGE_SIZE = 1000;
    const EQUITY_SCAN_LIMIT = 50000;
    const totalCountSnapshot = await equityRef.count().get();
    const totalCount = Number(totalCountSnapshot.data().count || 0);
    let allCurvePoints: Array<Record<string, any>> = [];
    let curveComplete = totalCount <= EQUITY_SCAN_LIMIT;

    if (totalCount > EQUITY_SCAN_LIMIT) {
      const [firstPoint, latestPoints] = await Promise.all([
        equityRef.orderBy("ts", "asc").limit(1).get(),
        equityRef.orderBy("ts", "desc").limit(EQUITY_SCAN_LIMIT - 1).get(),
      ]);
      const unique = new Map<string, Record<string, any>>();
      firstPoint.docs.forEach((item) => unique.set(item.id, { id: item.id, ...item.data() }));
      latestPoints.docs.forEach((item) => unique.set(item.id, { id: item.id, ...item.data() }));
      allCurvePoints = [...unique.values()].sort((a, b) => Number(a.ts) - Number(b.ts));
    } else {
      let curveCursor: any = null;
      while (allCurvePoints.length < totalCount) {
        let query = equityRef.orderBy("ts", "asc").limit(
          Math.min(EQUITY_PAGE_SIZE, totalCount - allCurvePoints.length)
        );
        if (curveCursor) query = query.startAfter(curveCursor);
        const page = await query.get();
        if (page.empty) break;
        page.docs.forEach((item) => allCurvePoints.push({ id: item.id, ...item.data() }));
        curveCursor = page.docs[page.docs.length - 1];
        if (page.size < EQUITY_PAGE_SIZE) break;
      }
    }

    const MAX_CHART_POINTS = 1200;
    let curve = allCurvePoints;
    if (allCurvePoints.length > MAX_CHART_POINTS) {
      const sampled = Array.from({ length: MAX_CHART_POINTS }, (_, index) => {
        const sourceIndex = Math.round(index * (allCurvePoints.length - 1) / (MAX_CHART_POINTS - 1));
        return allCurvePoints[sourceIndex];
      });
      // Preserve high resolution near the present so short-range filters
      // (7D / 30D) remain useful even on accounts with years of history.
      const combined = new Map<string, Record<string, any>>();
      sampled.forEach((point) => combined.set(String(point.id), point));
      allCurvePoints.slice(-1000).forEach((point) => combined.set(String(point.id), point));
      curve = [...combined.values()].sort((a, b) => Number(a.ts) - Number(b.ts));
    }

    return NextResponse.json(
      {
        history: history.docs.map((item) => ({ id: item.id, ...item.data() })),
        curve,
        curveMeta: {
          totalPointsScanned: totalCount,
          chartPoints: curve.length,
          complete: curveComplete,
          firstTs: allCurvePoints.length ? allCurvePoints[0].ts : null,
          lastTs: allCurvePoints.length ? allCurvePoints[allCurvePoints.length - 1].ts : null,
        },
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
