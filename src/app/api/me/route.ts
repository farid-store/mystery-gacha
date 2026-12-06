import { requireUser, isSuperAdmin, handleError } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    return Response.json({
      uid: user.uid,
      email: user.email ?? null,
      isAdmin: isSuperAdmin(user),
    });
  } catch (e) {
    return handleError(e);
  }
}
