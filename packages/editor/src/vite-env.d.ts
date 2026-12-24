declare module "*?worker" {
  const WorkerCtor: new () => Worker;
  export default WorkerCtor;
}

declare module "*?url" {
  const url: string;
  export default url;
}

// Shaped like `vite/client` so the two merge wherever both are loaded.
interface ImportMetaEnv {
  SSR: boolean;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
