"use client";

import { useEffect, useMemo, useState } from "react";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { app } from "@/lib/firebase/client";
import { useAuth } from "@/lib/auth/AuthProvider";
import styles from "./AccountDashboard.module.css";

type Row = Record<string, any> & { id: string };
type ReadMode = "eco" | "ultra" | "realtime";
type DashboardData = {
  history: Row[];
  curve: Row[];
  signals: Row[];
  daily: Row[];
  commands: Row[];
  news: Row[];
  bars: Row[];
};

const EMPTY_DATA: DashboardData = {
  history: [],
  curve: [],
  signals: [],
  daily: [],
  commands: [],
  news: [],
  bars: [],
};

const db = getFirestore(app);

function numeric(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function millis(value: any): number {
  if (value && typeof value.toMillis === "function") return value.toMillis();
  if (value && typeof value.seconds === "number") return value.seconds * 1000;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value < 100000000000 ? value * 1000 : value;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function rowsFromSnapshot(snapshot: any): Row[] {
  return snapshot.docs.map((item: any) => ({ id: item.id, ...item.data() }));
}

function readMode(): ReadMode {
  try {
    const value = window.localStorage.getItem("fx_eco");
    if (value === "ultra" || value === "realtime" || value === "eco") return value;
  } catch {}
  return "eco";
}

function pollingIntervals(mode: ReadMode) {
  if (mode === "ultra") return { account: 90000, accounts: 300000, slow: 300000 };
  return { account: 30000, accounts: 120000, slow: 120000 };
}

function chooseAccount(accounts: Row[], mode: ReadMode): Row | null {
  if (!accounts.length) return null;
  const pollSeconds = mode === "eco" ? 30 : mode === "ultra" ? 90 : 0;
  const liveWindow = (20 + pollSeconds) * 1000;
  return [...accounts].sort((a, b) => {
    const aUpdated = millis(a.updatedAt);
    const bUpdated = millis(b.updatedAt);
    const aLive = aUpdated > 0 && Date.now() - aUpdated <= liveWindow;
    const bLive = bUpdated > 0 && Date.now() - bUpdated <= liveWindow;
    if (aLive !== bLive) return aLive ? -1 : 1;
    if (aUpdated !== bUpdated) return bUpdated - aUpdated;
    return a.id.localeCompare(b.id);
  })[0];
}

function displayName(account: Row | null) {
  if (!account) return "Akun belum tersedia";
  return String(account.accountLabel || account.name || ("MT5 " + account.id));
}

function formatMoney(value: number | null, currency = "USD") {
  if (value === null) return "—";
  try {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: /^[A-Z]{3}$/.test(currency) ? currency : "USD",
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return value.toLocaleString("id-ID", { maximumFractionDigits: 2 }) + " " + currency;
  }
}

function formatNumber(value: number | null, digits = 2) {
  if (value === null) return "—";
  return value.toLocaleString("id-ID", { maximumFractionDigits: digits });
}

function formatDate(value: any) {
  const time = millis(value);
  if (!time) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(time) + " WIB";
}

function accountFreshness(account: Row | null) {
  if (!account) return { label: "NO ACCOUNT", tone: "offline" as const, age: null as number | null };
  const receivedAt = millis(account.receivedAt);
  if (!receivedAt) return { label: "NO SNAPSHOT", tone: "offline" as const, age: null as number | null };
  const age = Math.max(0, Math.floor((Date.now() - receivedAt) / 1000));
  if (age <= 20) return { label: "LIVE", tone: "live" as const, age };
  if (age <= 60) return { label: "STALE", tone: "stale" as const, age };
  return { label: "OFFLINE", tone: "offline" as const, age };
}

function accountValue(account: Row | null, key: string): number | null {
  if (!account) return null;
  const nested = account.account && typeof account.account === "object" ? account.account : {};
  return numeric(account[key] ?? nested[key]);
}

function balanceValue(account: Row | null, lastCurve: Row | undefined): number | null {
  const balance = accountValue(account, "balance");
  if (balance !== null) return balance;
  const equity = accountValue(account, "equity");
  const floating = accountValue(account, "floatingProfit");
  if (equity !== null && floating !== null) return equity - floating;
  return numeric(lastCurve?.balance);
}

function calculateStats(history: Row[], fallback: Record<string, any> | undefined) {
  if (!history.length) return fallback ?? null;
  const closed = history.filter((row) => numeric(row.netProfit) !== null);
  const wins = closed.filter((row) => Number(row.netProfit) > 0);
  const losses = closed.filter((row) => Number(row.netProfit) < 0);
  const grossWin = wins.reduce((sum, row) => sum + Number(row.netProfit), 0);
  const grossLoss = Math.abs(losses.reduce((sum, row) => sum + Number(row.netProfit), 0));
  const net = closed.reduce((sum, row) => sum + Number(row.netProfit), 0);
  const durations = closed.map((row) => numeric(row.durationSec)).filter((v): v is number => v !== null);
  return {
    trades: closed.length,
    wins: wins.length,
    losses: losses.length,
    winRate: closed.length ? (wins.length / closed.length) * 100 : null,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? null : null,
    netProfit: net,
    grossWin,
    grossLoss,
    averageWin: wins.length ? grossWin / wins.length : null,
    averageLoss: losses.length ? grossLoss / losses.length : null,
    averageDuration: durations.length ? durations.reduce((sum, value) => sum + value, 0) / durations.length : null,
    volume: closed.reduce((sum, row) => sum + (numeric(row.volume) ?? 0), 0),
    _source: "history",
  };
}

function listValue(value: unknown): Row[] {
  if (Array.isArray(value)) return value.map((item, index) => ({
    id: String(item?.ticket ?? item?.id ?? index),
    ...(item && typeof item === "object" ? item : { value: item }),
  }));
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, any>).map(([id, item]) => ({
      id,
      ...(item && typeof item === "object" ? item : { value: item }),
    }));
  }
  return [];
}

