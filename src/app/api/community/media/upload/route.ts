import { randomUUID } from "crypto";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { putPrivateObject } from "@/lib/server/pdf-storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const MAX_BYTES = 2 * 1024 * 1024;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function validImage(bytes: Buffer, type: string) {
  if (type === "image/jpeg") return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (type === "image/webp") return bytes.length > 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  return false;
}

export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const form = await req.formData();
    const files = form.getAll("files").filter((x): x is File => x instanceof File);
    if (!files.length || files.length > 3) return new Response("Pilih 1–3 gambar.", { status: 400 });
    const profile = (await adminDb().collection("communityProfiles").doc(user.uid).get()).data() ?? {};
    const keys: string[] = [];
    for (const file of files) {
      if (!TYPES.has(file.type) || file.size <= 0 || file.size > MAX_BYTES) return new Response("Format harus WebP, JPEG, atau PNG dan ukuran maksimal 2 MB per gambar.", { status: 400 });
      const bytes = Buffer.from(await file.arrayBuffer());
      if (!validImage(bytes, file.type)) return new Response("Isi file tidak sesuai dengan format gambar.", { status: 400 });
      const ext = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
      const key = `community/${user.uid}/${randomUUID()}.${ext}`;
      await putPrivateObject(key, bytes, file.type, { owneruid: user.uid, uploadedby: "member" });
      keys.push(key);
    }
    return Response.json({ ok: true, images: keys, nickname: profile.nickname ?? user.name ?? "Member" });
  } catch (e) { return handleError(e); }
}
