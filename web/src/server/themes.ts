// Custom-theme server fns. Callers:
//   - ThemeBuilder → createCustomTheme
//   - Settings → deleteCustomTheme
//   - Session summary → listCustomThemes (fed into the merged catalog)
//
// Palette shape validation uses the themes package's role list, so
// renaming a role is a single edit over there - this server never
// hardcodes role names.

import { createServerFn } from "@tanstack/solid-start";
import * as v from "valibot";
import {
  createCustomTheme,
  deleteCustomTheme,
  listCustomThemes,
  requireUser,
  updateCustomTheme,
} from "@week0/db/data";
import { PALETTE_ROLES } from "@week0/themes";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "custom-themes" });

const HexSchema = v.pipe(v.string(), v.regex(/^#[0-9a-fA-F]{6}$/));
// One schema entry per PaletteRole - generated at module load so a new
// role just needs to appear in PALETTE_ROLES.
const PaletteSchema = v.object(
  Object.fromEntries(PALETTE_ROLES.map((role) => [role, HexSchema])) as Record<
    (typeof PALETTE_ROLES)[number],
    typeof HexSchema
  >,
);

const CreateInputSchema = v.object({
  name: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
  kind: v.picklist(["light", "dark", "high-contrast"]),
  monacoBase: v.picklist(["vs", "vs-dark", "hc-black", "hc-light"]),
  palette: PaletteSchema,
});

export const listCustomThemesFn = createServerFn({ method: "GET" }).handler(
  async () => {
    const user = await requireUser();
    const rows = await listCustomThemes(user.id);
    return { themes: rows };
  },
);

export const createCustomThemeFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => v.parse(CreateInputSchema, data))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const row = await createCustomTheme(user.id, data);
    log.info({ userId: user.id, id: row.id, name: row.name }, "created");
    return { id: row.id };
  });

const UpdateInputSchema = v.object({
  id: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
  patch: v.partial(CreateInputSchema),
});

export const updateCustomThemeFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => v.parse(UpdateInputSchema, data))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const row = await updateCustomTheme(user.id, data.id, data.patch);
    return { ok: Boolean(row) };
  });

const DeleteInputSchema = v.object({
  id: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
});

export const deleteCustomThemeFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => v.parse(DeleteInputSchema, data))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const ok = await deleteCustomTheme(user.id, data.id);
    return { ok };
  });
