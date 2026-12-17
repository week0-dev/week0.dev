// Node-side REST client for the Cloudflare KV API. The bundling CLI
// uses this to write `bundles:channels:preview:<kind>` after a
// successful R2 upload - CI runs don't have a Worker binding, so the
// write-through has to go through the public API.
//
// Deliberately minimal: put / get / list / delete. Reads credentials
// from env (set by GitHub Actions) or `web/.dev.vars` (for local
// `publish-*` runs). The same `.dev.vars` loader shape as R2 - see
// `packages/bundling/src/r2.ts::readR2Credentials`. The namespace ID
// is a committed constant in `./keys` (not a secret - it's a public
// resource identifier already in `web/wrangler.jsonc`).

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { KV_NAMESPACE_ID } from "./keys";

export type KvRestClient = {
  put(key: string, value: string): Promise<void>;
  get(key: string): Promise<string | null>;
  list(prefix?: string): Promise<string[]>;
  delete(key: string): Promise<void>;
};

export type KvRestCredentials = {
  apiToken: string;
  accountId: string;
  namespaceId: string;
};

function repoRoot(): string {
  // packages/kv/src/rest.ts → repo root is 3 levels up.
  return resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
}

function readDotDevVars(): Record<string, string> {
  const path = join(repoRoot(), "web", ".dev.vars");
  const out: Record<string, string> = {};
  if (!existsSync(path)) return out;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    let value = m[2]!;
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[m[1]!] = value;
  }
  return out;
}

/** Load Cloudflare KV REST credentials from env or `web/.dev.vars`.
 *  Throws with a pointed error message if anything's missing - callers
 *  running `publish-*` locally without creds get told exactly what to
 *  add. */
export function readKvRestCredentials(): KvRestCredentials {
  // Namespace ID is a committed constant (see `./keys`) - env override
  // is retained for anyone pointing the CLI at a different namespace
  // (e.g. a scratch test one) but no secret needs to be configured in
  // the common case.
  const namespaceId = process.env.KV_NAMESPACE_ID ?? KV_NAMESPACE_ID;

  const fromEnv = {
    apiToken: process.env.CLOUDFLARE_API_TOKEN,
    accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
  };
  if (fromEnv.apiToken && fromEnv.accountId) {
    return { ...fromEnv, namespaceId } as KvRestCredentials;
  }

  const vars = readDotDevVars();
  const apiToken = fromEnv.apiToken ?? vars.CLOUDFLARE_API_TOKEN;
  const accountId = fromEnv.accountId ?? vars.CLOUDFLARE_ACCOUNT_ID;
  const missing: string[] = [];
  if (!apiToken) missing.push("CLOUDFLARE_API_TOKEN");
  if (!accountId) missing.push("CLOUDFLARE_ACCOUNT_ID");
  if (missing.length > 0) {
    throw new Error(
      `KV REST credentials missing: ${missing.join(", ")}. ` +
        `Set these in env or web/.dev.vars before running a publish command.`,
    );
  }
  return {
    apiToken: apiToken!,
    accountId: accountId!,
    namespaceId,
  };
}

export function kvRestFromEnv(): KvRestClient {
  const creds = readKvRestCredentials();
  return createKvRestClient(creds);
}

export function createKvRestClient(creds: KvRestCredentials): KvRestClient {
  const base = `https://api.cloudflare.com/client/v4/accounts/${creds.accountId}/storage/kv/namespaces/${creds.namespaceId}`;
  const authHeaders = {
    Authorization: `Bearer ${creds.apiToken}`,
  } as const;

  return {
    async put(key, value) {
      const url = `${base}/values/${encodeURIComponent(key)}`;
      const res = await fetch(url, {
        method: "PUT",
        headers: { ...authHeaders, "content-type": "text/plain" },
        body: value,
      });
      if (!res.ok) {
        throw new Error(
          `KV PUT ${key} failed: HTTP ${res.status} ${await res.text()}`,
        );
      }
    },
    async get(key) {
      const url = `${base}/values/${encodeURIComponent(key)}`;
      const res = await fetch(url, { headers: authHeaders });
      if (res.status === 404) return null;
      if (!res.ok) {
        throw new Error(
          `KV GET ${key} failed: HTTP ${res.status} ${await res.text()}`,
        );
      }
      return res.text();
    },
    async list(prefix) {
      const keys: string[] = [];
      let cursor: string | undefined;
      do {
        const url = new URL(`${base}/keys`);
        if (prefix) url.searchParams.set("prefix", prefix);
        if (cursor) url.searchParams.set("cursor", cursor);
        const res = await fetch(url.toString(), { headers: authHeaders });
        if (!res.ok) {
          throw new Error(
            `KV LIST failed: HTTP ${res.status} ${await res.text()}`,
          );
        }
        const data = (await res.json()) as {
          result: { name: string }[];
          result_info?: { cursor?: string };
        };
        for (const k of data.result ?? []) keys.push(k.name);
        cursor = data.result_info?.cursor || undefined;
      } while (cursor);
      return keys;
    },
    async delete(key) {
      const url = `${base}/values/${encodeURIComponent(key)}`;
      const res = await fetch(url, { method: "DELETE", headers: authHeaders });
      if (!res.ok && res.status !== 404) {
        throw new Error(
          `KV DELETE ${key} failed: HTTP ${res.status} ${await res.text()}`,
        );
      }
    },
  };
}
