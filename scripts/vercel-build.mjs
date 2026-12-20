import { spawnSync } from "node:child_process";

const npxCmd = process.platform === "win32" ? "npx.cmd" : "npx";
const extraNextArgs = process.argv.slice(2);

function run(command, args) {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.error) {
    console.error(`[build] Failed to run ${command} ${args.join(" ")}:`, result.error.message);
    process.exit(1);
  }
  if ((result.status ?? 1) !== 0) {
    process.exit(result.status ?? 1);
  }
}

async function runWithRetry(command, args, delaysMs = [5000, 10000]) {
  const maxAttempts = delaysMs.length + 1;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const result = spawnSync(command, args, {
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    if (!result.error && (result.status ?? 1) === 0) {
      return;
    }
    const reason = result.error ? result.error.message : `exit code ${result.status ?? 1}`;
    if (attempt < maxAttempts) {
      const waitMs = delaysMs[attempt - 1];
      console.warn(
        `[build] Attempt ${attempt}/${maxAttempts} failed (${reason}). Retrying in ${Math.round(waitMs / 1000)}s...`,
      );
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    } else {
      console.error(`[build] Failed after ${maxAttempts} attempts (${reason}).`);
      process.exit(result.status ?? 1);
    }
  }
}

run(npxCmd, ["prisma", "generate"]);

if (
  process.env.VERCEL_ENV === "production" &&
  process.env.DATABASE_URL &&
  process.env.DIRECT_URL
) {
  console.info("[build] Running prisma migrate deploy against production database...");
  await runWithRetry(npxCmd, ["prisma", "migrate", "deploy"], [5000, 10000]);
}

run(npxCmd, ["next", "build", ...extraNextArgs]);
