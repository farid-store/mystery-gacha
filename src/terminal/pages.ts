// Peta modul -> dokumen HTML (dihasilkan otomatis dari index.html terminal).
// Hanya dipakai di server (route /t/[name]); tidak pernah dikirim ke browser sebagai bundel.
import { HTML as backtest } from "./pages/backtest";
import { HTML as terminal } from "./pages/terminal";
import { HTML as qdom } from "./pages/qdom";
import { HTML as akun } from "./pages/akun";

export const PAGES: Record<string, string> = {
  backtest,
  terminal,
  qdom,
  akun,
};
