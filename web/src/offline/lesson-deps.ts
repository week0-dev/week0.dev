// Shallow lookup of runtime dependencies a lesson pulls in on top of its
// own route chunk. We only branch on `kind` here — deeper per-lesson
// customization (specific library pins, extra wasm) would need a richer
// signal from the lesson def. Keep this file the single source of truth
// so the prefetcher + SW message handler agree.
//
// Dependencies fall into two buckets:
//   - Same-origin JS/CSS/wasm chunks (Monaco, CodeRunner, compiler wasm):
//     these code-split in the Vite build and the SW's StaleWhileRevalidate
//     rule covers them automatically on first visit to any code lesson.
//     Nothing to list here.
//   - R2-backed bundle tarballs fetched at runtime (JDK). The SW only
//     caches these when a request actually goes through `/api/bundles/*`.
//     The main-thread prefetcher nudges them via the PREFETCH message
//     using the sha-full URL from sessionStorage (SSR-injected).

import type { LessonKind } from "~/lib/content";

function readBundleSha(kind: string): string | null {
  const raw = globalThis.sessionStorage?.getItem("week0_bundles");
  if (!raw) return null;
  try {
    const map = JSON.parse(raw) as Record<string, string>;
    return map[kind] ?? null;
  } catch {
    return null;
  }
}

function codeLessonBundles(): readonly string[] {
  const jdk = readBundleSha("jdk");
  if (!jdk) return [];
  return [`/api/bundles/jdk/${jdk}/bundle.tar.gz`];
}

export function runtimeDependenciesFor(kind: LessonKind): readonly string[] {
  switch (kind) {
    case "code":
    case "console":
    case "practice":
    case "sim":
    case "simulate":
      return codeLessonBundles();
    case "reading":
    case "quiz":
    case "wire":
      return [];
  }
}

export function requestSWPrefetch(urls: readonly string[]): void {
  if (
    urls.length === 0 ||
    typeof navigator === "undefined" ||
    !navigator.serviceWorker?.controller
  ) {
    return;
  }
  navigator.serviceWorker.controller.postMessage({
    type: "PREFETCH",
    urls: [...urls],
  });
}
