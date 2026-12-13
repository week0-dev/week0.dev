// Regression tests for the three ristretto intrinsics that must treat
// standard-stream file descriptors (stdin=0, stdout=1, stderr=2) as a
// valid-but-unmapped slot in `file_handles`. Standard streams don't
// live in the handle table — stdin bytes flow through `vm.stdin()` and
// stdout/stderr writes through `vm.stdout()`/`vm.stderr()`, both of
// which `ConfigurationBuilder` installs ahead of VM boot.
//
// Without the fd-0/1/2 fallback in each intrinsic these programs fail
// with `IOException: File handle not found: {fd}`; with it, each
// returns a stdin-shaped default. The three paths guarded:
//
//   1. java/io/FileDescriptor.sync0()V            → Ok(None)   (no-op)
//   2. java/io/FileInputStream.isRegularFile0(..) → Ok(false)
//   3. java/io/FileInputStream.skip0(J)J          → Ok(0L)
//
// Companion ristretto-side regression test lives at
// `crates/ristretto/tests/file/file-descriptor/Test.java`. Upstream
// discussion: ristretto PR against theseus-rs/ristretto's main (branch
// `file-descriptor-fix`).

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

// ---------------------------------------------------------------------
// Scenario 1 — FileDescriptor.sync0()V on stdout (fd=1) + stderr (fd=2)
// ---------------------------------------------------------------------
// `FileOutputStream.getFD().sync()` lands on the `sync0` intrinsic.
// For file-backed descriptors it fsyncs; for stdout/stderr it must be
// a silent no-op. Without the fallback this throws IOException before
// any of our "ok" markers print.
const SYNC0_SRC = `import java.io.FileOutputStream;
import java.io.FileDescriptor;

class Main {
    public static void main(String[] args) throws Exception {
        try {
            new FileOutputStream(FileDescriptor.out).getFD().sync();
            System.out.println("sync stdout ok");
        } catch (Throwable t) {
            System.out.println("sync stdout FAIL: " + t.getClass().getSimpleName() + ": " + t.getMessage());
        }
        try {
            new FileOutputStream(FileDescriptor.err).getFD().sync();
            System.out.println("sync stderr ok");
        } catch (Throwable t) {
            System.out.println("sync stderr FAIL: " + t.getClass().getSimpleName() + ": " + t.getMessage());
        }
    }
}
`;

// ---------------------------------------------------------------------
// Scenario 2 — FileInputStream.isRegularFile0(FileDescriptor)Z on stdin
// ---------------------------------------------------------------------
// JDK 23+ `FileChannel.size()` probes `isRegularFile0` before the
// length computation. Wrapping `FileDescriptor.in` in a FIS and
// touching its channel is the cleanest path. With the fallback the
// probe reports `false`; the channel-size call then takes the
// non-regular branch (NonSeekable- or IOException-shaped, varies by
// JDK). Without the fallback the probe itself throws `File handle
// not found: 0`, which is the signature we want to NOT see.
const IS_REGULAR_FILE_SRC = `import java.io.FileInputStream;
import java.io.FileDescriptor;

class Main {
    public static void main(String[] args) throws Exception {
        FileInputStream in = new FileInputStream(FileDescriptor.in);
        try {
            long size = in.getChannel().size();
            // If we got here, stdin reported a size — surprising but not fatal.
            System.out.println("channel size on stdin: " + size);
        } catch (Throwable t) {
            // Any exception here is acceptable EXCEPT "File handle not found".
            // That exact text is the fallback's regression signature.
            System.out.println("channel size on stdin threw: " + t.getClass().getSimpleName() + ": " + t.getMessage());
        }
    }
}
`;

// ---------------------------------------------------------------------
// Scenario 3 — FileInputStream.skip0(J)J on stdin (fd=0)
// ---------------------------------------------------------------------
// `System.in.skip(n)` delegates to `skip0` for a cold stream (no bytes
// buffered). With the fallback this returns 0L — the Java contract
// explicitly permits a smaller-than-requested return, and 0 is correct
// for non-seekable stdin. Without the fallback it throws
// `IOException: File handle not found: 0`.
//
// No stdin is pushed for this scenario — the fallback short-circuits
// before anything tries to read.
const SKIP0_SRC = `class Main {
    public static void main(String[] args) throws Exception {
        try {
            long skipped = System.in.skip(10);
            System.out.println("skip(10) returned: " + skipped);
        } catch (Throwable t) {
            System.out.println("skip(10) FAIL: " + t.getClass().getSimpleName() + ": " + t.getMessage());
        }
    }
}
`;

describe("stdio fd intrinsic fallbacks", () => {
  it(
    "FileDescriptor.sync0 on stdout + stderr is a no-op",
    async () => {
      const session = await createSession({ providers });
      const result = await session.run({ files: { "Main.java": SYNC0_SRC } });
      session.dispose();
      if (!result.ok) {
        throw new Error(
          `stage=${result.stage} error=${result.error} stdout=${result.stdout}`,
        );
      }
      expect(result.stdout).toContain("sync stdout ok");
      expect(result.stdout).toContain("sync stderr ok");
      expect(result.stdout).not.toMatch(/File handle not found/i);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "FileInputStream.isRegularFile0 on stdin does not raise 'File handle not found'",
    async () => {
      const session = await createSession({ providers });
      const result = await session.run({
        files: { "Main.java": IS_REGULAR_FILE_SRC },
      });
      session.dispose();
      if (!result.ok) {
        throw new Error(
          `stage=${result.stage} error=${result.error} stdout=${result.stdout}`,
        );
      }
      // The specific channel outcome varies (NonReadable/IO/ClosedByInterrupt),
      // but the one failure mode we're regression-testing is the
      // unmapped-fd-0 IOException from isRegularFile0.
      expect(result.stdout).not.toMatch(/File handle not found/i);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "FileInputStream.skip0 on stdin returns 0",
    async () => {
      const session = await createSession({ providers });
      const result = await session.run({ files: { "Main.java": SKIP0_SRC } });
      session.dispose();
      if (!result.ok) {
        throw new Error(
          `stage=${result.stage} error=${result.error} stdout=${result.stdout}`,
        );
      }
      expect(result.stdout).toContain("skip(10) returned: 0");
      expect(result.stdout).not.toMatch(/File handle not found/i);
    },
    TEST_TIMEOUT_MS,
  );
});
