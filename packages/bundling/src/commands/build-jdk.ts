// Fetch Corretto, run jlink to produce a minimal runtime image with
// only the modules ristretto actually needs, then re-archive the trimmed
// image's `release` + `lib/modules` as bundle.tar.gz.
//
// Modules kept:
//   java.base       - Object, String, collections, streams, IO, threads.
//                     Covers ~every lesson's standard library use.
//   jdk.zipfs       - zip FS provider; needed by ristretto to read the
//                     jimage format the bootstrap classloader uses.
//
// If a lesson ever uses `javax.sql.*`, `java.net.http.*`, etc., add the
// module here and re-publish - the new module set produces a new sha,
// which propagates to KV preview automatically. jlink will fail loudly
// if a required module is missing, which beats a confusing
// NoClassDefFoundError inside ristretto.
import { spawn, spawnSync } from "node:child_process";
import { createWriteStream, mkdirSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGzip } from "node:zlib";
import { logger } from "@week0/logging";
import { JDK_KEEP, JDK_SOURCE_URL } from "../catalog.ts";
import { bundleDistPath, pkgRoot } from "../paths.ts";

const log = logger.child({ scope: "bundling:build-jdk" });

const JLINK_MODULES = ["java.base", "jdk.zipfs"];

export async function buildJdk(): Promise<void> {
  // Content-addressed: build output goes into dist/jdk/current/; the
  // upload step computes the sha from `bundle.tar.gz` and keys R2
  // under `jdk/<sha>/bundle.tar.gz`.
  const work = join(pkgRoot(), "work", "jdk", "current");
  const out = bundleDistPath("jdk", "current");

  mkdirSync(dirname(out), { recursive: true });
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });

  log.info(`Fetching ${JDK_SOURCE_URL}`);
  const resp = await fetch(JDK_SOURCE_URL);
  if (!resp.ok || !resp.body) {
    throw new Error(`Download failed: HTTP ${resp.status}`);
  }
  const archive = join(work, "corretto.tar.gz");
  await pipeline(
    Readable.fromWeb(resp.body as import("stream/web").ReadableStream),
    createWriteStream(archive),
  );
  log.info(`  ${(statSync(archive).size / 1024 / 1024).toFixed(1)} MB`);

  log.info("Extracting…");
  const extractDir = join(work, "extracted");
  mkdirSync(extractDir, { recursive: true });
  const extract = spawnSync(
    "tar",
    ["xzf", archive, "-C", extractDir, "--strip-components=1"],
    { stdio: "inherit" },
  );
  if (extract.status !== 0) {
    throw new Error(`tar xzf failed: ${extract.status}`);
  }

  // Use the extracted Corretto's own jlink so the output image matches
  // its JDK version exactly. The host's jlink may target a different
  // version and produce an image ristretto's classloader can't parse.
  const jlinkBin = join(extractDir, "bin", "jlink");
  const jlinkStat = statSync(jlinkBin);
  if (!jlinkStat.isFile()) {
    throw new Error(
      `jlink not found at ${jlinkBin} - is Corretto layout as expected?`,
    );
  }

  const imageDir = join(work, "image");
  rmSync(imageDir, { recursive: true, force: true });
  log.info(`jlink → ${imageDir}  (modules: ${JLINK_MODULES.join(", ")})`);
  const jlinkArgs = [
    "--module-path",
    join(extractDir, "jmods"),
    "--add-modules",
    JLINK_MODULES.join(","),
    "--strip-debug",
    "--no-man-pages",
    "--no-header-files",
    "--output",
    imageDir,
  ];
  const jlink = spawnSync(jlinkBin, jlinkArgs, { stdio: "inherit" });
  if (jlink.status !== 0) {
    throw new Error(`jlink failed: exit ${jlink.status}`);
  }

  // Sanity-check each kept file inside the jlink'd image. A silent miss
  // here would ship an image ristretto can't boot.
  for (const rel of JDK_KEEP) {
    const abs = join(imageDir, rel);
    const st = statSync(abs);
    if (!st.isFile()) {
      throw new Error(
        `expected file at ${rel} in jlink image, got directory/other`,
      );
    }
    log.info(`  keep ${rel}  (${(st.size / 1024 / 1024).toFixed(1)} MB)`);
  }

  log.info(`Writing ${out}`);
  const tar = spawn(
    "tar",
    ["cf", "-", "-C", imageDir, "--format=ustar", ...JDK_KEEP],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  const tarExit = new Promise<void>((resolve, reject) => {
    tar.on("error", reject);
    tar.on("exit", (code, signal) =>
      code === 0
        ? resolve()
        : reject(
            new Error(`tar cf exited ${code}${signal ? ` (${signal})` : ""}`),
          ),
    );
  });
  const gzip = createGzip({ level: 9 });
  await Promise.all([
    tarExit,
    pipeline(tar.stdout!, gzip, createWriteStream(out)),
  ]);

  const outSize = statSync(out).size;
  log.info(`  bundle.tar.gz = ${(outSize / 1024 / 1024).toFixed(1)} MB`);
}
