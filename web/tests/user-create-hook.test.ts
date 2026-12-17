import { describe, it, expect } from "vitest";
import { eq } from "drizzle-orm";
import { getAuth, getDb, userConfig } from "@week0/db/server";

describe("user create hook", () => {
  it("inserts a user_config row with null theme preferences on user creation", async () => {
    const auth = getAuth();
    const result = await auth.api.signInAnonymous({ headers: new Headers() });
    const userId = result?.user.id;
    expect(userId).toBeDefined();

    const cfg = await getDb().query.userConfig.findFirst({
      where: eq(userConfig.userId, userId!),
    });
    expect(cfg).toBeDefined();
    expect(cfg?.themeKind).toBeNull();
    expect(cfg?.favoriteLightTheme).toBeNull();
    expect(cfg?.favoriteDarkTheme).toBeNull();
  });
});
