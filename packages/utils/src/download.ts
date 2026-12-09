/**
 * Trigger a browser download of a Blob. Works by creating a temporary
 * `<a download>` element, clicking it, and revoking the object URL after.
 * Call from a user gesture (click handler) — browsers block programmatic
 * downloads outside one.
 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
