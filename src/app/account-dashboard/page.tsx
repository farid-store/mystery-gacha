import AccountDashboard from "@/components/AccountDashboard";
import { requireTradingToolAccess } from "@/lib/server/trading-tool-access";

export const dynamic = "force-dynamic";

export default async function AccountDashboardPage() {
  await requireTradingToolAccess("account-dashboard");
  return <AccountDashboard />;
}
