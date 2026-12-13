//! tracing-subscriber → `host::log` bridge. ristretto emits via the
//! `tracing` facade; we install a json-formatting subscriber once per
//! instance, routing each event through the wit `host::log` import as
//! a single JSON line. The JS caller parses the line and feeds it to
//! its own logger (pino).

use std::io::{self, Write};
use std::sync::Once;

use tracing_subscriber::EnvFilter;
use tracing_subscriber::fmt::MakeWriter;
use tracing_subscriber::prelude::*;

use crate::component::host;

static LOG_INIT: Once = Once::new();

pub(super) fn init_logging() {
    LOG_INIT.call_once(|| {
        // Default to `warn` so ristretto's hot-path `debug!()` calls
        // (call_site_cache, jit, etc — ~70 sites, many per-method)
        // don't cross the host boundary on every invocation. Each
        // debug! here means a JSON encode + `host::log` call back into
        // JS, which dominates runtime for short programs. Override via
        // RUST_LOG if you need the detail.
        let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("warn"));
        let fmt_layer = tracing_subscriber::fmt::layer()
            .json()
            .with_writer(HostMakeWriter)
            .with_ansi(false);
        let _ = tracing_subscriber::registry()
            .with(filter)
            .with(fmt_layer)
            .try_init();
    });
}

struct HostMakeWriter;

impl<'a> MakeWriter<'a> for HostMakeWriter {
    type Writer = HostWriter;
    fn make_writer(&'a self) -> Self::Writer {
        HostWriter(Vec::new())
    }
}

/// Per-event buffer that flushes the full line to `host::log` on drop.
struct HostWriter(Vec<u8>);

impl Write for HostWriter {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        self.0.extend_from_slice(buf);
        Ok(buf.len())
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

impl Drop for HostWriter {
    fn drop(&mut self) {
        if self.0.is_empty() {
            return;
        }
        let text = String::from_utf8_lossy(&self.0);
        host::log(text.trim_end_matches('\n'));
    }
}
