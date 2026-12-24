import { NextResponse } from "next/server";
import { mt5SourceDb } from "@/lib/firebase/mt5-source-admin";
import { verifyMt5ApiAccess } from "@/lib/server/mt5-source-access";

export const dynamic = "force-dynamic";

const HISTORY_SCAN_LIMIT = 50000;
const HISTORY_PAGE_SIZE = 1000;

function toNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function dayKey(row: Record<string, any>): string {
  if (typeof row.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(row.day)) return row.day;
  const closeTime = toNumber(row.closeTime);
  if (!closeTime) return "";
  return new Date(closeTime < 100000000000 ? closeTime * 1000 : closeTime).toISOString().slice(0, 10);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ accountId: string }> }
) {
  const requestUrl = new URL(request.url);
  const part = requestUrl.searchParams.get("part");
  const access = await verifyMt5ApiAccess(
    part === "journal" ? "trading-journal" : part === "signals" ? "signal-center" : part === "news" ? "news" : part === "performance" || part === "performance-incremental" ? "performance" : part === "risk" ? "risk-compliance" : part === "trade-management" ? "trade-management" : part === "command-intelligence" ? "command-intelligence" : part === "share-center" ? "share-center" : "account-dashboard"
  );
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const { accountId } = await context.params;
  if (!/^[A-Za-z0-9._-]{1,128}$/.test(accountId)) {
    return NextResponse.json({ error: "invalid_account_id" }, { status: 400 });
  }

  try {
    const db = mt5SourceDb();
    // Every member who passes verifyMt5ApiAccess reads this same shared
    // admin-owned MT5 source. Do not scope account IDs to a member UID.
    const accountRef = db.collection("accounts").doc(accountId);
    if (part === "snapshot") {
      const account = await accountRef.get();
      return NextResponse.json(
        { account: account.exists ? { id: account.id, ...account.data() } : null },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }

    const historyRef = accountRef.collection("history");
    if (part === "journal") {
      const recentHistory = await historyRef.orderBy("closeTime", "desc").limit(80).get();
      return NextResponse.json(
        { history: recentHistory.docs.map((item) => ({ id: item.id, ...item.data() })) },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }
    if (part === "signals") {
      const [account, signalSnapshot] = await Promise.all([
        accountRef.get(),
        accountRef.collection("signals").orderBy("ts", "desc").limit(600).get(),
      ]);
      return NextResponse.json(
        {
          account: account.exists ? { id: account.id, ...account.data() } : null,
          signals: signalSnapshot.docs.map((item) => ({ id: item.id, ...item.data() })),
        },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }
    if (part === "news") {
      const [account, eventSnapshot] = await Promise.all([
        accountRef.get(),
        accountRef.collection("newsEvents").orderBy("time", "desc").limit(100).get(),
      ]);
      return NextResponse.json(
        {
          account: account.exists ? { id: account.id, ...account.data() } : null,
          events: eventSnapshot.docs.map((item) => ({ id: item.id, ...item.data() })),
        },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }
    if (part === "command-intelligence") {
      const [account, historySnapshot, commandSnapshot, signalSnapshot, dailySnapshot] = await Promise.all([
        accountRef.get(),
        historyRef.orderBy("closeTime", "desc").limit(2000).get(),
        accountRef.collection("commands").orderBy("createdAt", "desc").limit(100).get(),
        accountRef.collection("signals").orderBy("ts", "desc").limit(300).get(),
        accountRef.collection("dailyPnl").orderBy("date", "desc").limit(120).get(),
      ]);
      return NextResponse.json(
        {
          account: account.exists ? { id: account.id, ...account.data() } : null,
          history: historySnapshot.docs.map((item) => ({ id: item.id, ...item.data() })),
          commands: commandSnapshot.docs.map((item) => ({ id: item.id, ...item.data() })),
          signals: signalSnapshot.docs.map((item) => ({ id: item.id, ...item.data() })),
          dailyPnl: dailySnapshot.docs.map((item) => ({ id: item.id, ...item.data() })),
          meta: { historyScanned: historySnapshot.size, historyLimit: 2000 },
        },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }
    if (part === "share-center") {
      const [account, history, dailyPnl] = await Promise.all([
        accountRef.get(),
        historyRef.orderBy("closeTime", "desc").limit(5000).get(),
        accountRef.collection("dailyPnl").orderBy("date", "desc").limit(500).get(),
      ]);
      return NextResponse.json(
        {
          account: account.exists ? { id: account.id, ...account.data() } : null,
          history: history.docs.map((item) => ({ id: item.id, ...item.data() })),
          dailyPnl: dailyPnl.docs.map((item) => ({ id: item.id, ...item.data() })),
          meta: { historyScanned: history.size, historyLimit: 5000 },
        },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }
    if (part === "trade-management") {
      const [account, historySnapshot, commandSnapshot] = await Promise.all([
        accountRef.get(),
        historyRef.orderBy("closeTime", "desc").limit(1000).get(),
        accountRef.collection("commands").orderBy("createdAt", "desc").limit(100).get(),
      ]);
      return NextResponse.json(
        {
          account: account.exists ? { id: account.id, ...account.data() } : null,
          history: historySnapshot.docs.map((item) => ({ id: item.id, ...item.data() })),
          commands: commandSnapshot.docs.map((item) => ({ id: item.id, ...item.data() })),
          meta: { historyScanned: historySnapshot.size, historyLimit: 1000 },
        },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }
    if (part === "risk") {
      const [account, historyCount, newsSnapshot] = await Promise.all([
        accountRef.get(),
        historyRef.count().get(),
        accountRef.collection("newsEvents").orderBy("time", "desc").limit(500).get(),
      ]);
      const totalHistory = Number(historyCount.data().count || 0);
      const scanned = Math.min(totalHistory, HISTORY_SCAN_LIMIT);
      const historySnapshot = scanned ? await historyRef.orderBy("closeTime", "desc").limit(scanned).get() : null;
      return NextResponse.json(
        {
          account: account.exists ? { id: account.id, ...account.data() } : null,
          history: historySnapshot?.docs.map((item) => ({ id: item.id, ...item.data() })) ?? [],
          newsEvents: newsSnapshot.docs.map((item) => ({ id: item.id, ...item.data() })),
          meta: { historyComplete: totalHistory <= HISTORY_SCAN_LIMIT, scanned, totalHistory },
        },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }
    const equityRef = accountRef.collection("equityCurve");
    const dailyPnlRef = accountRef.collection("dailyPnl");
    const includePerformanceDetails = part === "performance" || part === "performance-incremental";
    const [recentHistory, commands, dailyPnlSnapshot, signalSnapshot, journalSnapshot] = await Promise.all([
      historyRef.orderBy("closeTime", "desc").limit(4000).get(),
      accountRef.collection("commands").orderBy("createdAt", "desc").limit(15).get(),
      dailyPnlRef.orderBy("date", "asc").get(),
      includePerformanceDetails
        ? accountRef.collection("signals").orderBy("ts", "desc").limit(600).get()
        : Promise.resolve(null),
      includePerformanceDetails
        ? accountRef.collection("journal").limit(500).get()
        : Promise.resolve(null),
    ]);

    const dailyPnlRows: Array<Record<string, any>> = dailyPnlSnapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
    const performanceSignals = signalSnapshot?.docs.map((item) => ({ id: item.id, ...item.data() })) ?? [];
    const performanceJournal = Object.fromEntries(
      (journalSnapshot?.docs ?? []).map((item) => [item.id, item.data()])
    );

    // Routine refreshes fetch recent snapshots and daily aggregates. The client
    // merges daily aggregates into its cached lifetime series.
    if (part === "incremental" || part === "performance-incremental") {
      const recentCurve = await equityRef.orderBy("ts", "asc").limitToLast(1000).get();
      return NextResponse.json(
        {
          history: recentHistory.docs.map((item) => ({ id: item.id, ...item.data() })),
          curve: recentCurve.docs.map((item) => ({ id: item.id, ...item.data() })),
          dailyPnl: dailyPnlRows,
          signals: performanceSignals,
          journalEntries: performanceJournal,
          curveMeta: { incremental: true },
          balanceMeta: { incremental: true },
          commands: commands.docs.map((item) => ({ id: item.id, ...item.data() })),
        },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }

    // Initial lifetime scan for actual MT5 equity snapshots.
    const EQUITY_PAGE_SIZE = 1000;
    const EQUITY_SCAN_LIMIT = 50000;
    const totalCountSnapshot = await equityRef.count().get();
    const totalCount = Number(totalCountSnapshot.data().count || 0);
    let allCurvePoints: Array<Record<string, any>> = [];
    const curveComplete = totalCount <= EQUITY_SCAN_LIMIT;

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
      const combined = new Map<string, Record<string, any>>();
      sampled.forEach((point) => combined.set(String(point.id), point));
      allCurvePoints.slice(-1000).forEach((point) => combined.set(String(point.id), point));
      curve = [...combined.values()].sort((a, b) => Number(a.ts) - Number(b.ts));
    }

    // dailyPnl is the efficient source for lifetime closed-trade performance.
    // Validate its trade count; if it is behind history, rebuild day totals
    // from the stored trade records (up to the explicit scan ceiling).
    const historyCountSnapshot = await historyRef.count().get();
    const totalHistory = Number(historyCountSnapshot.data().count || 0);

    // Read the complete closed-trade ledger in chronological pages. The client
    // uses every trade to build a transaction-by-transaction balance curve.
    const allHistoryRows: Array<Record<string, any>> = [];
    let historyPageCursor: any = null;
    while (allHistoryRows.length < totalHistory) {
      let historyQuery = historyRef.orderBy("closeTime", "asc").limit(
        Math.min(HISTORY_PAGE_SIZE, totalHistory - allHistoryRows.length)
      );
      if (historyPageCursor) historyQuery = historyQuery.startAfter(historyPageCursor);
      const historyPage = await historyQuery.get();
      if (historyPage.empty) break;
      historyPage.docs.forEach((item) => allHistoryRows.push({ id: item.id, ...item.data() }));
      historyPageCursor = historyPage.docs[historyPage.docs.length - 1];
      if (historyPage.size < HISTORY_PAGE_SIZE) break;
    }
    const completeHistoryRows = allHistoryRows
      .sort((a, b) => toNumber(a.closeTime) - toNumber(b.closeTime))
      .reverse();
    const dailyTradeCount = dailyPnlRows.reduce((sum, row) => sum + toNumber(row.trades), 0);
    let balanceDaily = dailyPnlRows;
    let balanceSource = "dailyPnl";
    let balanceScanned = dailyTradeCount;
    let balanceComplete = dailyTradeCount >= totalHistory;

    if (dailyTradeCount < totalHistory) {
      balanceSource = "history";
      balanceDaily = [];
      balanceScanned = 0;
      let unassignedHistory = 0;
      const dailyMap = new Map<string, { id: string; date: string; pnl: number; trades: number }>();
      let historyCursor: any = null;
      while (balanceScanned < Math.min(totalHistory, HISTORY_SCAN_LIMIT)) {
        let query = historyRef.orderBy("closeTime", "asc").limit(
          Math.min(HISTORY_PAGE_SIZE, Math.min(totalHistory, HISTORY_SCAN_LIMIT) - balanceScanned)
        );
        if (historyCursor) query = query.startAfter(historyCursor);
        const page = await query.get();
        if (page.empty) break;
        for (const item of page.docs) {
          const row = item.data() as Record<string, any>;
          const day = dayKey(row);
          if (!day) {
            unassignedHistory += 1;
            continue;
          }
          const existing = dailyMap.get(day) ?? { id: day, date: day, pnl: 0, trades: 0 };
          existing.pnl += toNumber(row.netProfit);
          existing.trades += 1;
          dailyMap.set(day, existing);
        }
        balanceScanned += page.size;
        historyCursor = page.docs[page.docs.length - 1];
        if (page.size < HISTORY_PAGE_SIZE) break;
      }
      balanceDaily = [...dailyMap.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
      balanceComplete = balanceScanned >= totalHistory && unassignedHistory === 0;
    }

    const accountSnapshot = await accountRef.get();
    const currentAccount = (accountSnapshot.exists ? accountSnapshot.data() : {}) as Record<string, any>;
    const balanceMeta = {
      source: balanceSource,
      totalHistory,
      scannedHistory: balanceScanned,
      dailyTradeCount,
      days: balanceDaily.length,
      complete: balanceComplete,
      firstDate: balanceDaily.length ? balanceDaily[0].date : null,
      lastDate: balanceDaily.length ? balanceDaily[balanceDaily.length - 1].date : null,
      anchor: currentAccount?.balance !== undefined && currentAccount?.balance !== null && Number.isFinite(Number(currentAccount.balance))
        ? "current-balance-minus-recorded-net-pnl"
        : "starting-balance-fallback",
    };

    return NextResponse.json(
      {
        history: completeHistoryRows,
        curve,
        dailyPnl: balanceDaily,
        signals: performanceSignals,
        journalEntries: performanceJournal,
        curveMeta: {
          totalPointsScanned: totalCount,
          chartPoints: curve.length,
          complete: curveComplete,
          firstTs: allCurvePoints.length ? allCurvePoints[0].ts : null,
          lastTs: allCurvePoints.length ? allCurvePoints[allCurvePoints.length - 1].ts : null,
        },
        balanceMeta,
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
