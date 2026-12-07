// Membuat gambar kartu (1080x1350) untuk dibagikan ke Instagram/WhatsApp.
import { RARITY_COLOR, RARITY_LABEL, type Rarity } from "@/lib/gacha-constants";

function star(g: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
  g.fill();
}

export async function makeCardBlob(title: string, rarity: Rarity, extra?: string): Promise<Blob> {
  const W = 1080;
  const H = 1350;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const color = RARITY_COLOR[rarity];

  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#1c1c22");
  bg.addColorStop(1, "#08080a");
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  const glow = g.createRadialGradient(W / 2, 560, 40, W / 2, 560, 560);
  glow.addColorStop(0, color + "88");
  glow.addColorStop(1, color + "00");
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);

  g.strokeStyle = color;
  g.lineWidth = 18;
  g.strokeRect(40, 40, W - 80, H - 80);

  g.textAlign = "center";
  g.fillStyle = color;
  g.font = "bold 64px system-ui, sans-serif";
  g.fillText(RARITY_LABEL[rarity].toUpperCase(), W / 2, 170);

  star(g, W / 2, 560, 300);

  g.fillStyle = "#ffffff";
  g.font = "bold 92px system-ui, sans-serif";
  const words = title.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const t = line ? line + " " + w : w;
    if (g.measureText(t).width > 860 && line) {
      lines.push(line);
      line = w;
    } else {
      line = t;
    }
  }
  if (line) lines.push(line);
  lines.slice(0, 3).forEach((l, i) => g.fillText(l, W / 2, 1000 + i * 108));

  g.fillStyle = "rgba(255,255,255,0.55)";
  g.font = "bold 38px system-ui, sans-serif";
  g.fillText(extra ? `${extra}  •  MYSTERY GACHA` : "MYSTERY GACHA", W / 2, H - 80);

  return new Promise<Blob>((resolve, reject) => {
    c.toBlob((b) => (b ? resolve(b) : reject(new Error("Gagal membuat gambar."))), "image/png");
  });
}

// Mengembalikan "shared" bila dibagikan lewat menu HP, "downloaded" bila diunduh.
export async function shareCard(title: string, rarity: Rarity, pkgName?: string): Promise<"shared" | "downloaded"> {
  const blob = await makeCardBlob(title, rarity, pkgName);
  const file = new File([blob], "kartu-mystery-gacha.png", { type: "image/png" });
  const text = `Aku dapat kartu ${RARITY_LABEL[rarity]} "${title}" di Mystery Gacha! 🎁`;

  if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], title: "Mystery Gacha", text });
    return "shared";
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "kartu-mystery-gacha.png";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return "downloaded";
}
