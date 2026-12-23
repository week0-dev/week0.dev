#!/usr/bin/env -S pnpm tsx
// Thin wrapper around `pnpm --filter week0-web dev`. Exists so the
// justfile can stay at three recipes while the dev command still lives
// in TS alongside bundle-local / codegen. Port 5173 is non-negotiable;
// the dev script in web/package.json pipes Vite's output through
// pino-pretty which keeps the port constant.

import { spawn } from "node:child_process";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "dev" });

const child = spawn("pnpm", ["--filter", "week0-web", "dev"], {
  stdio: "inherit",
});
child.on("exit", (code) => {
  process.exit(code ?? 0);
});
child.on("error", (err) => {
  log.error({ err }, "failed to spawn week0-web dev");
  process.exit(1);
});
