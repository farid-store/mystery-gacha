// Kompres gambar (QR/barcode/daget) di browser agar muat di Firestore (±200KB).
export async function compressImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("File harus berupa gambar.");
  const bmp = await createImageBitmap(file);
  for (const max of [640, 480, 360, 280]) {
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d")!;
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, w, h);
    g.drawImage(bmp, 0, 0, w, h);
    const url = c.toDataURL("image/jpeg", 0.9);
    if (url.length <= 280000) return url;
  }
  throw new Error("Gambar terlalu besar. Pakai gambar yang lebih kecil.");
}