function mergeRows(existing: Row[], incoming: Row[], field: string, direction: "asc" | "desc", cap: number) {
  const map = new Map<string, Row>();
  existing.forEach((row) => map.set(row.id, row));
  incoming.forEach((row) => map.set(row.id, { ...(map.get(row.id) ?? {}), ...row }));
  return [...map.values()]
    .sort((a, b) => {
      const delta = millis(a[field]) - millis(b[field]);
      return direction === "asc" ? delta : -delta;
    })
    .slice(direction === "asc" ? -cap : 0, direction === "asc" ? undefined : cap);
}

function chartPoints(points: Row[]) {
  const values = points.map((point) => numeric(point.equity) ?? numeric(point.balance)).filter((value): value is number => value !== null);
  if (values.length < 2) return "";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  return values.map((value, index) => {
    const x = (index / (values.length - 1)) * 1000;
    const y = 135 - ((value - min) / range) * 110;
    return x.toFixed(1) + "," + y.toFixed(1);
  }).join(" ");
}

function positionSide(position: Row) {
  const raw = String(position.type ?? position.side ?? position.cmd ?? "").toLowerCase();
  if (raw.includes("buy") || raw === "0") return "BUY";
  if (raw.includes("sell") || raw === "1") return "SELL";
  return raw ? raw.toUpperCase() : "—";
}

