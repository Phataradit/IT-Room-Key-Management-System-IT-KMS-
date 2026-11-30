import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const args = process.argv.slice(2);
const allowLocal = args.includes("--allow-local");
const filePath = resolve(args.find((arg) => !arg.startsWith("--")) ?? "../student-auth-starter/Students-UTF8.csv");
const department = "เทคโนโลยีธุรกิจดิจิทัล";
const prisma = new PrismaClient();

function parseCsv(source) {
  const text = source.replace(/^\uFEFF/, "");
  const records = [];
  let record = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"' && field.length === 0) {
      quoted = true;
    } else if (char === ",") {
      record.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      record.push(field);
      if (record.some((value) => value.length > 0)) records.push(record);
      record = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (quoted) throw new Error("CSV contains an unclosed quoted field.");
  if (field.length > 0 || record.length > 0) {
    record.push(field);
    if (record.some((value) => value.length > 0)) records.push(record);
  }

  const headers = records.shift()?.map((value) => value.trim());
  const expected = ["Name", "Surname", "Emails", "Passwords"];
  if (JSON.stringify(headers) !== JSON.stringify(expected)) {
    throw new Error(`Unexpected CSV headers: ${headers?.join(", ") ?? "none"}`);
  }

  return records.map((values, index) => {
    if (values.length !== headers.length) {
      throw new Error(`CSV row ${index + 2} has ${values.length} columns.`);
    }
    return Object.fromEntries(headers.map((header, column) => [header, values[column].trim() || null]));
  });
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL before importing.");
  const databaseHost = new URL(process.env.DATABASE_URL).hostname;
  const isLocal = ["localhost", "127.0.0.1", "::1"].includes(databaseHost);
  if (!databaseHost.endsWith(".neon.tech") && !(isLocal && allowLocal)) {
    throw new Error("Import stopped: use Neon, or pass --allow-local for an explicitly local database.");
  }

  const csvRows = parseCsv(await readFile(filePath, "utf8"));
  if (csvRows.length !== 295) {
    throw new Error(`Expected 295 CSV rows; found ${csvRows.length}. Import stopped.`);
  }

  const emails = new Set();
  const records = csvRows.map((row, index) => {
    const email = row.Emails?.toLowerCase();
    const studentId = email?.split("@")[0];
    if (!email || !row.Name || !row.Surname || !row.Passwords) {
      throw new Error(`Required value is empty on CSV row ${index + 2}.`);
    }
    if (emails.has(email)) throw new Error("CSV contains duplicate email addresses.");
    emails.add(email);
    if (studentId !== row.Passwords) {
      throw new Error(`Student ID/password consistency check failed on row ${index + 2}.`);
    }
    return { email, username: email, studentId, firstName: row.Name, lastName: row.Surname, password: row.Passwords };
  });

  const candidateValues = records.flatMap(({ email, username, studentId }) => [email, username, studentId]);
  const conflicts = await prisma.user.findMany({
    where: { OR: [{ email: { in: records.map((record) => record.email) } }, { username: { in: records.map((record) => record.username) } }, { studentId: { in: records.map((record) => record.studentId) } }] },
    select: { email: true, username: true, studentId: true, role: true },
  });
  const emailSet = new Set(records.map((record) => record.email));
  const conflictingAccounts = conflicts.filter((account) =>
    account.role !== "STUDENT" ||
    (!emailSet.has(account.email) && candidateValues.includes(account.email)) ||
    (!emailSet.has(account.email) && candidateValues.includes(account.username)) ||
    (!emailSet.has(account.email) && account.studentId && candidateValues.includes(account.studentId))
  );
  if (conflictingAccounts.length) {
    throw new Error(`Import stopped: ${conflictingAccounts.length} existing non-matching or non-student account conflict(s) need review.`);
  }

  const existingEmailCount = await prisma.user.count({
    where: { email: { in: records.map((record) => record.email) } },
  });

  const recordsWithHashes = [];
  for (const record of records) {
    recordsWithHashes.push({ ...record, passwordHash: await bcrypt.hash(record.password, 12) });
  }

  await prisma.$transaction(async (tx) => {
    for (const record of recordsWithHashes) {
      await tx.user.upsert({
        where: { email: record.email },
        update: {
          username: record.username,
          studentId: record.studentId,
          firstName: record.firstName,
          lastName: record.lastName,
          role: "STUDENT",
          status: "ACTIVE",
          deletedAt: null,
          passwordHash: record.passwordHash,
        },
        create: {
          username: record.username,
          email: record.email,
          passwordHash: record.passwordHash,
          studentId: record.studentId,
          firstName: record.firstName,
          lastName: record.lastName,
          role: "STUDENT",
          status: "ACTIVE",
        },
      });
    }
  }, { timeout: 120_000 });

  const importedCount = await prisma.user.count({ where: { email: { in: [...emails] } } });
  const firstFive = await prisma.user.findMany({
    where: { email: { in: records.slice(0, 5).map(({ email }) => email) } },
    select: { firstName: true, lastName: true, role: true, status: true },
  });
  const firstFiveThaiClean = firstFive.length === 5 && firstFive.every((user) =>
    user.role === "STUDENT" && user.status === "ACTIVE" &&
    /[ก-๛]/u.test(user.firstName + user.lastName) && !/[�?]/u.test(user.firstName + user.lastName)
  );
  console.log(JSON.stringify({
    csvRows: records.length,
    matchingDatabaseRows: importedCount,
    insertedRows: records.length - existingEmailCount,
    preexistingRows: existingEmailCount,
    firstFiveFound: firstFive.length,
    firstFiveThaiClean,
  }, null, 2));
  if (importedCount !== records.length) throw new Error("Post-import row count does not match the CSV.");
}

main()
  .catch((error) => {
    console.error(`Student import failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
