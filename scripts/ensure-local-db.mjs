#!/usr/bin/env node

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const projectDir = process.cwd();
const postgresDir = resolve(projectDir, "..", "pgsql");
const dataDir = resolve(postgresDir, "data");
const binDir = resolve(postgresDir, "pgsql", "bin");
const pgIsReady = resolve(binDir, "pg_isready.exe");
const pgCtl = resolve(binDir, "pg_ctl.exe");
const logDir = resolve(projectDir, "logs");
const logFile = resolve(logDir, "postgres-startup.log");

function checkReady() {
  const result = spawnSync(pgIsReady, ["-h", "localhost", "-p", "5433", "-t", "3"], {
    cwd: projectDir,
    encoding: "utf8",
    windowsHide: true,
    timeout: 5000,
  });
  return result.status === 0;
}

function sleep(ms) {
  return new Promise((resolvePromise) => {
    setTimeout(resolvePromise, ms);
  });
}

async function waitForReady(attempts = 5, delayMs = 300) {
  for (let i = 0; i < attempts; i += 1) {
    if (checkReady()) {
      return true;
    }
    if (i < attempts - 1) {
      await sleep(delayMs);
    }
  }
  return false;
}

function printRecentLogs() {
  if (!existsSync(logFile)) {
    console.error(`Check PostgreSQL logs at ${logFile}`);
    return;
  }
  try {
    const content = readFileSync(logFile, "utf8");
    const lines = content
      .split(/\r?\n/)
      .map((line) => line.trimEnd())
      .filter((line) => line.length > 0);
    const tail = lines.slice(-15);
    if (tail.length > 0) {
      console.error(`Recent PostgreSQL log lines (${logFile}):`);
      for (const line of tail) {
        console.error(line);
      }
    } else {
      console.error(`Check PostgreSQL logs at ${logFile}`);
    }
  } catch {
    console.error(`Check PostgreSQL logs at ${logFile}`);
  }
}

/**
 * Start PostgreSQL with stdio ignored and windowsHide enabled (without detached)
 * so Windows uses CREATE_NO_WINDOW: pg_ctl.exe and postgres.exe run in a hidden
 * console with no popup window, isolated from parent Ctrl+C, and without open
 * pipe handles that would hang Node.
 */
function startPostgres() {
  return new Promise((resolvePromise) => {
    const child = spawn(pgCtl, ["start", "-D", dataDir, "-l", logFile, "-w", "-t", "30"], {
      cwd: projectDir,
      stdio: "ignore",
      windowsHide: true,
    });

    let settled = false;
    const finish = (outcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.unref();
      resolvePromise(outcome);
    };

    const timer = setTimeout(() => {
      finish({ timedOut: true, exitCode: 1, error: null });
    }, 35000);
    timer.unref();

    child.once("error", (error) => {
      finish({ timedOut: false, exitCode: 1, error });
    });

    child.once("exit", (code) => {
      finish({ timedOut: false, exitCode: code ?? 1, error: null });
    });
  });
}

if (process.platform !== "win32") {
  console.log("Skipping local PostgreSQL startup (Windows-only local setup).");
  process.exit(0);
}

for (const [label, targetPath] of [
  ["pg_isready.exe", pgIsReady],
  ["pg_ctl.exe", pgCtl],
  ["PostgreSQL data directory", dataDir],
]) {
  if (!existsSync(targetPath)) {
    console.error(`Missing ${label} at ${targetPath}`);
    process.exit(1);
  }
}

if (checkReady()) {
  console.log("Local PostgreSQL is ready on localhost:5433.");
  process.exit(0);
}

mkdirSync(logDir, { recursive: true });
const { timedOut, exitCode, error } = await startPostgres();

if ((exitCode === 0 || checkReady()) && (await waitForReady())) {
  console.log("Started local PostgreSQL on localhost:5433.");
  process.exit(0);
}

if (error) {
  console.error(`Could not launch pg_ctl.exe for IT-KMS: ${error.message}`);
} else if (timedOut) {
  console.error("Timed out waiting for local PostgreSQL to start.");
} else if (exitCode !== 0) {
  console.error(`Could not start local PostgreSQL for IT-KMS (pg_ctl exited with code ${exitCode}).`);
} else {
  console.error("PostgreSQL startup finished, but localhost:5433 is not accepting connections.");
}

printRecentLogs();
process.exit(exitCode || 1);
