import "server-only";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/options";
import { prisma } from "@/lib/db/prisma";

export type GetApiUserOptions = {
  allowPasswordChangeRequired?: boolean;
};

export async function getApiUser(options?: GetApiUserOptions) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return null;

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
  if (!user) return null;

  if (user.mustChangePassword && !options?.allowPasswordChangeRequired) {
    return null;
  }

  return user;
}
