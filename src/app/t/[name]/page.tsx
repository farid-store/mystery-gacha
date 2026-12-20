import { redirect } from "next/navigation";
import { TerminalFrame } from "@/components/TerminalFrame";
import AccountDashboard from "@/components/AccountDashboard";
import { requireTradingToolAccess } from "@/lib/server/trading-tool-access";

export const dynamic = "force-dynamic";

export default async function TradingToolPage({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!/^[a-z0-9-]{1,40}$/.test(name)) return <div className="gb-page">Modul tidak ditemukan.</div>;

  if (name === "account-dashboard") {
    await requireTradingToolAccess(name);
    return <AccountDashboard />;
  }

  return <TerminalFrame name={name} />;
}
