// Server-only render surface. Importing from here pulls in Satori,
// resvg wasm (~2 MB base64), five fonts, and the full template tree.
// Keep client-bound code pinned to the lightweight `@week0/og` entry.

export {
  CardShell,
  renderLessonCard,
  renderUnitCard,
  renderHomeCard,
} from "./templates";
