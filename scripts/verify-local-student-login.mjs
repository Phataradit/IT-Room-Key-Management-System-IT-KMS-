import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
const host = new URL(process.env.DATABASE_URL).hostname;
if (!["localhost", "127.0.0.1", "::1"].includes(host)) {
  throw new Error("Verification stopped: DATABASE_URL is not local.");
}

const prisma = new PrismaClient();
try {
  const email = "69219100001@panitthon.ac.th";
  const user = await prisma.user.findFirst({
    where: { deletedAt: null, OR: [{ username: email }, { email }] },
    select: {
      email: true,
      studentId: true,
      firstName: true,
      lastName: true,
      role: true,
      status: true,
      passwordHash: true,
    },
  });
  const activeStudents = await prisma.user.count({
    where: { role: "STUDENT", status: "ACTIVE", deletedAt: null },
  });
  const loginChecksOut = Boolean(
    user && user.role === "STUDENT" && user.status === "ACTIVE" &&
    await bcrypt.compare(user.studentId, user.passwordHash)
  );
  console.log(JSON.stringify({
    activeStudents,
    sampleAccount: user ? {
      email: user.email,
      role: user.role,
      status: user.status,
      thaiName: /[\u0E00-\u0E7F]/u.test(user.firstName + user.lastName),
      passwordMatchesStudentId: loginChecksOut,
    } : null,
  }, null, 2));
  if (!loginChecksOut) process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
