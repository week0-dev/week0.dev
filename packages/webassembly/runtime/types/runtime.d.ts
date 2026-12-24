// Type surface for dist/runtime.js (jco output). Lives outside `dist/`
// because `dist/` is gitignored and the app build never stages it - the
// module is fetched from R2 and `import()`ed at run time. Trimmed to what
// `@week0/execution` uses; update by hand when the component's exported
// world changes (jco's full generated types land in dist/runtime.d.ts).

export interface Root {
  ping(): void;
  /** Rejects with a ristretto error string. */
  run(
    javaHome: string,
    classpath: Array<string>,
    userClasses: Array<[string, Uint8Array]>,
    mainClass: string,
  ): Promise<void>;
  /** Permanently stop this instance and dispose guest-owned host resources. */
  readonly _util: { stop(): void; whenIdle(): Promise<void> };
}

export interface InstantiateOptions {
  /** Called with each trap of this instance as it happens. */
  onTrap?: (error: WebAssembly.RuntimeError) => void;
}

export function instantiate(
  getCoreModule: (
    path: string,
  ) => WebAssembly.Module | Promise<WebAssembly.Module>,
  imports: Record<string, unknown>,
  instantiateCore?: (
    module: WebAssembly.Module,
    imports: WebAssembly.Imports,
  ) => WebAssembly.Instance | Promise<WebAssembly.Instance>,
  options?: InstantiateOptions,
): Root | Promise<Root>;
