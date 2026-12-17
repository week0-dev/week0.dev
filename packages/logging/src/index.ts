import pino from "pino";

const isDev = import.meta.env?.DEV ?? false;
const isBrowser = typeof window !== "undefined";

// Prod clients get `warn` — pino filters trace/debug/info before the
// record is ever constructed, so DevTools stays quiet for end users
// while real problems still surface. Server prod stays at `info` for
// Workers logs; dev stays at `debug` everywhere.
const level = isDev ? "debug" : isBrowser ? "warn" : "info";

/**
 * Universal logger. Works in Node/workerd (server fns) and in the browser.
 *
 * Server side: pino emits newline-delimited JSON on stdout, which the
 * `pnpm dev` wrapper pipes through pino-pretty for readability. The
 * `err` key is picked up by pino's standard serializer, so passing
 * `{ err: errorInstance }` renders the full stack in pretty output.
 *
 * Browser side: pino-browser's write hook routes each record to the
 * matching `console.*` method so DevTools shows warnings/errors with
 * the right color and expandable stack treatment. Errors deserve
 * `console.error`, not the generic `console.log` the default emits.
 */
export const logger = pino({
  level,
  base: { env: isDev ? "dev" : "prod" },
  browser: {
    asObject: true,
    write: {
      fatal: (o: unknown) => emit("error", o),
      error: (o: unknown) => emit("error", o),
      warn: (o: unknown) => emit("warn", o),
      info: (o: unknown) => emit("info", o),
      debug: (o: unknown) => emit("debug", o),
      trace: (o: unknown) => emit("debug", o),
    },
  },
});

export function child(bindings: Record<string, unknown>) {
  return logger.child(bindings);
}

// `[scope] msg` as the summary string, then the full record as the
// second argument so DevTools gives you the collapsible object inspector
// (and, for records with `.err`, renders the stack with clickable
// source-map locations).
function emit(
  level: "error" | "warn" | "info" | "debug",
  record: unknown,
): void {
  if (!record || typeof record !== "object") {
    console[level](String(record));
    return;
  }
  const r = record as { scope?: string; msg?: string };
  const prefix = `${r.scope ? `[${r.scope}] ` : ""}${r.msg ?? ""}`;
  console[level](prefix, record);
}
