import { readFile } from "node:fs/promises";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const [, , filePath, ...flags] = process.argv;
const apply = flags.includes("--apply");
const confirmCreation = flags.includes("--confirm-teacher-access-creation");
const confirmRemote = flags.includes("--confirm-remote-database");
const prisma = new PrismaClient();

function parseCsv(source) {
  const text = source.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"' && field.length === 0) {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      if (row.some((value) => value.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (quoted) throw new Error("CSV contains an unclosed quoted field.");
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((value) => value.length > 0)) rows.push(row);
  }

  const headers = rows.shift()?.map((value) => value.trim());
  const expected = ["Name", "Surname", "Emails", "Passwords"];
  if (JSON.stringify(headers?.slice(0, expected.length)) !== JSON.stringify(expected) ||
      headers?.slice(expected.length).some((header) => header !== "")) {
    throw new Error("CSV must start with Name,Surname,Emails,Passwords; extra columns must be empty.");
  }

  const emails = new Set();
  let skippedWithoutCredentials = 0;
  const records = rows.map((values, index) => {
    if (values.slice(4).some((value) => value.trim() !== "")) {
      throw new Error(`CSV row ${index + 2} has unexpected non-empty extra columns.`);
    }
    const [firstName, lastName, rawEmail, password] = values;
    const email = rawEmail?.trim().toLowerCase();
    const missingEmail = !email || email === "-";
    const missingPassword = !password || password.trim() === "-";
    if (missingEmail && missingPassword) {
      if (!firstName?.trim() || !lastName?.trim()) {
        throw new Error(`Name is empty on CSV row ${index + 2}.`);
      }
      skippedWithoutCredentials += 1;
      return null;
    }
    if (!firstName?.trim() || !lastName?.trim() || missingEmail || missingPassword) {
      throw new Error(`Required value is empty on CSV row ${index + 2}.`);
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      throw new Error(`Invalid email address on CSV row ${index + 2}.`);
    }
    if (password.length > 128) {
      throw new Error(`Password exceeds the supported length on CSV row ${index + 2}.`);
    }
    if (emails.has(email)) throw new Error("CSV contains duplicate email addresses.");
    emails.add(email);
    return {
      username: email,
      email,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      password,
    };
  }).filter(Boolean);
  return { records, skippedWithoutCredentials };
}

async function inspectAccounts(records, client = prisma) {
  const accounts = await client.user.findMany({
    where: { OR: [{ email: { in: records.map(({ email }) => email) } }, { username: { in: records.map(({ username }) => username) } }] },
    select: {
      id: true,
      username: true,
      email: true,
      passwordHash: true,
      firstName: true,
      lastName: true,
      role: true,
      status: true,
      deletedAt: true,
    },
  });
  const byIdentity = new Map();
  for (const account of accounts) {
    byIdentity.set(account.email.toLowerCase(), account);
    byIdentity.set(account.username.toLowerCase(), account);
  }

  const missing = [];
  let credentialMatches = 0;
  let credentialMismatches = 0;
  let conflicts = 0;
  for (const record of records) {
    const account = byIdentity.get(record.email);
    if (!account) {
      missing.push(record);
      continue;
    }
    if (account.email.toLowerCase() !== record.email ||
        account.username.toLowerCase() !== record.username ||
        account.role !== "TEACHER" || account.status !== "ACTIVE" || account.deletedAt ||
        account.firstName !== record.firstName || account.lastName !== record.lastName) {
      conflicts += 1;
      continue;
    }
    if (await bcrypt.compare(record.password, account.passwordHash)) credentialMatches += 1;
    else credentialMismatches += 1;
  }

  return { missing, credentialMatches, credentialMismatches, conflicts };
}

async function main() {
  if (!filePath || filePath.startsWith("--")) {
    throw new Error("Usage: node --env-file=.env scripts/import-teachers.mjs <Teacher.csv> [--apply --confirm-teacher-access-creation --confirm-remote-database]");
  }
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");

  const databaseHost = new URL(process.env.DATABASE_URL).hostname;
  const isLocal = ["localhost", "127.0.0.1", "::1"].includes(databaseHost);
  if (apply && !confirmCreation) {
    throw new Error("Account creation requires --confirm-teacher-access-creation.");
  }
  if (apply && !isLocal && !confirmRemote) {
    throw new Error("Remote database writes require --confirm-remote-database.");
  }

  const { records, skippedWithoutCredentials } = parseCsv(await readFile(filePath, "utf8"));
  if (!records.length) throw new Error("CSV contains no teacher records.");
  const snapshot = await inspectAccounts(records);
  const summary = () => console.info(JSON.stringify({
    database: isLocal ? "local" : "remote",
    csvTeacherRows: records.length,
    rowsSkippedWithoutCredentials: skippedWithoutCredentials,
    alreadyPresentAndCredentialMatches: snapshot.credentialMatches,
    missingAccounts: snapshot.missing.length,
    existingAccountsWithCredentialMismatch: snapshot.credentialMismatches,
    conflictingAccounts: snapshot.conflicts,
    created: apply ? snapshot.missing.length : 0,
    mode: apply ? "applied" : "preview",
  }, null, 2));

  if (snapshot.credentialMismatches || snapshot.conflicts) {
    summary();
    throw new Error("Existing account conflicts or password mismatches require an administrator review; no accounts were changed.");
  }
  if (!apply || snapshot.missing.length === 0) {
    summary();
    return;
  }

  const passwordHashes = await Promise.all(snapshot.missing.map(({ password }) => bcrypt.hash(password, 12)));
  await prisma.$transaction(async (tx) => {
    const rechecked = await inspectAccounts(snapshot.missing, tx);
    if (rechecked.credentialMatches || rechecked.credentialMismatches || rechecked.conflicts ||
        rechecked.missing.length !== snapshot.missing.length) {
      throw new Error("Account state changed after preview; no accounts were created. Run the preview again.");
    }
    await tx.user.createMany({
      data: snapshot.missing.map((record, index) => ({
        username: record.username,
        email: record.email,
        passwordHash: passwordHashes[index],
        firstName: record.firstName,
        lastName: record.lastName,
        role: "TEACHER",
        status: "ACTIVE",
      })),
    });
  });
  summary();
}

main()
  .catch((error) => {
    console.error(`Teacher import stopped: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
