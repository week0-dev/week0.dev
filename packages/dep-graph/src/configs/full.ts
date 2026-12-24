// File-level view: every source module is a node (node_modules still collapse
// per-package). The default `export` is the IConfiguration dep-cruiser reads
// when this file is passed as `--config`; the extra named exports drive
// `bin/run.ts` — they're ignored by dep-cruiser.
import { baseConfig } from "../shared/rules.ts";

export default baseConfig;

export const outputs = ["mermaid"] as const;
