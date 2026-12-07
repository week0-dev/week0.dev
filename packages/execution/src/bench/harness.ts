// Node-side benchmark harness for compileAndRun.
//
// Cold = fresh `Providers` per iteration (every call re-reads bytes from
// disk). Warm = one `Providers` instance across iterations; we discard the
// first `warmup` runs and record the next `iters`. This mirrors the
// browser's worker: `createBrowserProviders()` is called per-request but
// `ensureBundle` caches cross-request, so warm numbers approximate what
// users see on their second click.

import type {
  PipelineInput,
  Providers,
  Timing,
  TimingPhase,
} from "../core/types";
import { compileAndRun } from "../core/pipeline";

export type Workload = PipelineInput & { name: string };

export type Run = {
  workload: string;
  mode: "cold" | "warm";
  timings: Timing[];
  ok: boolean;
  error?: string;
};

export type Stats = {
  phase: TimingPhase;
  n: number;
  min: number;
  median: number;
  p95: number;
  mean: number;
};

export type BenchResult = {
  runs: Run[];
  stats: Record<string, { cold: Stats[]; warm: Stats[] }>;
};

export type BenchOptions = {
  workloads: Workload[];
  warmup?: number;
  iters?: number;
  makeProviders: () => Providers;
  onProgress?: (msg: string) => void;
};

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * q;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function statsFor(runs: Run[]): Stats[] {
  const byPhase = new Map<TimingPhase, number[]>();
  for (const r of runs) {
    for (const t of r.timings) {
      if (!byPhase.has(t.phase)) byPhase.set(t.phase, []);
      byPhase.get(t.phase)!.push(t.ms);
    }
  }
  const out: Stats[] = [];
  for (const [phase, values] of byPhase) {
    const sorted = [...values].sort((a, b) => a - b);
    out.push({
      phase,
      n: sorted.length,
      min: sorted[0],
      median: quantile(sorted, 0.5),
      p95: quantile(sorted, 0.95),
      mean: sorted.reduce((a, b) => a + b, 0) / sorted.length,
    });
  }
  // Keep a consistent phase order for readable reports.
  const order: TimingPhase[] = [
    "jdk-fetch",
    "teavm-wasm-load",
    "teavm-sdk-load",
    "teavm-instantiate",
    "teavm-compile",
    "ristretto-cores-fetch",
    "ristretto-instantiate",
    "vm-run",
    "total",
  ];
  out.sort((a, b) => order.indexOf(a.phase) - order.indexOf(b.phase));
  return out;
}

async function runOnce(
  workload: Workload,
  providers: Providers,
): Promise<Omit<Run, "workload" | "mode">> {
  const timings: Timing[] = [];
  const result = await compileAndRun(
    { files: workload.files, activeFile: workload.activeFile },
    providers,
    { onTiming: (t) => timings.push(t) },
  );
  if (result.ok) return { timings, ok: true };
  return {
    timings,
    ok: false,
    error: `stage=${result.stage} ${result.error}`,
  };
}

export async function runBench(opts: BenchOptions): Promise<BenchResult> {
  const warmup = opts.warmup ?? 1;
  const iters = opts.iters ?? 5;
  const log = opts.onProgress ?? (() => {});

  const runs: Run[] = [];
  const stats: BenchResult["stats"] = {};

  for (const workload of opts.workloads) {
    log(`workload: ${workload.name}`);

    // Cold: fresh providers per iteration.
    const cold: Run[] = [];
    for (let i = 0; i < iters; i++) {
      log(`  cold ${i + 1}/${iters}`);
      const providers = opts.makeProviders();
      const result = await runOnce(workload, providers);
      cold.push({ workload: workload.name, mode: "cold", ...result });
    }

    // Warm: one providers; discard warmup then record.
    const warm: Run[] = [];
    const warmProviders = opts.makeProviders();
    for (let i = 0; i < warmup; i++) {
      log(`  warm warmup ${i + 1}/${warmup}`);
      await runOnce(workload, warmProviders);
    }
    for (let i = 0; i < iters; i++) {
      log(`  warm ${i + 1}/${iters}`);
      const result = await runOnce(workload, warmProviders);
      warm.push({ workload: workload.name, mode: "warm", ...result });
    }

    runs.push(...cold, ...warm);
    stats[workload.name] = {
      cold: statsFor(cold),
      warm: statsFor(warm),
    };
  }

  return { runs, stats };
}

export function formatMarkdown(result: BenchResult): string {
  const lines: string[] = [];
  for (const [name, { cold, warm }] of Object.entries(result.stats)) {
    lines.push(`## ${name}`);
    for (const [mode, rows] of [
      ["cold", cold],
      ["warm", warm],
    ] as const) {
      lines.push(`\n### ${mode}\n`);
      lines.push(`| phase | n | min ms | median ms | p95 ms | mean ms |`);
      lines.push(`|-------|---|--------|-----------|--------|---------|`);
      for (const r of rows) {
        lines.push(
          `| ${r.phase} | ${r.n} | ${r.min.toFixed(1)} | ${r.median.toFixed(
            1,
          )} | ${r.p95.toFixed(1)} | ${r.mean.toFixed(1)} |`,
        );
      }
    }
    lines.push("");
  }
  return lines.join("\n");
}
