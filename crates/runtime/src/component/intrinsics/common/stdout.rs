//! Ristretto's `java/io/FileOutputStream.writeBytes` intrinsic routes
//! writes to `vm.stdout()` when the file descriptor is 1 — which lets us
//! skip the full wasi:cli/stdout path (WASI fd_write → preview2-shim →
//! per-line JS buffering → postMessage per line). Each write becomes a
//! single `host::stdout(str)` call with the chunk the Java PrintStream
//! already assembled, so N println's cost N host-boundary calls instead
//! of ~N * 3.

use std::io::{self, Write};

use crate::component::host;

pub(crate) struct HostStdout;

impl Write for HostStdout {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        // Each writeBytes call carries a fully-encoded PrintStream chunk,
        // so from_utf8_lossy is exact in practice. We pass whatever
        // ristretto hands us; line splitting + styling is a JS concern.
        host::stdout(&String::from_utf8_lossy(bytes));
        Ok(bytes.len())
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}
