import type { BundleKind } from "@week0/kv/keys";
import type { LessonKind } from "./types";

/**
 * Default bundle dependency mapping per lesson kind. A lesson can
 * override by setting `bundles` on its meta (see `LessonBase.bundles`).
 *
 * - `simulate` / `practice`: ristretto + JDK + practice-field.
 * - `code` / `console` / `sim`: ristretto + JDK only.
 * - `reading` / `quiz` / `wire`: no compiler bundles required.
 *
 * TeaVM is implicitly required by any kind that compiles Java; it's
 * shipped as a separate browser dependency and never listed here.
 */
export function bundlesForKind(kind: LessonKind): readonly BundleKind[] {
  switch (kind) {
    case "simulate":
    case "practice":
      return ["ristretto", "jdk", "practice-field"];
    case "code":
    case "console":
    case "sim":
      return ["ristretto", "jdk"];
    case "reading":
    case "quiz":
    case "wire":
      return [];
  }
}
