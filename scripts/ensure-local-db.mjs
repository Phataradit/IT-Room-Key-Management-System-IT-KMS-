#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const projectDir = process.cwd();
const postgresDir = resolve(projectDir, "..", "pgsql");
const dataDir = resolve(postgresDir, "data");
const binDir = resolve(postgresDir, "pgsql", "bin");
const pgIsReady = resolve(binDir, "pg_isready.exe");
const pgCtl = resolve(binDir, "pg_ctl.exe");
const logDir = resolve(projectDir, "logs");
const logFile = resolve(logDir, "postgres-startup.log");

function run(executable, args) {
  return spawnSync(executable, args, {
    cwd: projectDir,
    encoding: "utf8",
    windowsHide: true,
  });
}

if (process.platform !== "win32") {
  console.log("Skipping local PostgreSQL startup (Windows-only local setup).");
  process.exit(0);
}

const ready = run(pgIsReady, ["-h", "localhost", "-p", "5433"]);
if (ready.status === 0) {
  console.log("Local PostgreSQL is ready on localhost:5433.");
  process.exit(0);
}

mkdirSync(logDir, { recursive: true });
const start = run(pgCtl, ["start", "-D", dataDir, "-l", logFile]);
if (start.status !== 0) {
  console.error("Could not start local PostgreSQL for IT-KMS.");
  if (start.stderr?.trim()) console.error(start.stderr.trim());
  if (start.stdout?.trim()) console.error(start.stdout.trim());
  console.error(`Check PostgreSQL logs at ${logFile}`);
  process.exit(start.status ?? 1);
}

const afterStart = run(pgIsReady, ["-h", "localhost", "-p", "5433"]);
if (afterStart.status !== 0) {
  console.error("PostgreSQL startup finished, but localhost:5433 is not accepting connections.");
  console.error(`Check PostgreSQL logs at ${logFile}`);
  process.exit(1);
}

console.log("Started local PostgreSQL on localhost:5433.");
