import { TerminalFrame } from "@/components/TerminalFrame";

export const dynamic = "force-dynamic";

export default async function TradingToolPage({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!/^[a-z0-9-]{1,40}$/.test(name)) return <div className="gb-page">Modul tidak ditemukan.</div>;
  return <TerminalFrame name={name} />;
}
