// Module-level view: every workspace package collapses to a single node.
import { MODULE_COLLAPSE, baseConfig } from "../shared/rules.ts";

export default baseConfig;

export const collapse = MODULE_COLLAPSE;
export const outputs = ["mermaid"] as const;
