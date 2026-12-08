import fs from "fs";
import { execSync } from "child_process";

// 1. Validate vercel.json cron schedules (Hobby plan requires daily or less frequent)
if (fs.existsSync("vercel.json")) {
  const cfg = JSON.parse(fs.readFileSync("vercel.json", "utf8"));
  for (const c of cfg.crons || []) {
    const parts = String(c.schedule || "").trim().split(/\s+/);
    if (parts.length === 5 && (parts[0].includes("*") || parts[1].includes("*"))) {
      console.error(
        `[Pre-Flight Error] vercel.json cron "${c.schedule}" runs more than once per day, which fails on Vercel Hobby plans.`
      );
      process.exit(1);
    }
  }
}

// 2. Run TypeScript + Vitest
execSync("npx tsc --noEmit", { stdio: "inherit" });
execSync("npx vitest run", { stdio: "inherit" });
console.log("[Pre-Flight] All Vercel & TypeScript checks passed!");
