import { adminAuth } from "@/lib/firebase/admin";
import { handleError } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

const MAX_AGE = 5 * 24 * 60 * 60; // detik (5 hari)
const FLAGS = "Path=/; HttpOnly; Secure; SameSite=Lax";

// Buat cookie sesi dari ID token Firebase (dipakai untuk mengunci halaman /t/*)
export async function POST(req: Request) {
  try {
    const h = req.headers.get("authorization") ?? "";
    const token = h.startsWith("Bearer ") ? h.slice(7) : null;
    if (!token) return new Response("Unauthorized", { status: 401 });

    try {
      await adminAuth().verifyIdToken(token);
    } catch {
      return new Response("Unauthorized", { status: 401 });
    }

    const cookie = await adminAuth().createSessionCookie(token, { expiresIn: MAX_AGE * 1000 });
    return new Response(JSON.stringify({ ok: true }), {
      headers: {
        "Content-Type": "application/json",
        "Set-Cookie": `gb_session=${cookie}; Max-Age=${MAX_AGE}; ${FLAGS}`,
      },
    });
  } catch (e) {
    return handleError(e);
  }
}

// Hapus cookie sesi saat keluar
export async function DELETE() {
  return new Response(JSON.stringify({ ok: true }), {
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": `gb_session=; Max-Age=0; ${FLAGS}`,
    },
  });
}
