#!/usr/bin/env -S pnpm tsx
// Regenerate derived content/* sources (lesson id union, etc). Cheap;
// re-run whenever a lesson folder is added or renamed. The default
// `just` recipe calls this so a fresh clone gets `routeTree.gen.ts` +
// `lesson-ids.generated.ts` without separate commands.

import { spawn } from "node:child_process";

function runPnpm(args: readonly string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn("pnpm", args, { stdio: "inherit" });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`pnpm ${args.join(" ")} exited ${code}`));
    });
    child.on("error", reject);
  });
}

await runPnpm(["--filter", "@week0/i18n", "codegen"]);
await runPnpm(["--filter", "@week0/metadata", "codegen"]);
