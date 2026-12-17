// Custom-theme CRUD. Palette is stored as a JSON string (`palette_json`)
// - Drizzle doesn't expose JSON columns natively on SQLite, and the
// themes package validates on read. Each row is scoped to one user via
// the FK + index on `user_id`.

import { and, eq } from "drizzle-orm";
import { getDb } from "../client";
import { customTheme } from "../schema";

export type CustomThemeRecord = {
  id: string;
  userId: string;
  name: string;
  kind: string;
  monacoBase: string;
  palette: Record<string, string>;
  createdAt: Date;
  updatedAt: Date;
};

export type CustomThemeSummary = Pick<
  CustomThemeRecord,
  "id" | "name" | "kind" | "monacoBase" | "palette"
>;

export type CreateCustomThemeInput = {
  name: string;
  kind: string;
  monacoBase: string;
  palette: Record<string, string>;
};

export type UpdateCustomThemeInput = Partial<CreateCustomThemeInput>;

function parsePalette(raw: string): Record<string, string> {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return parsed as Record<string, string>;
    }
    return {};
  } catch {
    return {};
  }
}

export async function listCustomThemes(
  userId: string,
): Promise<CustomThemeSummary[]> {
  const rows = await getDb()
    .select()
    .from(customTheme)
    .where(eq(customTheme.userId, userId));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    kind: r.kind,
    monacoBase: r.monacoBase,
    palette: parsePalette(r.paletteJson),
  }));
}

export async function getCustomTheme(
  userId: string,
  id: string,
): Promise<CustomThemeRecord | null> {
  const rows = await getDb()
    .select()
    .from(customTheme)
    .where(and(eq(customTheme.userId, userId), eq(customTheme.id, id)));
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    kind: row.kind,
    monacoBase: row.monacoBase,
    palette: parsePalette(row.paletteJson),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function createCustomTheme(
  userId: string,
  input: CreateCustomThemeInput,
): Promise<CustomThemeRecord> {
  const now = new Date();
  const id = crypto.randomUUID();
  await getDb()
    .insert(customTheme)
    .values({
      id,
      userId,
      name: input.name,
      kind: input.kind,
      monacoBase: input.monacoBase,
      paletteJson: JSON.stringify(input.palette),
      createdAt: now,
      updatedAt: now,
    });
  return {
    id,
    userId,
    name: input.name,
    kind: input.kind,
    monacoBase: input.monacoBase,
    palette: input.palette,
    createdAt: now,
    updatedAt: now,
  };
}

export async function updateCustomTheme(
  userId: string,
  id: string,
  patch: UpdateCustomThemeInput,
): Promise<CustomThemeRecord | null> {
  const existing = await getCustomTheme(userId, id);
  if (!existing) return null;
  const now = new Date();
  const next: CustomThemeRecord = {
    ...existing,
    ...(patch.name !== undefined ? { name: patch.name } : {}),
    ...(patch.kind !== undefined ? { kind: patch.kind } : {}),
    ...(patch.monacoBase !== undefined ? { monacoBase: patch.monacoBase } : {}),
    ...(patch.palette !== undefined ? { palette: patch.palette } : {}),
    updatedAt: now,
  };
  await getDb()
    .update(customTheme)
    .set({
      name: next.name,
      kind: next.kind,
      monacoBase: next.monacoBase,
      paletteJson: JSON.stringify(next.palette),
      updatedAt: now,
    })
    .where(and(eq(customTheme.userId, userId), eq(customTheme.id, id)));
  return next;
}

export async function deleteCustomTheme(
  userId: string,
  id: string,
): Promise<boolean> {
  const result = await getDb()
    .delete(customTheme)
    .where(and(eq(customTheme.userId, userId), eq(customTheme.id, id)));
  return (result.meta?.changes ?? 0) > 0;
}
