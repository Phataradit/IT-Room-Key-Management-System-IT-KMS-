import "server-only";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { UserRole } from "@prisma/client";
import { authOptions } from "@/lib/auth/options";
import { prisma } from "@/lib/db/prisma";

export async function requireUser(callbackUrl?: string) {
  await connection();
  const session = await getServerSession(authOptions);
  const loginTarget = callbackUrl && callbackUrl.startsWith("/") && !callbackUrl.startsWith("//")
    ? `/login?callbackUrl=${encodeURIComponent(callbackUrl)}`
    : "/login";
  if (!session?.user) redirect(loginTarget);

  const user = await prisma.user.findFirst({
    where: { id: session.user.id, status: "ACTIVE", deletedAt: null },
    select: { id: true, email: true, firstName: true, lastName: true, role: true },
  });
  if (!user) redirect(loginTarget);

  return {
    ...user,
    name: `${user.firstName} ${user.lastName}`,
  };
}

export async function requireRole(roles: UserRole[]) {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect("/dashboard");
  return user;
}