export default function AccountDashboard() {
  const { user, loading: authLoading } = useAuth();
  const [mode, setMode] = useState<ReadMode>("eco");
  const [accounts, setAccounts] = useState<Row[]>([]);
  const [account, setAccount] = useState<Row | null>(null);
  const [accountId, setAccountId] = useState("");
  const [data, setData] = useState<DashboardData>(EMPTY_DATA);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(true);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    setMode(readMode());
    const clock = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(clock);
  }, []);

  const selectedAccount = useMemo(() => chooseAccount(accounts, mode), [accounts, mode, now]);
  useEffect(() => {
    if (!selectedAccount) {
      setAccountId("");
      return;
    }
    setAccountId(selectedAccount.id);
    try {
      window.localStorage.setItem("faridfx_last_account", selectedAccount.id);
    } catch {}
  }, [selectedAccount]);

  useEffect(() => {
    if (!user || authLoading) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setAccountsLoading(true);
    setError("");

    const refreshAccounts = async () => {
      try {
        const snapshot = await getDocs(collection(db, "accounts"));
        if (!stopped) setAccounts(rowsFromSnapshot(snapshot));
      } catch (cause) {
        if (!stopped) setError("Tidak dapat membaca daftar akun MT5. Periksa akses Firestore akun ini.");
      } finally {
        if (!stopped) setAccountsLoading(false);
      }
    };

    if (mode === "realtime") {
      const unsubscribe = onSnapshot(
        collection(db, "accounts"),
        (snapshot) => {
          if (!stopped) {
            setAccounts(rowsFromSnapshot(snapshot));
            setAccountsLoading(false);
          }
        },
        () => {
          if (!stopped) {
            setError("Koneksi daftar akun Firestore gagal.");
            setAccountsLoading(false);
          }
        }
      );
      return () => {
        stopped = true;
        unsubscribe();
      };
    }

    const intervals = pollingIntervals(mode);
    const tick = async () => {
      if (document.visibilityState === "visible") await refreshAccounts();
      if (!stopped) timer = setTimeout(tick, intervals.accounts);
    };
    void refreshAccounts();
    timer = setTimeout(tick, intervals.accounts);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void refreshAccounts();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [user, authLoading, mode]);

  useEffect(() => {
    if (!user || authLoading || !accountId) {
      setAccount(null);
      setData(EMPTY_DATA);
      setDataLoading(!authLoading && Boolean(user));
      return;
    }

    let stopped = false;
    let accountTimer: ReturnType<typeof setTimeout> | undefined;
    let slowTimer: ReturnType<typeof setTimeout> | undefined;
    let accountBusy = false;
    let slowBusy = false;
    let cache: DashboardData = { history: [], curve: [], signals: [], daily: [], commands: [], news: [], bars: [] };
    const accountRef = doc(db, "accounts", accountId);
    const intervals = pollingIntervals(mode);
    setDataLoading(true);
    setError("");
    setData(EMPTY_DATA);

    const refreshAccount = async () => {
      if (accountBusy || stopped) return;
      accountBusy = true;
      try {
        const snapshot = await getDoc(accountRef);
        if (!stopped) setAccount(snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as Row) : null);
      } catch {
        if (!stopped) setError("Snapshot akun tidak dapat dimuat dari Firestore.");
      } finally {
        accountBusy = false;
      }
    };

    const refreshSlow = async () => {
      if (slowBusy || stopped) return;
      slowBusy = true;
      try {
        const historyRef = collection(db, "accounts", accountId, "history");
        const curveRef = collection(db, "accounts", accountId, "equityCurve");
        const signalsRef = collection(db, "accounts", accountId, "signals");
        const dailyRef = collection(db, "accounts", accountId, "dailyPnl");
        const commandRef = collection(db, "accounts", accountId, "commands");
        const newsRef = collection(db, "accounts", accountId, "newsEvents");
        const barsRef = collection(db, "accounts", accountId, "marketBars");

        const readIncremental = async (
          key: "history" | "curve" | "signals",
          ref: any,
          field: string,
          direction: "asc" | "desc",
          initialSize: number,
          cap: number,
          pollSize: number
        ) => {
          const previous = cache[key];
          let snapshot: any;
          if (!previous.length) {
            const constraints = direction === "asc"
              ? [orderBy(field, direction), limitToLast(initialSize)]
              : [orderBy(field, direction), limit(initialSize)];
            snapshot = await getDocs(query(ref, ...constraints));
          } else {
            const newest = previous.reduce((best, row) =>
              millis(row[field]) > millis(best[field]) ? row : best, previous[0]);
            const marker = newest[field];
            const constraints = direction === "asc"
              ? [where(field, ">=", marker), orderBy(field, direction), limit(pollSize)]
              : [where(field, ">=", marker), orderBy(field, direction), limit(pollSize)];
            snapshot = await getDocs(query(ref, ...constraints));
          }
          const incoming = rowsFromSnapshot(snapshot);
          const merged = mergeRows(previous, incoming, field, direction, cap);
          cache = { ...cache, [key]: merged };
          return merged;
        };

        const [history, curve, signals, dailySnapshot, commandSnapshot, newsSnapshot, barsSnapshot] = await Promise.all([
          readIncremental("history", historyRef, "closeTime", "desc", 4000, 5000, 500),
          readIncremental("curve", curveRef, "ts", "asc", 1000, 1000, 500),
          readIncremental("signals", signalsRef, "ts", "desc", 300, 300, 300),
          getDocs(cache.daily.length
            ? query(dailyRef, orderBy("date", "desc"), limit(8))
            : query(dailyRef, orderBy("date", "asc"))),
          getDocs(query(commandRef, orderBy("createdAt", "desc"), limit(15))),
          getDocs(query(newsRef, orderBy("time", "desc"), limit(60))),
          getDocs(query(barsRef, orderBy("time", "desc"), limit(60))),
        ]);

        const dailyIncoming = rowsFromSnapshot(dailySnapshot);
        const daily = mergeRows(cache.daily, dailyIncoming, "date", "asc", 10000);
        const news = rowsFromSnapshot(newsSnapshot).reverse();
        const bars = rowsFromSnapshot(barsSnapshot);
        const commands = rowsFromSnapshot(commandSnapshot);
        cache = { ...cache, daily, news, bars, commands };
        if (!stopped) {
          setData({ history, curve, signals, daily, commands, news, bars });
          setDataLoading(false);
        }
      } catch {
        if (!stopped) {
          setError("Sebagian data akun gagal dimuat. Data yang tidak tersedia tidak akan ditampilkan sebagai nol.");
          setDataLoading(false);
        }
      } finally {
        slowBusy = false;
      }
    };

    if (mode === "realtime") {
      let remaining = 8;
      const ready = () => {
        remaining -= 1;
        if (remaining <= 0 && !stopped) setDataLoading(false);
      };
      const subscriptions = [
        onSnapshot(accountRef, (snapshot) => {
          if (!stopped) setAccount(snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as Row) : null);
          ready();
        }, () => {
          if (!stopped) setError("Snapshot akun tidak dapat dimuat dari Firestore.");
          ready();
        }),
        onSnapshot(query(collection(db, "accounts", accountId, "history"), orderBy("closeTime", "desc"), limit(4000)), (snapshot) => {
          if (!stopped) setData((current) => ({ ...current, history: rowsFromSnapshot(snapshot) }));
          ready();
        }, () => { if (!stopped) setError("Riwayat trade gagal dimuat."); ready(); }),
        onSnapshot(query(collection(db, "accounts", accountId, "equityCurve"), orderBy("ts", "asc"), limitToLast(1000)), (snapshot) => {
          if (!stopped) setData((current) => ({ ...current, curve: rowsFromSnapshot(snapshot) }));
          ready();
        }, () => { if (!stopped) setError("Equity curve gagal dimuat."); ready(); }),
        onSnapshot(query(collection(db, "accounts", accountId, "signals"), orderBy("ts", "desc"), limit(600)), (snapshot) => {
          if (!stopped) setData((current) => ({ ...current, signals: rowsFromSnapshot(snapshot) }));
          ready();
        }, () => { if (!stopped) setError("Signal log gagal dimuat."); ready(); }),
        onSnapshot(query(collection(db, "accounts", accountId, "dailyPnl"), orderBy("date", "asc")), (snapshot) => {
          if (!stopped) setData((current) => ({ ...current, daily: rowsFromSnapshot(snapshot) }));
          ready();
        }, () => { if (!stopped) setError("Daily P/L gagal dimuat."); ready(); }),
        onSnapshot(query(collection(db, "accounts", accountId, "commands"), orderBy("createdAt", "desc"), limit(15)), (snapshot) => {
          if (!stopped) setData((current) => ({ ...current, commands: rowsFromSnapshot(snapshot) }));
          ready();
        }, () => { if (!stopped) setError("Riwayat command gagal dimuat."); ready(); }),
        onSnapshot(query(collection(db, "accounts", accountId, "newsEvents"), orderBy("time", "asc")), (snapshot) => {
          if (!stopped) setData((current) => ({ ...current, news: rowsFromSnapshot(snapshot) }));
          ready();
        }, () => { if (!stopped) setError("News events gagal dimuat."); ready(); }),
        onSnapshot(query(collection(db, "accounts", accountId, "marketBars"), orderBy("time", "desc"), limit(60)), (snapshot) => {
          if (!stopped) setData((current) => ({ ...current, bars: rowsFromSnapshot(snapshot) }));
          ready();
        }, () => { if (!stopped) setError("OHLC market context gagal dimuat."); ready(); }),
      ];
      return () => {
        stopped = true;
        subscriptions.forEach((unsubscribe) => unsubscribe());
      };
    }

    const pollAccount = async () => {
      if (document.visibilityState === "visible") await refreshAccount();
      if (!stopped) accountTimer = setTimeout(pollAccount, intervals.account);
    };
    const pollSlow = async () => {
      if (document.visibilityState === "visible") await refreshSlow();
      if (!stopped) slowTimer = setTimeout(pollSlow, intervals.slow);
    };

    void refreshAccount();
    void refreshSlow();
    accountTimer = setTimeout(pollAccount, intervals.account);
    slowTimer = setTimeout(pollSlow, intervals.slow);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void refreshAccount();
        void refreshSlow();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stopped = true;
      if (accountTimer) clearTimeout(accountTimer);
      if (slowTimer) clearTimeout(slowTimer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [user, authLoading, accountId, mode]);

  const freshness = accountFreshness(account);
  const currency = String(account?.currency || "USD");
  const balance = balanceValue(account, data.curve[data.curve.length - 1]);
  const equity = accountValue(account, "equity");
  const floating = accountValue(account, "floatingProfit");
  const margin = accountValue(account, "margin");
  const marginFree = accountValue(account, "marginFree");
  const marginLevel = accountValue(account, "marginLevel");
  const positions = listValue(account?.positions);
  const pendingOrders = listValue(account?.pendingOrders);
  const stats = calculateStats(data.history, account?.stats);
  const curve = chartPoints(data.curve);
  const recentTrades = data.history.slice(0, 6);
  const recentCommands = data.commands.slice(0, 4);
  const selected = accounts.find((item) => item.id === accountId) ?? selectedAccount;
  const fingerprint = account
    ? [account.login ?? account.id, account.server ?? "", account.company ?? "", account.currency ?? "", account.leverage ?? "", account.eaVersion ?? ""].join(" | ")
    : "Menunggu snapshot akun";

  if (authLoading || accountsLoading) {
    return (
      <div className={styles.loadingPage}>
        <span className={styles.loadingMark} />
        <span>Menyiapkan Account Dashboard...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <div className={styles.loadingPage}>
        <h1>Login diperlukan</h1>
        <p>Silakan masuk kembali untuk membuka Account Dashboard.</p>
      </div>
    );
  }

  return (
    <div className={styles.dashboard}>
      <div className={styles.heading}>
        <div>
          <div className={styles.eyebrow}>GOLDEN BREAK CAPITAL / ACCOUNT INTELLIGENCE</div>
          <h1>Account Dashboard</h1>
          <p>Ringkasan akun MT5, kondisi modal, performa, dan kesehatan koneksi dalam satu ruang kerja.</p>
        </div>
        <div className={styles.headingMeta}>
          <span className={styles.modeTag}>{mode.toUpperCase()} DATA MODE</span>
          <span className={styles.lastSync}>Last sync: {formatDate(account?.receivedAt)}</span>
        </div>
      </div>

      {error ? <div className={styles.errorBanner}>{error}</div> : null}

      {!accountId && !accountsLoading ? (
        <div className={styles.emptyState}>
          <div className={styles.emptyIcon}>◎</div>
          <h2>Belum ada akun MT5 terhubung</h2>
          <p>Dashboard akan menampilkan akun secara otomatis setelah data diterima melalui integrasi MT5.</p>
        </div>
      ) : (
        <>
          <section className={styles.accountBar}>
            <div className={styles.accountIdentity}>
              <span className={styles.accountGlyph}>GB</span>
              <div>
                <span className={styles.label}>ACTIVE ACCOUNT</span>
                <strong>{displayName(selected ?? account)}</strong>
                <span className={styles.accountMeta}>
                  {String(account?.login ?? accountId)} · {String(account?.company ?? "Broker belum tersedia")} · {String(account?.server ?? "Server belum tersedia")}
                </span>
              </div>
            </div>
            <div className={styles.connection}>
              <span className={styles.statusDot + " " + styles[freshness.tone]} />
              <div>
                <strong>{freshness.label}</strong>
                <span>{freshness.age === null ? "Belum menerima snapshot" : "Snapshot " + freshness.age + " detik lalu"}</span>
              </div>
            </div>
            <div className={styles.accountFacts}>
              <span>{String(account?.currency || "—")}</span>
              <span>1:{String(account?.leverage ?? "—")}</span>
              <span>EA {String(account?.eaVersion ?? "—")}</span>
            </div>
          </section>

          <section className={styles.kpis}>
            <article className={styles.kpiCard}>
              <span className={styles.label}>BALANCE</span>
              <strong>{formatMoney(balance, currency)}</strong>
              <span className={styles.kpiFoot}>Account balance</span>
            </article>
            <article className={styles.kpiCard}>
              <span className={styles.label}>EQUITY</span>
              <strong>{formatMoney(equity, currency)}</strong>
              <span className={styles.kpiFoot}>Balance + floating result</span>
            </article>
            <article className={styles.kpiCard}>
              <span className={styles.label}>FLOATING P/L</span>
              <strong className={floating !== null && floating < 0 ? styles.negative : styles.positive}>{formatMoney(floating, currency)}</strong>
              <span className={styles.kpiFoot}>{positions.length} open positions</span>
            </article>
            <article className={styles.kpiCard}>
              <span className={styles.label}>FREE MARGIN</span>
              <strong>{formatMoney(marginFree, currency)}</strong>
              <span className={styles.kpiFoot}>Margin used: {formatMoney(margin, currency)}</span>
            </article>
          </section>

          <section className={styles.mainGrid}>
            <article className={styles.panel + " " + styles.performancePanel}>
              <div className={styles.panelHeader}>
                <div>
                  <span className={styles.label}>ACCOUNT PERFORMANCE</span>
                  <h2>Equity development</h2>
                </div>
                <span className={styles.panelMeta}>Last {data.curve.length.toLocaleString("id-ID")} points</span>
              </div>
              {curve ? (
                <div className={styles.chartWrap}>
                  <svg viewBox="0 0 1000 150" role="img" aria-label="Grafik equity curve">
                    <defs>
                      <linearGradient id="gbEquityLine" x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0%" stopColor="#d8b76e" stopOpacity=".24" />
                        <stop offset="100%" stopColor="#d8b76e" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <polygon points={"0,150 " + curve + " 1000,150"} fill="url(#gbEquityLine)" />
                    <polyline points={curve} fill="none" stroke="#d8b76e" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
              ) : (
                <div className={styles.chartEmpty}>Equity curve belum memiliki cukup titik data.</div>
              )}
              <div className={styles.performanceStats}>
                <div><span>NET PROFIT</span><strong>{formatMoney(numeric(stats?.netProfit), currency)}</strong></div>
                <div><span>WIN RATE</span><strong>{stats?.winRate === null || stats?.winRate === undefined ? "—" : formatNumber(numeric(stats.winRate), 1) + "%"}</strong></div>
                <div><span>PROFIT FACTOR</span><strong>{stats?.profitFactor === null || stats?.profitFactor === undefined ? "—" : formatNumber(numeric(stats.profitFactor), 2)}</strong></div>
                <div><span>CLOSED TRADES</span><strong>{formatNumber(numeric(stats?.trades ?? stats?.totalTrades), 0)}</strong></div>
              </div>
              {stats?._source === "history" ? (
                <span className={styles.sourceNote}>Dihitung dari closed history yang berhasil dimuat (maks. 4.000 record).</span>
              ) : (
                <span className={styles.sourceNote}>History kosong; statistik memakai snapshot account.stats jika tersedia.</span>
              )}
            </article>

            <article className={styles.panel + " " + styles.healthPanel}>
              <div className={styles.panelHeader}>
                <div>
                  <span className={styles.label}>ACCOUNT HEALTH</span>
                  <h2>Risk & connection</h2>
                </div>
                <span className={styles.healthPill + " " + styles[freshness.tone]}>{freshness.label}</span>
              </div>
              <div className={styles.healthRows}>
                <div><span>Margin level</span><strong>{marginLevel === null ? "—" : formatNumber(marginLevel, 2) + "%"}</strong></div>
                <div><span>Daily loss limit</span><strong>{account?.dailyLossLimitPct == null ? "—" : formatNumber(numeric(account.dailyLossLimitPct), 2) + "%"}</strong></div>
                <div><span>Overall loss limit</span><strong>{account?.overallLossLimitPct == null ? "—" : formatNumber(numeric(account.overallLossLimitPct), 2) + "%"}</strong></div>
                <div><span>Risk per position</span><strong>{account?.riskPerPositionPct == null ? "—" : formatNumber(numeric(account.riskPerPositionPct), 2) + "%"}</strong></div>
                <div><span>EA status</span><strong>{account?.eaEnabled === true ? "ENABLED" : account?.eaEnabled === false ? "DISABLED" : "—"}</strong></div>
                <div><span>Sync status</span><strong>{account?.syncEnabled === true ? "ON" : account?.syncEnabled === false ? "OFF" : "—"}</strong></div>
              </div>
              <div className={styles.fingerprint}>
                <span>SNAPSHOT IDENTITY</span>
                <p>{fingerprint}</p>
              </div>
            </article>
          </section>

          <section className={styles.lowerGrid}>
            <article className={styles.panel}>
              <div className={styles.panelHeader}>
                <div>
                  <span className={styles.label}>LIVE EXPOSURE</span>
                  <h2>Open positions <span className={styles.count}>{positions.length}</span></h2>
                </div>
                <span className={styles.panelMeta}>{pendingOrders.length} pending orders</span>
              </div>
              {positions.length ? (
                <div className={styles.tableWrap}>
                  <table>
                    <thead><tr><th>SYMBOL</th><th>TYPE</th><th>VOLUME</th><th>OPEN PRICE</th><th>SL / TP</th><th>FLOATING P/L</th></tr></thead>
                    <tbody>
                      {positions.slice(0, 6).map((position) => {
                        const pnl = numeric(position.profit ?? position.floatingProfit);
                        return (
                          <tr key={position.id}>
                            <td><strong>{String(position.symbol ?? "—")}</strong><small>#{String(position.ticket ?? position.id)}</small></td>
                            <td><span className={styles.side + " " + (positionSide(position) === "BUY" ? styles.buy : positionSide(position) === "SELL" ? styles.sell : "")}>{positionSide(position)}</span></td>
                            <td>{formatNumber(numeric(position.volume ?? position.lot), 2)}</td>
                            <td>{formatNumber(numeric(position.openPrice ?? position.priceOpen), 3)}</td>
                            <td>{formatNumber(numeric(position.sl), 3)} / {formatNumber(numeric(position.tp), 3)}</td>
                            <td className={pnl !== null && pnl < 0 ? styles.negative : styles.positive}>{formatMoney(pnl, currency)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className={styles.tableEmpty}>Tidak ada posisi terbuka pada snapshot yang diterima.</div>
              )}
            </article>

            <article className={styles.panel}>
              <div className={styles.panelHeader}>
                <div>
                  <span className={styles.label}>RECENT ACTIVITY</span>
                  <h2>Closed trades</h2>
                </div>
                <span className={styles.panelMeta}>{data.history.length.toLocaleString("id-ID")} loaded</span>
              </div>
              {recentTrades.length ? (
                <div className={styles.tradeList}>
                  {recentTrades.map((trade) => {
                    const pnl = numeric(trade.netProfit);
                    return (
                      <div className={styles.tradeRow} key={trade.id}>
                        <div>
                          <strong>{String(trade.symbol ?? "Trade")}</strong>
                          <span>{String(trade.type ?? "—")} · {formatDate(trade.closeTime)}</span>
                        </div>
                        <strong className={pnl !== null && pnl < 0 ? styles.negative : styles.positive}>{formatMoney(pnl, currency)}</strong>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className={styles.tableEmpty}>Belum ada closed trade pada data yang berhasil dimuat.</div>
              )}
              {recentCommands.length ? (
                <div className={styles.commandBlock}>
                  <span className={styles.label}>LATEST EA COMMAND</span>
                  {recentCommands.slice(0, 2).map((command) => (
                    <div className={styles.commandRow} key={command.id}>
                      <span>{String(command.action ?? "Command")}</span>
                      <strong>{String(command.status ?? "—").toUpperCase()}</strong>
                    </div>
                  ))}
                </div>
              ) : null}
            </article>
          </section>

          <footer className={styles.dataFooter}>
            <span>Source: Firestore account snapshot and account subcollections</span>
            <span>Updated {formatDate(account?.updatedAt)} · {dataLoading ? "Loading data…" : "Data state ready"}</span>
          </footer>
        </>
      )}
    </div>
  );
}
