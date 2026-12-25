"use client";


import { useDialogs } from "@/components/Dialogs";import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { useToast } from "@/components/Toast";
import { RarityCard } from "@/components/gacha/RarityCard";
import { apiFetch, formatDate } from "@/lib/api";
import {
  DEFAULT_FOIL, FOIL_PRESETS, RARITIES, RARITY_COLOR, RARITY_LABEL, type Rarity,
} from "@/lib/gacha-constants";

type Entry = { id: string; title: string; rarity: Rarity; weight: number; stock: number | null };
type Pkg = {
  id: string;
  name: string;
  cost: number;
  status: string;
  foil?: string;
  startAt?: string | null;
  endAt?: string | null;
  pityRarity?: Rarity | null;
  pityEvery?: number | null;
  pool: Entry[];
};
type EF = { title: string; rarity: Rarity; weight: number; stock: string };

const STARTER: EF[] = [
  { title: "Stiker Biasa", rarity: "common", weight: 60, stock: "" },
  { title: "Badge Perak", rarity: "rare", weight: 25, stock: "" },
  { title: "Frame Ungu", rarity: "epic", weight: 10, stock: "" },
  { title: "Mahkota Emas", rarity: "legendary", weight: 5, stock: "10" },
];

const STATUS_LABEL: Record<string, string> = { draft: "Draft", active: "Aktif", archived: "Arsip" };

function OddsBar({ pool }: { pool: { rarity: Rarity; weight: number }[] }) {
  const by: Record<Rarity, number> = { common: 0, rare: 0, epic: 0, legendary: 0 };
  let total = 0;
  for (const e of pool) {
    if (e.weight > 0) {
      by[e.rarity] += e.weight;
      total += e.weight;
    }
  }
  if (total === 0) return <p className="small">Tambahkan item untuk melihat peluang.</p>;
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="odds">
        {RARITIES.map((r) =>
          by[r] > 0 ? <i key={r} style={{ width: `${(by[r] / total) * 100}%`, background: RARITY_COLOR[r] }} /> : null
        )}
      </div>
      <div className="row odds-labels" style={{ gap: 6 }}>
        {RARITIES.filter((r) => by[r] > 0).map((r) => (
          <span key={r} className="badge" style={{ background: RARITY_COLOR[r] + "33", color: RARITY_COLOR[r] }}>
            {RARITY_LABEL[r]} {((by[r] / total) * 100).toFixed(1)}%
          </span>
        ))}
      </div>
    </div>
  );
}

function MiniPack({ foil }: { foil: string }) {
  return (
    <div
      style={{
        width: 84, height: 118, borderRadius: 12, position: "relative", flex: "0 0 84px",
        background: `linear-gradient(150deg,#2a2a30,${foil}66 55%,#0d0d0f)`,
        border: "1px solid #3a3a42", boxShadow: `0 12px 28px ${foil}55`,
      }}
    >
      <div
        style={{
          position: "absolute", left: 0, right: 0, top: 0, height: 9, borderRadius: "12px 12px 0 0",
          background: "repeating-linear-gradient(90deg,#c9c9d0 0 2px,#8e8e96 2px 4px)",
        }}
      />
      <div
        style={{
          position: "absolute", left: 0, right: 0, top: "42%", textAlign: "center", background: foil,
          color: "#fff", fontWeight: 900, fontSize: 9, letterSpacing: ".1em", padding: "6px 0",
        }}
      >
        MYSTERY
      </div>
    </div>
  );
}

