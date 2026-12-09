// Type surface for dist/compiler.wasm-runtime.js. Lives outside `dist/`
// because `dist/` is gitignored (populated by `just build-teavm` from
// R2). Referenced by this package's exports map so consumers resolve
// both the JS and the types from a single import specifier.

export type TeavmDiagnostic = {
  type: string;
  severity: "error" | "warning" | "other";
  message: string;
  lineNumber: number;
  columnNumber?: number;
  fileName: string;
};

export type TeavmCompiler = {
  setSdk(content: Int8Array): void;
  /** Add a jar to the compile classpath. Used for library bundles
   *  (WPILib + future vendor libs) whose packages aren't in the stdlib
   *  SDK blob set via setSdk. */
  addJarFile(content: Int8Array): void;
  clearSourceFiles(): void;
  clearInputClassFiles(): void;
  clearOutputFiles(): void;
  addSourceFile(name: string, content: string): void;
  onDiagnostic(cb: (d: TeavmDiagnostic) => void): unknown;
  compile(): boolean;
  listOutputFiles(): string[];
  getOutputFile(name: string): Int8Array | null;
};

export function load(
  bytes: Uint8Array | ArrayBuffer,
): Promise<{ exports: { createCompiler(): TeavmCompiler } }>;
