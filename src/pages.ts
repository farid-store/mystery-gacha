// Peta modul -> dokumen HTML (dihasilkan otomatis dari index.html terminal).
// Hanya dipakai di server (route /t/[name]); tidak pernah dikirim ke browser sebagai bundel.
import { HTML as backtest } from "./pages/backtest";

export const PAGES: Record<string, string> = {
  backtest,
};
