"use client";

import { useToast } from "@/components/Toast";

type Props = { type: string | null; payload: string | null; instructions?: string };

export function RewardView({ type, payload, instructions }: Props) {
  const toast = useToast();

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast("Disalin! 📋", "ok");
    } catch {
      toast("Gagal menyalin. Salin manual ya.", "err");
    }
  }

  if (!payload) return <p>Klaim Anda tercatat.</p>;

  return (
    <div className="stack" style={{ gap: 10 }}>
      {type === "credits" && (
        <div className="card" style={{ background: "var(--panel-2)", textAlign: "center" }}>
          <b style={{ fontSize: 24 }}>+{payload} kredit 💎</b>
          <p className="small">Sudah masuk ke saldomu.</p>
        </div>
      )}

      {type === "image" && (
        <div className="stack" style={{ gap: 8, justifyItems: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={payload}
            alt="Hadiah"
            style={{ maxWidth: "100%", borderRadius: 12, background: "#fff", maxHeight: 420 }}
          />
          <a className="btn btn-sm" href={payload} download="hadiah.jpg">⬇️ Simpan gambar</a>
        </div>
      )}

      {type === "url" && payload.startsWith("https://") && (
        <div>
          <a className="btn btn-primary" href={payload} target="_blank" rel="noopener noreferrer">
            Buka hadiah
          </a>
        </div>
      )}

      {(type === "code" || type === "text" || (type === "url" && !payload.startsWith("https://"))) && (
        <div className="card row space" style={{ background: "var(--panel-2)" }}>
          <code style={{ wordBreak: "break-all", fontSize: 15 }}>{payload}</code>
          <button className="btn btn-sm" onClick={() => copy(payload)}>Salin</button>
        </div>
      )}

      {instructions && <p>{instructions}</p>}
      <p className="small">
        Simpan hadiah ini dengan baik. Masa berlaku dan ketersediaan tautan/kode pihak ketiga dikendalikan
        penyedianya.
      </p>
    </div>
  );
}
