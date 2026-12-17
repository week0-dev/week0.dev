// Minimal Vite ambient types we actually use - avoids a `vite/client`
// dependency just for the glob typing on a workspace package that isn't
// consuming Vite directly.

interface ImportMeta {
  glob<T = unknown>(
    pattern: string,
    options: { eager: true; query?: string; import?: string },
  ): Record<string, T>;
  glob<T = unknown>(
    pattern: string,
    options?: { eager?: false; query?: string; import?: string },
  ): Record<string, () => Promise<T>>;
}
