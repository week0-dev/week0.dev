import pino from "pino";

const isDev = (import.meta as { env?: { DEV?: boolean } }).env?.DEV ?? false;
const isBrowser = typeof window !== "undefined";
const isNode = !isBrowser && typeof process !== "undefined";

const isTTY =
  isNode && !!(process.stdout as { isTTY?: boolean } | undefined)?.isTTY;

const getLevelFromEnv = () => {
  if (isDev) {
    return "debug";
  } else if (isBrowser) {
    return "warn";
  } else if (isTTY) {
    return "debug";
  } else {
    return "info";
  }
};

const level = getLevelFromEnv();

// For Node CLIs attached to a terminal (`just codegen`, bundling CLI,
// codegen scripts), route output through pino-pretty in a worker thread
// so build logs are human-readable instead of newline-delimited JSON.
// Non-TTY Node (CI, log collectors, workerd) stays on JSON. Browser
// uses the `browser.write` hook configured below and ignores transport
// entirely.
const transport = isTTY
  ? pino.transport({
      target: "pino-pretty",
      options: {
        colorize: true,
        translateTime: "SYS:HH:MM:ss.l",
        ignore: "pid,hostname,env",
        messageFormat: "{scope} · {msg}",
      },
    })
  : undefined;

/**
 * Universal logger. Works in Node/workerd (server fns, CLI scripts) and
 * in the browser.
 *
 * Server/CLI side: pino emits newline-delimited JSON on stdout. Dev
 * surfaces route that through pino-pretty — Node CLIs via the worker-
 * thread transport above, Vite's dev script via an external pipe (see
 * `web/package.json`). The `err` key is picked up by pino's standard
 * serializer, so passing `{ err: errorInstance }` renders the full
 * stack in pretty output.
 *
 * Browser side: pino-browser's write hook routes each record to the
 * matching `console.*` method so DevTools shows warnings/errors with
 * the right color and expandable stack treatment. Errors deserve
 * `console.error`, not the generic `console.log` the default emits.
 */
export const logger = pino(
  {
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
  },
  transport,
);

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
