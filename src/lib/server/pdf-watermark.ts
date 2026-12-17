import "server-only";

import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";

export async function stampPdfForMember(
  source: Uint8Array,
  identity: { email?: string | null; uid: string; issuedAt?: Date }
): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(source, { ignoreEncryption: false });
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const issuedAt = (identity.issuedAt ?? new Date()).toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const label = identity.email?.trim() || `Member ${identity.uid.slice(0, 10)}`;
  const watermark = `NOT FOR REDISTRIBUTION • ${label} • ${issuedAt}`;

  for (const page of pdf.getPages()) {
    const { width, height } = page.getSize();
    const fontSize = Math.max(9, Math.min(13, width / 48));
    const textWidth = font.widthOfTextAtSize(watermark, fontSize);
    const stepX = Math.max(230, textWidth + 100);
    const stepY = 125;
    for (let y = -height; y < height * 2; y += stepY) {
      for (let x = -width; x < width * 2; x += stepX) {
        page.drawText(watermark, {
          x,
          y,
          size: fontSize,
          font,
          color: rgb(0.45, 0.45, 0.45),
          opacity: 0.19,
          rotate: degrees(-32),
        });
      }
    }
  }
  return pdf.save();
}