export default function AdminGachaPage() {
  const dialogs = useDialogs();
  const a = useAdmin();
  const toast = useToast();
  const [items, setItems] = useState<Pkg[]>([]);
  const [busy, setBusy] = useState(false);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [cost, setCost] = useState("10");
  const [pool, setPool] = useState<EF[]>([]);
  const [foil, setFoil] = useState(DEFAULT_FOIL);
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [pityOn, setPityOn] = useState(false);
  const [pityEvery, setPityEvery] = useState("10");
  const [pityRarity, setPityRarity] = useState<"rare" | "epic" | "legendary">("epic");

  const [credEmail, setCredEmail] = useState("");
  const [credAmount, setCredAmount] = useState("100");

  const user = a.status === "admin" ? a.user : null;

  const load = useCallback(async () => {
    if (!user) return;
    try {
      setItems((await apiFetch<{ items: Pkg[] }>(user, "/api/admin/gacha")).items);
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }, [user, toast]);

  useEffect(() => {
    load();
  }, [load]);

  function setEntry(i: number, patch: Partial<EF>) {
    setPool((prev) => prev.map((e, idx) => (idx === i ? { ...e, ...patch } : e)));
  }

  async function save(status: "draft" | "active") {
    if (!user) return;
    if (!name.trim()) return toast("Isi nama paket dulu.", "err");
    if (pool.length === 0) return toast("Tambahkan minimal 1 kartu ke pool.", "err");
    if (pool.some((e) => !e.title.trim())) return toast("Semua kartu harus punya judul.", "err");
    setBusy(true);
    try {
      await apiFetch(user, "/api/admin/gacha", {
        method: "POST",
        body: JSON.stringify({
          name, description, cost, status, foil,
          startAt: startAt ? new Date(startAt).toISOString() : "",
          endAt: endAt ? new Date(endAt).toISOString() : "",
          ...(pityOn ? { pityEvery, pityRarity } : {}),
          pool: pool.map((e) => ({ title: e.title, rarity: e.rarity, weight: e.weight, stock: e.stock })),
        }),
      });
      toast(status === "active" ? "Paket terbit! 🎉" : "Draft disimpan.", "ok");
      setName(""); setDescription(""); setCost("10"); setPool([]);
      setFoil(DEFAULT_FOIL); setStartAt(""); setEndAt(""); setPityOn(false);
      load();
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(id: string, status: string) {
    if (!user) return;
    try {
      await apiFetch(user, "/api/admin/gacha", { method: "PATCH", body: JSON.stringify({ id, status }) });
      toast(`Status: ${STATUS_LABEL[status]}`, "ok");
      load();
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }

  async function restock(id: string, entryId: string) {
    if (!user) return;
    const n = await dialogs.prompt("Tambah stok berapa?", {title:"Tambah stok paket", defaultValue:"10", inputType:"number", required:true});
    if (!n) return;
    try {
      await apiFetch(user, "/api/admin/gacha", {
        method: "PATCH",
        body: JSON.stringify({ id, restock: { entryId, amount: n } }),
      });
      toast("Stok ditambah.", "ok");
      load();
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }

  async function remove(id: string) {
    if (!user || !(await dialogs.confirm("Hapus paket ini? Riwayat pengguna tetap tersimpan.", {title:"Hapus paket", confirmLabel:"Hapus paket"}))) return;
    try {
      await apiFetch(user, `/api/admin/gacha?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      toast("Paket dihapus.", "ok");
      load();
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }

  async function grant(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    try {
      const r = await apiFetch<{ balance: number }>(user, "/api/admin/credits", {
        method: "POST",
        body: JSON.stringify({ email: credEmail, amount: credAmount }),
      });
      toast(`Kredit diberikan. Saldo: ${r.balance}`, "ok");
      setCredEmail("");
    } catch (err) {
      toast((err as Error).message, "err");
    }
  }

  if (a.status === "loading") return <div className="skeleton" style={{ height: 300 }} />;
  if (a.status === "anon") return <p className="muted">Silakan masuk terlebih dahulu.</p>;
  if (a.status === "denied") return <div className="card"><h3>Akses ditolak</h3></div>;
  if (a.status === "error") return <p className="muted">Error: {a.message}</p>;

  return (
    <div className="stack">
      <div className="row space">
        <h1>🎁 Paket Gacha</h1>
        <Link href="/dashboard" className="btn btn-sm">← Dashboard</Link>
      </div>

      <div className="split">
        {/* ---------- builder ---------- */}
        <div className="stack">
          <div className="card stack">
            <div className="step"><b>1</b> Info paket</div>
            <label className="field">Nama paket
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="mis. Paket Misteri Starter" />
            </label>
            <label className="field">Deskripsi (opsional)
              <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} />
            </label>
            <div className="field">Harga 1× buka (kredit)
              <div className="chips">
                {[5, 10, 25, 50].map((n) => (
                  <button type="button" key={n} className={`chip ${cost === String(n) ? "on" : ""}`} onClick={() => setCost(String(n))}>
                    💎 {n}
                  </button>
                ))}
                <input type="number" min={1} value={cost} onChange={(e) => setCost(e.target.value)} style={{ width: 100 }} />
              </div>
              <span className="small">Buka 10× = 10 × harga ini.</span>
            </div>
            <div className="field">Warna foil paket 3D
              <div className="chips">
                {FOIL_PRESETS.map((f) => (
                  <button
                    type="button"
                    key={f.color}
                    className={`chip ${foil.toLowerCase() === f.color ? "on" : ""}`}
                    onClick={() => setFoil(f.color)}
                  >
                    <span style={{ width: 12, height: 12, borderRadius: "50%", background: f.color, display: "inline-block" }} />
                    {f.label}
                  </button>
                ))}
                <input
                  type="color"
                  value={foil}
                  onChange={(e) => setFoil(e.target.value)}
                  style={{ width: 44, height: 36, padding: 2 }}
                  aria-label="Warna kustom"
                />
              </div>
            </div>
          </div>

          <div className="card stack">
            <div className="row space">
              <div className="step"><b>2</b> Isi kartu</div>
              <div className="row">
                <button type="button" className="btn btn-sm" onClick={() => setPool(STARTER)}>✨ Template Starter</button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={pool.length >= 30}
                  onClick={() => setPool([...pool, { title: "", rarity: "common", weight: 30, stock: "" }])}
                >
                  + Kartu
                </button>
              </div>
            </div>

            {pool.length === 0 && (
              <p className="small">Belum ada kartu. Pakai Template Starter lalu ubah sesukamu, atau tambah kartu satu per satu.</p>
            )}

            {pool.map((e, i) => {
              const total = pool.reduce((s, x) => s + (x.weight > 0 ? x.weight : 0), 0);
              const pct = total > 0 ? ((e.weight / total) * 100).toFixed(1) : "0";
              return (
                <div className="card stack" key={i} style={{ background: "var(--panel-2)", gap: 10 }}>
                  <div className="row space">
                    <div className="chips">
                      {RARITIES.map((r) => (
                        <button
                          type="button"
                          key={r}
                          className={`chip ${e.rarity === r ? "on" : ""}`}
                          style={e.rarity === r ? { borderColor: RARITY_COLOR[r], background: RARITY_COLOR[r] + "22" } : undefined}
                          onClick={() => setEntry(i, { rarity: r })}
                        >
                          {RARITY_LABEL[r]}
                        </button>
                      ))}
                    </div>
                    <button type="button" className="btn btn-sm btn-danger" onClick={() => setPool(pool.filter((_, x) => x !== i))}>✕</button>
                  </div>
                  <input value={e.title} onChange={(ev) => setEntry(i, { title: ev.target.value })} maxLength={60} placeholder="Nama kartu" />
                  <div className="field">
                    Peluang relatif: <b style={{ color: "var(--text)" }}>≈ {pct}%</b>
                    <input
                      type="range" min={1} max={100} value={e.weight}
                      onChange={(ev) => setEntry(i, { weight: Number(ev.target.value) })}
                    />
                  </div>
                  <label className="field">Stok (kosong = tak terbatas)
                    <input type="number" min={0} value={e.stock} placeholder="∞" onChange={(ev) => setEntry(i, { stock: ev.target.value })} />
                  </label>
                </div>
              );
            })}
          </div>

          <div className="card stack">
            <div className="step"><b>3</b> Fitur tambahan (opsional)</div>
            <details>
              <summary>Garansi / pity</summary>
              <div className="stack" style={{ gap: 10 }}>
                <div className="chips">
                  <button type="button" className={`chip ${pityOn ? "on" : ""}`} onClick={() => setPityOn(!pityOn)}>
                    {pityOn ? "✓ Garansi aktif" : "Aktifkan garansi"}
                  </button>
                </div>
                {pityOn && (
                  <>
                    <label className="field">Dijamin keluar setiap … kali buka
                      <input type="number" min={2} max={200} value={pityEvery} onChange={(e) => setPityEvery(e.target.value)} />
                    </label>
                    <div className="field">Rarity minimal yang dijamin
                      <div className="chips">
                        {(["rare", "epic", "legendary"] as const).map((r) => (
                          <button
                            type="button"
                            key={r}
                            className={`chip ${pityRarity === r ? "on" : ""}`}
                            style={pityRarity === r ? { borderColor: RARITY_COLOR[r], background: RARITY_COLOR[r] + "22" } : undefined}
                            onClick={() => setPityRarity(r)}
                          >
                            {RARITY_LABEL[r]}+
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className="small">
                      Pemain melihat bar garansi di halaman Gacha. Hitungan per akun, berlaku juga di dalam buka 10×.
                      Pool harus punya kartu dengan rarity itu.
                    </p>
                  </>
                )}
              </div>
            </details>
            <details>
              <summary>Jadwal tayang (paket terbatas)</summary>
              <div className="grid">
                <label className="field">Mulai
                  <input type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} />
                </label>
                <label className="field">Berakhir
                  <input type="datetime-local" value={endAt} onChange={(e) => setEndAt(e.target.value)} />
                </label>
              </div>
              <p className="small">Kosongkan untuk paket tanpa batas waktu. Pemain melihat hitung mundur.</p>
            </details>
          </div>

          <div className="card stack">
            <div className="step"><b>4</b> Terbitkan</div>
            <div className="row">
              <button className="btn btn-primary btn-lg" disabled={busy} onClick={() => save("active")}>🚀 Terbitkan</button>
              <button className="btn" disabled={busy} onClick={() => save("draft")}>Simpan draft</button>
            </div>
            <p className="small">
              Isi pool tidak bisa diedit setelah dibuat (agar riwayat konsisten), tetapi stok bisa ditambah. Untuk
              mengubah isi, buat paket baru dan arsipkan yang lama.
            </p>
          </div>
        </div>

        {/* ---------- pratinjau ---------- */}
        <div className="sticky stack">
          <div className="card stack">
            <h2 className="section-title">Pratinjau</h2>
            <div className="row" style={{ flexWrap: "nowrap", alignItems: "center", gap: 14 }}>
              <MiniPack foil={foil} />
              <div className="stack" style={{ gap: 6 }}>
                <b style={{ fontSize: 18 }}>{name || "Nama paket"}</b>
                <span className="pill" style={{ justifySelf: "start" }}>💎 {cost || 0}</span>
                {pityOn && (
                  <span className="small" style={{ margin: 0 }}>
                    Garansi {RARITY_LABEL[pityRarity]}+ tiap {pityEvery || "?"}×
                  </span>
                )}
              </div>
            </div>
            <OddsBar pool={pool} />
            <div className="cards-grid sm">
              {pool.map((e, i) => (
                <RarityCard key={i} title={e.title || "Kartu baru"} rarity={e.rarity} sub={e.stock === "" ? "∞" : `Stok ${e.stock}`} />
              ))}
            </div>
          </div>

          <form className="card stack" onSubmit={grant}>
            <h2 className="section-title">Beri kredit</h2>
            <input type="email" required placeholder="Email pengguna (sudah pernah login)" value={credEmail} onChange={(e) => setCredEmail(e.target.value)} />
            <div className="chips">
              {[50, 100, 500].map((n) => (
                <button type="button" key={n} className={`chip ${credAmount === String(n) ? "on" : ""}`} onClick={() => setCredAmount(String(n))}>
                  +{n}
                </button>
              ))}
              <input type="number" min={1} value={credAmount} onChange={(e) => setCredAmount(e.target.value)} style={{ width: 90 }} />
            </div>
            <div><button className="btn btn-sm btn-primary">Beri kredit</button></div>
          </form>
        </div>
      </div>

      <h2 className="section-title">Paket kamu</h2>
      {items.length === 0 && <p className="muted">Belum ada paket.</p>}
      <div className="stack">
        {items.map((p) => (
          <div className="card stack" key={p.id}>
            <div className="row space">
              <div className="row" style={{ gap: 12, flexWrap: "nowrap" }}>
                <span style={{ width: 16, height: 16, borderRadius: "50%", background: p.foil ?? DEFAULT_FOIL, flex: "0 0 16px" }} />
                <h3 style={{ margin: 0 }}>{p.name} · 💎 {p.cost}</h3>
              </div>
              <div className="chips">
                {(["draft", "active", "archived"] as const).map((s) => (
                  <button key={s} className={`chip ${p.status === s ? "on" : ""}`} onClick={() => p.status !== s && changeStatus(p.id, s)}>
                    {STATUS_LABEL[s]}
                  </button>
                ))}
              </div>
            </div>
            {(p.startAt || p.endAt || p.pityEvery) && (
              <p className="small" style={{ margin: 0 }}>
                {p.startAt ? `Mulai ${formatDate(p.startAt)}` : ""}
                {p.startAt && p.endAt ? " · " : ""}
                {p.endAt ? `Berakhir ${formatDate(p.endAt)}` : ""}
                {(p.startAt || p.endAt) && p.pityEvery ? " · " : ""}
                {p.pityEvery && p.pityRarity ? `Garansi ${RARITY_LABEL[p.pityRarity]}+ tiap ${p.pityEvery}×` : ""}
              </p>
            )}
            <OddsBar pool={p.pool} />
            <div className="cards-grid sm">
              {p.pool.map((e) => (
                <div key={e.id} className="stack" style={{ gap: 6 }}>
                  <RarityCard title={e.title} rarity={e.rarity} sub={e.stock === null ? "Stok ∞" : `Stok ${e.stock}`} />
                  {e.stock !== null && (
                    <button className="btn btn-sm" onClick={() => restock(p.id, e.id)}>+ Stok</button>
                  )}
                </div>
              ))}
            </div>
            <div><button className="btn btn-sm btn-danger" onClick={() => remove(p.id)}>Hapus paket</button></div>
          </div>
        ))}
      </div>
    </div>
  );
}
