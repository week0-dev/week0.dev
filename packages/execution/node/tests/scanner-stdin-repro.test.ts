// Reproduction of a dev-observed NoSuchElementException from Scanner.nextLine().
// User's program prints a field, then calls scanner.nextLine() on a
// Scanner wrapping System.in. The error fires at ~6.66s with no stdin
// input ever provided — we want to know what the pipeline actually
// does under this timing.
import { describe, it, expect, beforeAll } from "vitest";

import { createSession, type Providers } from "@week0/execution";
import { createNodeProviders } from "../fixtures/providers";

const TEST_TIMEOUT_MS = 180_000;

let providers: Providers;

beforeAll(async () => {
  providers = createNodeProviders();
  await Promise.all([
    providers.teavmWasm(),
    providers.teavmSdk(),
    providers.jdkPreopen(),
  ]);
}, TEST_TIMEOUT_MS);

const USER_SRC = `import java.util.Scanner;

class Main {
    public static void main(String[] args) {
        Scanner scanner = new Scanner(System.in);
        System.out.println("about to read");
        String input = scanner.nextLine();
        System.out.println("got: " + input);
    }
}
`;

const ISR_SRC = `import java.io.InputStreamReader;

class Main {
    public static void main(String[] args) throws Exception {
        InputStreamReader r = new InputStreamReader(System.in);
        System.out.println("about to read");
        try {
          char[] cbuf = new char[16];
          int n = r.read(cbuf, 0, 16);
          System.out.println("got n=" + n + " text=[" + new String(cbuf, 0, Math.max(n, 0)) + "]");
        } catch (Throwable t) {
          System.out.println("ERROR class=" + t.getClass().getName() + " msg=" + t.getMessage());
          Throwable c = t.getCause();
          while (c != null) {
            System.out.println("  caused by " + c.getClass().getName() + ": " + c.getMessage());
            c = c.getCause();
          }
        }
    }
}
`;

const RAW_SYSIN_SRC = `class Main {
    public static void main(String[] args) throws Exception {
        System.out.println("System.in class: " + System.in.getClass().getName());
        try {
          // Unwrap BufferedInputStream to reach the underlying FileInputStream
          java.io.FilterInputStream fis = (java.io.FilterInputStream) System.in;
          java.lang.reflect.Field inField = java.io.FilterInputStream.class.getDeclaredField("in");
          inField.setAccessible(true);
          Object underlying = inField.get(fis);
          System.out.println("underlying class: " + underlying.getClass().getName());
          if (underlying instanceof java.io.FileInputStream) {
            java.io.FileDescriptor fd = ((java.io.FileInputStream) underlying).getFD();
            java.lang.reflect.Field fdField = java.io.FileDescriptor.class.getDeclaredField("fd");
            fdField.setAccessible(true);
            Object fdVal = fdField.get(fd);
            System.out.println("fd=" + fdVal);
          }
        } catch (Throwable t) {
          System.out.println("REFLECT ERROR: " + t.getClass().getName() + ": " + t.getMessage());
        }
        try {
          byte[] buf = new byte[16];
          int n = System.in.read(buf, 0, 16);
          System.out.println("got n=" + n + " b0=" + (buf[0] & 0xff) + " b1=" + (buf[1] & 0xff));
        } catch (Throwable t) {
          System.out.println("READ ERROR class=" + t.getClass().getName() + " msg=" + t.getMessage());
        }
    }
}
`;

const BUFREADER_SRC = `import java.io.BufferedReader;
import java.io.InputStreamReader;

class Main {
    public static void main(String[] args) throws Exception {
        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
        System.out.println("about to read");
        String line = br.readLine();
        System.out.println("got line=[" + line + "]");
    }
}
`;

