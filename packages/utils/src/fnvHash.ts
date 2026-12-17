export function fnv1a64(input: string): string {
  const FNV_PRIME = 0x100000001b3n;

  const FNV_OFFSET = 0xcbf29ce484222325n;

  const MASK = 0xffffffffffffffffn;

  let hash = FNV_OFFSET;

  for (let i = 0; i < input.length; i += 1) {
    hash = (hash ^ BigInt(input.charCodeAt(i))) & MASK;
    hash = (hash * FNV_PRIME) & MASK;
  }

  return hash.toString(16).padStart(16, "0");
}
