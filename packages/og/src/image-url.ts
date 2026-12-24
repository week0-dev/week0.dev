export function ogImageUrl(
  origin: string,
  locale: string,
  path: string,
): string {
  return `${origin}/og/${locale}${path === "/" ? "" : path}.png`;
}