describe("Scanner on System.in — reproduction", () => {
  it(
    "raw System.in.read(byte[], 0, 16) with 6 bytes pushed",
    async () => {
      const session = await createSession({ providers });
      session.onStdinRequested(() => {
        session.pushStdin(new TextEncoder().encode("right\n"));
      });
      const result = await session.run({
        files: { "Main.java": RAW_SYSIN_SRC },
      });
      session.dispose();
      console.log(`  stdout=${(result as { stdout?: string }).stdout}`);
      if (!result.ok) {
        throw new Error(
          `stage=${result.stage} error=${result.error} stdout=${(result as { stdout?: string }).stdout}`,
        );
      }
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "InputStreamReader.read(char[]) with 6 bytes pushed",
    async () => {
      const session = await createSession({ providers });
      session.onStdinRequested(() => {
        session.pushStdin(new TextEncoder().encode("right\n"));
      });
      const result = await session.run({ files: { "Main.java": ISR_SRC } });
      session.dispose();
      console.log(
        `  stdout=${result.ok ? result.stdout : (result as { stdout?: string }).stdout}`,
      );
      if (!result.ok) {
        throw new Error(
          `stage=${result.stage} error=${result.error} stdout=${(result as { stdout?: string }).stdout}`,
        );
      }
      expect(result.stdout).toContain("got n=6");
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "BufferedReader.readLine() with 6 bytes pushed",
    async () => {
      const session = await createSession({ providers });
      session.onStdinRequested(() => {
        session.pushStdin(new TextEncoder().encode("right\n"));
      });
      const result = await session.run({
        files: { "Main.java": BUFREADER_SRC },
      });
      session.dispose();
      console.log(
        `  stdout=${result.ok ? result.stdout : (result as { stdout?: string }).stdout}`,
      );
      if (!result.ok) {
        throw new Error(
          `stage=${result.stage} error=${result.error} stdout=${(result as { stdout?: string }).stdout}`,
        );
      }
      expect(result.stdout).toContain("got line=[right]");
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "pushes stdin immediately on first request",
    async () => {
      const session = await createSession({ providers });
      let requestedAt: number | undefined;
      const start = Date.now();
      session.onStdinRequested(() => {
        requestedAt = Date.now() - start;
        session.pushStdin(new TextEncoder().encode("right\n"));
      });
      const result = await session.run({ files: { "Main.java": USER_SRC } });
      session.dispose();
      console.log(
        `  stdin-requested fired at: ${requestedAt}ms, total: ${Date.now() - start}ms`,
      );
      if (!result.ok) {
        throw new Error(
          `stage=${result.stage} error=${result.error} stdout=${result.stdout}`,
        );
      }
      expect(result.stdout).toContain("got: right");
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "handles delayed stdin push (same as user-types-slowly scenario)",
    async () => {
      const session = await createSession({ providers });
      session.onStdinRequested(() => {
        setTimeout(() => {
          session.pushStdin(new TextEncoder().encode("hello\n"));
        }, 500);
      });
      const result = await session.run({ files: { "Main.java": USER_SRC } });
      session.dispose();
      if (!result.ok) {
        throw new Error(
          `stage=${result.stage} error=${result.error} stdout=${result.stdout}`,
        );
      }
      expect(result.stdout).toContain("got: hello");
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "user's robot-field program — 4 iterations then break",
    async () => {
      const session = await createSession({ providers });
      // Push all four lines at once — Scanner's internal CharBuffer
      // holds the pending input between nextLine() calls; subsequent
      // nextLine() pops from the buffer without another host read.
      session.onStdinRequested(() => {
        session.pushStdin(new TextEncoder().encode("up\nright\nright\nquit\n"));
      });
      const USER_SRC = `import java.util.Scanner;

class Main {
    public static int PADDING = 1;
    public static int FIELD_SIZE = 4;
    public static int DIM = FIELD_SIZE + PADDING * 2;

    public static void main(String[] args) {
        int rx = 2;
        int ry = 2;
        Scanner s = new Scanner(System.in);
        int iter = 0;
        while (iter++ < 10) {
            for (int y = 0; y < DIM; y++) {
                StringBuilder row = new StringBuilder();
                for (int x = 0; x < DIM; x++) {
                    if (x == rx && y == ry) row.append("R");
                    else if (x == 0 || x == DIM - 1) row.append("|");
                    else if (y == 0 || y == DIM - 1) row.append("-");
                    else row.append(" ");
                }
                System.out.println(row.toString());
            }
            System.out.println("");
            String in = s.nextLine();
            System.out.println("got=" + in);
            if (in.equals("up")) ry--;
            else if (in.equals("right")) rx++;
            else break;
        }
        System.out.println("done iter=" + iter);
    }
}
`;
      const result = await session.run({ files: { "Main.java": USER_SRC } });
      session.dispose();
      if (!result.ok) {
        throw new Error(
          `stage=${result.stage} error=${result.error} stdout=${result.stdout}`,
        );
      }
      expect(result.stdout).toContain("got=up");
      expect(result.stdout).toContain("got=right");
      expect(result.stdout).toContain("got=quit");
      expect(result.stdout).toContain("done iter=");
      // Three valid inputs then quit → broke out of loop; no EOF.
      expect(result.stdout).not.toContain("NoSuchElementException");
    },
    TEST_TIMEOUT_MS,
  );

  it("never pushes stdin — Scanner should hang, not EOF", async () => {
    const session = await createSession({ providers });
    let requestedAt: number | undefined;
    const start = Date.now();
    session.onStdinRequested(() => {
      requestedAt = Date.now() - start;
      // NEVER push.
    });
    // Deliberately short timeout: if Scanner is going to throw EOF
    // instead of hanging, it'll do so quickly; if it genuinely
    // suspends, we'll time out at ~5s.
    const runPromise = session.run({ files: { "Main.java": USER_SRC } });
    const timeout = new Promise<"timeout">((r) =>
      setTimeout(() => r("timeout"), 10_000),
    );
    const outcome = await Promise.race([runPromise, timeout]);
    session.dispose();
    console.log(
      `  stdin-requested fired at: ${requestedAt}ms, outcome: ${
        outcome === "timeout" ? "TIMEOUT (hung, as expected)" : "RESOLVED"
      }`,
    );
    if (outcome !== "timeout") {
      console.log("  run resolved:", JSON.stringify(outcome));
    }
    // We want HANG behavior — if resolved, something's EOF-ing early.
    expect(outcome).toBe("timeout");
  }, 30_000);
});
