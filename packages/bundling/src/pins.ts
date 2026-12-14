// Consistent shared version identifiers for shared dependencies across local
// testing and browser env

// teavm-javac is vendored at `vendor/teavm-javac` and built locally via
// `just build-teavm-wasm`; the pin tracks our submodule revision so a
// submodule bump drives a cache invalidation on consumers. Keep the
// short SHA + a strip-suffix so the shape mirrors JDK_PIN.
export const TEAVM_PIN = "teavm-b89345a-gz1";

export const JDK_VERSION = "25.0.5.1.2";
// -min1 = jlink'd runtime image with only java.base + jdk.zipfs. Bump the
// suffix when the module set or jlink flags change — consumers re-download.
export const JDK_PIN = `corretto-${JDK_VERSION}-min1`;

// Mirrors `git -C vendor/allwpilib describe --long --tags HEAD`. -min1 suffix
// bumps when the jar-set or strip filter changes; version suffix bumps with
// the submodule.
export const WPILIB_VERSION = "v2027.0.0-alpha-8-197-ge74d9b954";
export const WPILIB_PIN = `wpilib-${WPILIB_VERSION}-min1`;

// First-party — sources live at `packages/practice-field/java/`. Bump the
// numeric suffix when the public Java surface of the practice-field library
// changes (new native method, class rename, package move) so browser caches
// re-download the jar. Rust intrinsic implementation changes ship in the
// runtime wasm and don't require a bump here.
export const PRACTICE_FIELD_PIN = "practice-field-v0";
