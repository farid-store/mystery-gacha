import { TerminalFrame } from "@/components/TerminalFrame";
import TerminalChartWorkspace from "@/components/TerminalChartWorkspace";
import AccountDashboard from "@/components/AccountDashboard";
import MarketAnalysisWorkspace from "@/components/MarketAnalysisWorkspace";
import BacktestLabWorkspace from "@/components/BacktestLabWorkspace";
import TradingJournalWorkspace from "@/components/TradingJournalWorkspace";
import SignalCenterWorkspace from "@/components/SignalCenterWorkspace";
import NewsWorkspace from "@/components/NewsWorkspace";
import PerformanceWorkspace from "@/components/PerformanceWorkspace";
import RiskComplianceWorkspace from "@/components/RiskComplianceWorkspace";
import TradeManagementWorkspace from "@/components/TradeManagementWorkspace";
import AccountManagerWorkspace from "@/components/AccountManagerWorkspace";
import CommandIntelligenceWorkspace from "@/components/CommandIntelligenceWorkspace";
import ShareCenterWorkspace from "@/components/ShareCenterWorkspace";
import PayoutWalletWorkspace from "@/components/PayoutWalletWorkspace";
import QuantumDOMWorkspace from "@/components/QuantumDOMWorkspace";
import { requireTradingToolAccess } from "@/lib/server/trading-tool-access";

export const dynamic = "force-dynamic";

export default async function TradingToolPage({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!/^[a-z0-9-]{1,40}$/.test(name)) return <div className="gb-page">Modul tidak ditemukan.</div>;

  if (name === "terminal-chart") {
    await requireTradingToolAccess(name);
    return <TerminalChartWorkspace />;
  }

  if (name === "market-analysis") {
    await requireTradingToolAccess(name);
    return <MarketAnalysisWorkspace />;
  }

  if (name === "backtest-lab") {
    await requireTradingToolAccess(name);
    return <BacktestLabWorkspace />;
  }

  if (name === "trading-journal") {
    await requireTradingToolAccess(name);
    return <TradingJournalWorkspace />;
  }

  if (name === "signal-center") {
    await requireTradingToolAccess(name);
    return <SignalCenterWorkspace />;
  }

  if (name === "news") {
    await requireTradingToolAccess(name);
    return <NewsWorkspace />;
  }

  if (name === "performance") {
    await requireTradingToolAccess(name);
    return <PerformanceWorkspace />;
  }

  if (name === "risk-compliance") {
    await requireTradingToolAccess(name);
    return <RiskComplianceWorkspace />;
  }

  if (name === "trade-management") {
    await requireTradingToolAccess(name);
    return <TradeManagementWorkspace />;
  }

  if (name === "account-manager") {
    await requireTradingToolAccess(name);
    return <AccountManagerWorkspace />;
  }

  if (name === "command-intelligence") {
    await requireTradingToolAccess(name);
    return <CommandIntelligenceWorkspace />;
  }

  if (name === "share-center") {
    await requireTradingToolAccess(name);
    return <ShareCenterWorkspace />;
  }

  if (name === "payout-wallet") {
    await requireTradingToolAccess(name);
    return <PayoutWalletWorkspace />;
  }

  if (name === "quantum-dom") {
    await requireTradingToolAccess(name);
    return <QuantumDOMWorkspace />;
  }

  if (name === "account-dashboard") {
    await requireTradingToolAccess(name);
    return <AccountDashboard />;
  }

  return <TerminalFrame name={name} />;
}
