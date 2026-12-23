// Build the 3D model artifacts by shelling into `@week0/models`'s
// `build` script, which runs `generate.py` (uv-managed Python)
// against every `*.FCStd` under `packages/models/` and writes the
// `.glb` outputs to `packages/models/generated/`.
//
// `upload-models` then enumerates `packages/models/generated/*.glb`,
// content-hashes the set, and uploads each file individually to
// `models/<sha>/<filename>`. There's no intermediate `dist/` staging
// step like teavm has - the generator writes exactly where the
// uploader reads, so skip the extra copy.
//
// Requires `freecadcmd` (FreeCAD 1.0+) on $PATH. On a workstation
// without FreeCAD, keep the pre-seeded `.glb` in
// `packages/models/generated/` (checked in via the local cache; CI
// installs FreeCAD via apt in `.github/workflows/bundles.yml`).

import { spawn } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { logger } from "@week0/logging";
import { modelsPkgRoot, modelsGeneratedDir } from "../paths.ts";

const log = logger.child({ scope: "bundling:build-models" });

export async function buildModels(): Promise<void> {
  const t0 = Date.now();
  const pkgDir = modelsPkgRoot();
  if (!existsSync(pkgDir)) {
    throw new Error(
      `build-models: ${pkgDir} missing - @week0/models isn't on disk.`,
    );
  }
  log.info(`[build-models] starting (pnpm --filter @week0/models build)`);
  await runBuild(pkgDir);

  const outDir = modelsGeneratedDir();
  if (!existsSync(outDir)) {
    throw new Error(
      `build-models: ${outDir} not created - generate.py didn't produce any .glb files.`,
    );
  }
  const glbs = readdirSync(outDir).filter((n) => n.endsWith(".glb"));
  if (glbs.length === 0) {
    throw new Error(
      `build-models: no *.glb files in ${outDir} after build. Check generate.py output or install FreeCAD.`,
    );
  }
  for (const name of glbs) {
    const size = statSync(join(outDir, name)).size;
    log.info(`  ${name}  (${(size / 1024).toFixed(1)} KB)`);
  }
  log.info(
    `[build-models] done in ${((Date.now() - t0) / 1000).toFixed(1)}s - ${glbs.length} file(s) in ${outDir}`,
  );
}

function runBuild(cwd: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn("pnpm", ["--filter", "@week0/models", "build"], {
      cwd,
      stdio: "inherit",
      env: process.env,
    });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else
        reject(new Error(`pnpm --filter @week0/models build exited ${code}`));
    });
    child.on("error", reject);
  });
}
