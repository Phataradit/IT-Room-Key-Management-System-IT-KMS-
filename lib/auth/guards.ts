import "server-only";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { UserRole } from "@prisma/client";
import { authOptions } from "@/lib/auth/options";
import { prisma } from "@/lib/db/prisma";

export type RequireUserOptions = {
  allowPasswordChangeRequired?: boolean;
};

export async function requireUser(callbackUrl?: string, options?: RequireUserOptions) {
  await connection();
  const session = await getServerSession(authOptions);
  const loginTarget = callbackUrl && callbackUrl.startsWith("/") && !callbackUrl.startsWith("//")
    ? `/login?callbackUrl=${encodeURIComponent(callbackUrl)}`
    : "/login";
  if (!session?.user) redirect(loginTarget);

  const user = await prisma.user.findFirst({
    where: { id: session.user.id, status: "ACTIVE", deletedAt: null },
    select: {
      id: true,
      username: true,
      email: true,
      firstName: true,
      lastName: true,
      role: true,
      studentId: true,
      employeeId: true,
      mustChangePassword: true,
    },
  });
  if (!user) redirect(loginTarget);

  if (user.mustChangePassword && !options?.allowPasswordChangeRequired) {
    redirect("/account/change-password");
  }

  return {
    ...user,
    name: `${user.firstName} ${user.lastName}`,
  };
}

export async function requireRole(roles: readonly UserRole[], callbackUrl?: string) {
  const user = await requireUser(callbackUrl);
  if (!roles.includes(user.role)) redirect("/dashboard");
  return user;
}
