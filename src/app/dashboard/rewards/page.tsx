"use client";


import { useDialogs } from "@/components/Dialogs";import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { useToast } from "@/components/Toast";
import { apiFetch } from "@/lib/api";
import { compressImage } from "@/lib/image";

type R = {
  id: string;
  title: string;
  type: string;
  mode: "shared" | "unique";
  preview: string;
  stock: number;
  claimed: number;
};

const TYPES = [
  { id: "url", icon: "🔗", label: "Link" },
  { id: "code", icon: "🔑", label: "Kode" },
  { id: "text", icon: "📝", label: "Teks" },
  { id: "image", icon: "🖼️", label: "Gambar / Barcode" },
  { id: "credits", icon: "💎", label: "Kredit" },
];

const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

export default function AdminRewardsPage() {
  const dialogs = useDialogs();
  const a = useAdmin();
  const toast = useToast();
  const [items, setItems] = useState<R[]>([]);
  const [busy, setBusy] = useState(false);

  const [type, setType] = useState("url");
  const [mode, setMode] = useState<"shared" | "unique">("shared");
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [payload, setPayload] = useState(""); // shared: teks / jumlah kredit
  const [text, setText] = useState(""); // unique: satu per baris
  const [images, setImages] = useState<string[]>([]);
  const [stock, setStock] = useState("1");

  const [addText, setAddText] = useState<Record<string, string>>({});

  const user = a.status === "admin" ? a.user : null;

  const load = useCallback(async () => {
    if (!user) return;
    try {
      setItems((await apiFetch<{ items: R[] }>(user, "/api/admin/rewards")).items);
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }, [user, toast]);

  useEffect(() => {
    load();
  }, [load]);

  async function pickImages(files: FileList | null, append = false): Promise<string[]> {
    if (!files) return [];
    const out: string[] = [];
    for (const f of Array.from(files).slice(0, mode === "unique" || append ? 20 : 1)) {
      try {
        out.push(await compressImage(f));
      } catch (e) {
        toast((e as Error).message, "err");
      }
    }
    return out;
  }

  async function create() {
    if (!user) return;
    if (!title.trim()) return toast("Isi judul hadiah dulu.", "err");
    const body: Record<string, unknown> = { title, type, mode, instructions };
    if (mode === "shared") {
      body.payload = type === "image" ? images[0] : payload;
      body.stock = stock;
    } else {
      body.items = type === "image" ? images : lines(text);
    }
    setBusy(true);
    try {
      await apiFetch(user, "/api/admin/rewards", { method: "POST", body: JSON.stringify(body) });
      toast("Hadiah dibuat.", "ok");
      setTitle(""); setInstructions(""); setPayload(""); setText(""); setImages([]); setStock("1");
      load();
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function addStock(id: string) {
    if (!user) return;
    const n = await dialogs.prompt("Tambah stok berapa?", {title:"Tambah stok hadiah", defaultValue:"10", inputType:"number", required:true});
    if (!n) return;
    try {
      await apiFetch(user, "/api/admin/rewards", { method: "PATCH", body: JSON.stringify({ id, addStock: n }) });
      toast("Stok ditambah.", "ok");
      load();
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }

  async function addItems(r: R, imgs?: string[]) {
    if (!user) return;
    const list = imgs ?? lines(addText[r.id] ?? "");
    if (list.length === 0) return toast("Tidak ada item untuk ditambahkan.", "err");
    try {
      await apiFetch(user, "/api/admin/rewards", { method: "PATCH", body: JSON.stringify({ id: r.id, addItems: list }) });
      toast(`${list.length} item ditambahkan.`, "ok");
      setAddText({ ...addText, [r.id]: "" });
      load();
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }

  async function remove(id: string) {
    if (!user || !(await dialogs.confirm("Hapus hadiah ini?", {title:"Hapus hadiah", confirmLabel:"Hapus"}))) return;
    try {
      await apiFetch(user, `/api/admin/rewards?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      toast("Hadiah dihapus.", "ok");
      load();
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }

  if (a.status === "loading") return <div className="skeleton" style={{ height: 300 }} />;
  if (a.status === "anon") return <p className="muted">Silakan masuk terlebih dahulu.</p>;
  if (a.status === "denied") return <div className="card"><h3>Akses ditolak</h3></div>;
  if (a.status === "error") return <p className="muted">Error: {a.message}</p>;

  const isImage = type === "image";
  const isCredits = type === "credits";

  return (
    <div className="stack">
      <div className="row space">
        <h1>🔐 Hadiah Rahasia</h1>
        <Link href="/dashboard" className="btn btn-sm">← Dashboard</Link>
      </div>

      <div className="card stack">
        <div className="step"><b>1</b> Jenis hadiah</div>
        <div className="chips">
          {TYPES.map((t) => (
            <button
              key={t.id}
              className={`chip ${type === t.id ? "on" : ""}`}
              onClick={() => { setType(t.id); setImages([]); if (t.id === "credits") setMode("shared"); }}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>

        {!isCredits && (
          <div className="field">Cara membagikan
            <div className="chips">
              <button className={`chip ${mode === "shared" ? "on" : ""}`} onClick={() => setMode("shared")}>
                Satu isi untuk semua
              </button>
              <button className={`chip ${mode === "unique" ? "on" : ""}`} onClick={() => setMode("unique")}>
                Unik per orang (pool)
              </button>
            </div>
            <span className="small">
              {mode === "shared"
                ? "Semua penerima mendapat isi yang sama (contoh: satu link), dibatasi stok."
                : "Tiap penerima mendapat satu item berbeda yang belum terpakai (contoh: 50 kode unik atau 20 barcode)."}
            </span>
          </div>
        )}
      </div>

      <div className="card stack">
        <div className="step"><b>2</b> Isi</div>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} placeholder="Judul hadiah (hanya terlihat admin)" />

        {mode === "shared" && !isImage && !isCredits && (
          <textarea value={payload} onChange={(e) => setPayload(e.target.value)} rows={2} maxLength={2000}
            placeholder={type === "url" ? "https://..." : type === "code" ? "KODE-RAHASIA" : "Teks hadiah"} />
        )}
        {mode === "shared" && isCredits && (
          <label className="field">Jumlah kredit per penerima
            <input type="number" min={1} value={payload} onChange={(e) => setPayload(e.target.value)} placeholder="mis. 50" />
          </label>
        )}
        {mode === "unique" && !isImage && (
          <>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} placeholder="Satu item per baris" />
            <span className="small">{lines(text).length} item terdeteksi (maks. 400 sekali unggah).</span>
          </>
        )}
        {isImage && (
          <div className="stack" style={{ gap: 10 }}>
            <input
              type="file" accept="image/*" multiple={mode === "unique"}
              onChange={async (e) => setImages(await pickImages(e.target.files))}
            />
            <span className="small">
              Gambar otomatis dikecilkan (±200KB) agar muat. {mode === "unique" ? "Maks. 20 gambar sekali unggah." : ""}
            </span>
            <div className="row">
              {images.map((src, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={i} src={src} alt="" style={{ width: 80, height: 80, objectFit: "cover", borderRadius: 8, background: "#fff" }} />
              ))}
            </div>
          </div>
        )}

        {mode === "shared" && (
          <label className="field">{isCredits ? "Jumlah penerima maksimal" : "Stok"}
            <input type="number" min={0} value={stock} onChange={(e) => setStock(e.target.value)} />
          </label>
        )}
        <input value={instructions} onChange={(e) => setInstructions(e.target.value)} maxLength={500} placeholder="Petunjuk penggunaan (opsional)" />
      </div>

      <div className="card stack">
        <div className="step"><b>3</b> Simpan</div>
        <div><button className="btn btn-primary btn-lg" disabled={busy} onClick={create}>{busy ? "Menyimpan..." : "Simpan hadiah"}</button></div>
        <p className="small">Isi hadiah tidak ditampilkan lagi setelah disimpan dan hanya diberikan ke pengguna yang berhak mengklaim.</p>
      </div>

      <h2 className="section-title">Daftar hadiah</h2>
      {items.length === 0 && <p className="muted">Belum ada hadiah.</p>}
      <div className="stack">
        {items.map((r) => (
          <div className="card stack" key={r.id} style={{ gap: 10 }}>
            <div className="row space">
              <h3 style={{ margin: 0 }}>{r.title}</h3>
              <div className="row" style={{ gap: 6 }}>
                <span className="badge" style={{ marginBottom: 0 }}>{TYPES.find((t) => t.id === r.type)?.label ?? r.type}</span>
                <span className="badge badge-scheduled" style={{ marginBottom: 0 }}>{r.mode === "unique" ? "Unik" : "Satu isi"}</span>
              </div>
            </div>
            <p className="small" style={{ margin: 0 }}>
              {r.preview} · Terpakai {r.claimed} dari {r.stock} · Sisa {Math.max(r.stock - r.claimed, 0)}
            </p>
            <div className="progress">
              <i style={{ width: `${r.stock > 0 ? Math.min(100, (r.claimed / r.stock) * 100) : 0}%` }} />
            </div>

            {r.mode === "unique" && r.type !== "image" && (
              <div className="stack" style={{ gap: 8 }}>
                <textarea rows={2} placeholder="Tambah item (satu per baris)" value={addText[r.id] ?? ""} onChange={(e) => setAddText({ ...addText, [r.id]: e.target.value })} />
                <div><button className="btn btn-sm" onClick={() => addItems(r)}>+ Tambah item</button></div>
              </div>
            )}
            {r.mode === "unique" && r.type === "image" && (
              <label className="field">+ Tambah gambar
                <input type="file" accept="image/*" multiple onChange={async (e) => addItems(r, await pickImages(e.target.files, true))} />
              </label>
            )}
            <div className="row">
              {r.mode === "shared" && <button className="btn btn-sm" onClick={() => addStock(r.id)}>+ Stok</button>}
              <button className="btn btn-sm btn-danger" onClick={() => remove(r.id)}>Hapus</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
