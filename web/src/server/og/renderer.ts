// Renders OG cards into R2, one Durable Object per card (named by
// `ogCacheKey`). Every request for a card reaches the same object, so
// concurrent visitors and crawlers share a single render.

import { DurableObject, waitUntil } from "cloudflare:workers";
import { logger } from "@week0/logging";
import { ogCacheKey, type OgCardProps } from "@week0/og";
import { getEnv, type Bindings } from "../env";
import { ogCardPropsForLocalizedPath } from "./card";

const log = logger.child({ scope: "og" });

const PROPS_KEY = "props";

export class OgRenderManager extends DurableObject<Bindings> {
  private inFlight: Promise<void> | undefined;

  /** Resolves once the card is in R2, joining a render already underway. */
  async ensure(props: OgCardProps): Promise<void> {
    // Must be assigned before any await, or a second caller could start its
    // own render.
    this.inFlight ??= this.renderIfMissing(props).finally(() => {
      this.inFlight = undefined;
    });
    await this.inFlight;
  }

  /** Render in the background. The alarm retries if the render fails. */
  async warm(props: OgCardProps): Promise<void> {
    if (this.inFlight || (await this.ctx.storage.getAlarm()) !== null) return;
    await this.ctx.storage.put(PROPS_KEY, props);
    await this.ctx.storage.setAlarm(Date.now());
  }

  override async alarm(): Promise<void> {
    const props = await this.ctx.storage.get<OgCardProps>(PROPS_KEY);
    if (!props) return;
    try {
      await this.ensure(props);
    } catch (err) {
      log.warn({ err, key: ogCacheKey(props) }, "og: background render failed");
      throw err;
    }
    await this.ctx.storage.deleteAll();
  }

  private async renderIfMissing(props: OgCardProps): Promise<void> {
    const key = ogCacheKey(props);
    if (await this.env.R2.head(key)) return;
    const startedAt = Date.now();
    // Dynamic so the Satori/resvg wasm only loads when a card is rendered.
    const { renderOgCard } = await import("@week0/og/render");
    const png = await renderOgCard(props);
    await this.env.R2.put(key, png, {
      httpMetadata: { contentType: "image/png" },
    });
    log.info({ key, ms: Date.now() - startedAt }, "og: rendered");
  }
}

/** Start rendering a page's card after its HTML has been sent, if the card
 *  isn't in R2 yet. Never throws and never delays the response. */
export function warmOgForPage(request: Request, response: Response): void {
  if (request.method !== "GET" || response.status !== 200) return;
  if (!response.headers.get("content-type")?.startsWith("text/html")) return;

  const { pathname } = new URL(request.url);
  const warm = async () => {
    const cardProps = ogCardPropsForLocalizedPath(pathname);

    if (!cardProps) return;

    const env = getEnv();

    const key = ogCacheKey(cardProps);

    if (await env.R2.head(key)) return;

    await env.OG_RENDER_MANAGER.getByName(key).warm(cardProps);
  };
  waitUntil(
    warm().catch((err) => log.warn({ err, pathname }, "og: warm failed")),
  );
}
