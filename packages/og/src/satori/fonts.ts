import { satoriFonts } from "@week0/fonts";

export type FontData = {
  readonly name: string;
  readonly data: ArrayBuffer;
  readonly weight: 400 | 500 | 600 | 700;
  readonly style: "normal" | "italic";
};

let fontsPromise: Promise<readonly FontData[]> | undefined;

/** Load every font exactly once per isolate. Throws loud if any fetch
 * fails or returns an empty buffer — silent empty buffers was the root
 * cause of the og 404 bug. */
export function loadSatoriFonts(): Promise<readonly FontData[]> {
  if (!fontsPromise) {
    fontsPromise = Promise.all(
      satoriFonts.map(async (spec) => {
        const res = await fetch(spec.url);
        if (!res.ok) {
          throw new Error(
            `og: failed to fetch ${spec.name} ${spec.weight} ${spec.style}: HTTP ${res.status}`,
          );
        }
        const data = await res.arrayBuffer();
        if (data.byteLength === 0) {
          throw new Error(
            `og: ${spec.name} ${spec.weight} ${spec.style} loaded with 0 bytes`,
          );
        }
        return {
          name: spec.name,
          data,
          weight: spec.weight,
          style: spec.style,
        };
      }),
    );
  }
  return fontsPromise;
}
