// Shared option schemas used by pose descriptors and driver descriptors.
// A schema entry describes a single input: its type, default, and (for
// numeric/enum) range or choice list. Panels read this to render controls.

export interface NumberOption {
  type: "number";
  default: number;
  min?: number;
  max?: number;
  step?: number;
}

export interface BooleanOption {
  type: "boolean";
  default: boolean;
}

export interface StringOption {
  type: "string";
  default: string;
}

export interface EnumOption<T extends string = string> {
  type: "enum";
  default: T;
  options: readonly T[];
}

export interface PoseRefOption {
  type: "poseRef";
  default: string;
}

export interface PoseParamsOption {
  type: "poseParams";
  // The pose this belongs to; panels can look up its param schema.
  // Default is an empty object (use pose defaults).
  default: Record<string, unknown>;
}

export interface GsapEaseOption {
  type: "gsapEase";
  default: string;
}

export type OptionSchemaEntry =
  | NumberOption
  | BooleanOption
  | StringOption
  | EnumOption
  | PoseRefOption
  | PoseParamsOption
  | GsapEaseOption;

export type OptionSchema = Record<string, OptionSchemaEntry>;

export function resolveDefaults<O extends Record<string, unknown>>(
  schema: OptionSchema,
  overrides?: Partial<O>,
): O {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(schema)) {
    const override = overrides?.[key];
    out[key] = override !== undefined ? override : schema[key]!.default;
  }
  return out as O;
}
