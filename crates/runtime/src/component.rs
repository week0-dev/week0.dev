//! Wasm component glue around ristretto_vm. Only compiled under
//! `target_family = "wasm"`; the host build sees an empty module so the
//! `parse` helpers remain independently testable.

use std::io::{self, Read, Write};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Once};

use ristretto_classloader::{ClassPath, ClassPathEntry, Memory};
use ristretto_vm::{Compiler, ConfigurationBuilder, VM};
use tokio::sync::Mutex;
use tracing_subscriber::EnvFilter;
use tracing_subscriber::fmt::MakeWriter;
use tracing_subscriber::prelude::*;

use crate::parse::extract_class_name;

wit_bindgen::generate!({
    path: "wit",
    world: "runtime",
});

use learnrobotics::runtime::host;

struct Component;

impl Guest for Component {
    fn ping() {
        init_logging();
        tracing::info!(target: env!("CARGO_PKG_NAME"), "ping invoked");
        tracing::debug!(target: env!("CARGO_PKG_NAME"), wasm_target = "wasm32-wasip2", "ping details");
        host::log("hello world");
        tracing::info!(target: env!("CARGO_PKG_NAME"), "ping complete");
    }

    fn compile(source: String) -> Result<Vec<u8>, String> {
        init_logging();
        run_compile(&source)
    }

    fn run(
        java_home: String,
        classpath: Vec<String>,
        user_classes: Vec<(String, Vec<u8>)>,
        main_class: String,
    ) -> Result<(), String> {
        init_logging();
        run_classes(&java_home, &classpath, user_classes, &main_class)
    }
}

export!(Component);

fn run_compile(source: &str) -> Result<Vec<u8>, String> {
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .map_err(|e| e.to_string())?;
    runtime.block_on(compile_async(source))
}

async fn compile_async(source: &str) -> Result<Vec<u8>, String> {
    let class_name = extract_class_name(source)
        .ok_or_else(|| "no class declaration found in source".to_string())?;
    let configuration = ConfigurationBuilder::new()
        .build()
        .map_err(|e| e.to_string())?;
    let compiler = Compiler::new(configuration)
        .await
        .map_err(|e| e.to_string())?;
    let compiled = compiler
        .compile_source(&class_name, source)
        .await
        .map_err(|e| e.to_string())?;
    compiled
        .get(&class_name)
        .map(<[u8]>::to_vec)
        .ok_or_else(|| format!("compiled output missing class {class_name}"))
}

fn run_classes(
    java_home: &str,
    classpath: &[String],
    user_classes: Vec<(String, Vec<u8>)>,
    main_class: &str,
) -> Result<(), String> {
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .map_err(|e| e.to_string())?;
    runtime.block_on(run_classes_async(
        java_home,
        classpath,
        user_classes,
        main_class,
    ))
}

async fn run_classes_async(
    java_home: &str,
    classpath: &[String],
    user_classes: Vec<(String, Vec<u8>)>,
    main_class: &str,
) -> Result<(), String> {
    let memory = Memory::new("user-classes");
    for (name, bytes) in &user_classes {
        tracing::debug!(
            target: env!("CARGO_PKG_NAME"),
            class = %name,
            bytes = bytes.len(),
            "registering user class",
        );
        memory.add_class(bytes).await.map_err(|e| e.to_string())?;
    }
    let mut entries: Vec<ClassPathEntry> = classpath.iter().map(ClassPathEntry::new).collect();
    entries.push(ClassPathEntry::Memory(memory));

    let configuration = ConfigurationBuilder::new()
        .java_home(std::path::PathBuf::from(java_home))
        .class_path(ClassPath::new(entries))
        .main_class(main_class)
        // Pure interpreter, no JIT. For short-lived browser programs
        // the JIT's compile cost dominates any throughput win; matches
        // what ristretto's own playground ships with.
        .interpreted(true)
        .stdin(Arc::new(Mutex::new(HostStdin::new())))
        .stdout(Arc::new(Mutex::new(HostStdout)))
        .stderr(Arc::new(Mutex::new(HostStderr)))
        .build()
        .map_err(|e| e.to_string())?;
    tracing::info!(
        target: env!("CARGO_PKG_NAME"),
        java_home = %java_home,
        classpath_entries = classpath.len(),
        user_classes = user_classes.len(),
        main_class = %main_class,
        "booting ristretto VM",
    );
    let vm = VM::new(configuration).await.map_err(|e| e.to_string())?;
    vm.invoke_main(&[] as &[&str])
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}

// -- logging bridge ---------------------------------------------------------
//
// ristretto emits via the `tracing` facade. We install a json-formatting
// subscriber once per instance, routing each event through the wit `host::log`
// import as a single JSON line. The JS caller parses the line and feeds it to
// its own logger (pino).

static LOG_INIT: Once = Once::new();

fn init_logging() {
    LOG_INIT.call_once(|| {
        // Default to `warn` so ristretto's hot-path `debug!()` calls
        // (call_site_cache, jit, etc — ~70 sites, many per-method)
        // don't cross the host boundary on every invocation. Each
        // debug! here means a JSON encode + `host::log` call back into
        // JS, which dominates runtime for short programs. Override via
        // RUST_LOG if you need the detail.
        let filter = EnvFilter::try_from_default_env()
            .unwrap_or_else(|_| EnvFilter::new("warn"));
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

// -- stdout / stderr bridges ------------------------------------------
//
// Ristretto's `java/io/FileOutputStream.writeBytes` intrinsic routes
// writes to `vm.stdout()` / `vm.stderr()` when the file descriptor is
// 1 or 2 — which lets us skip the full wasi:cli/stdout path (WASI
// fd_write → preview2-shim → per-line JS buffering → postMessage per
// line). Each write becomes a single `host::stdout(str)` call with the
// chunk the Java PrintStream already assembled, so N println's cost N
// host-boundary calls instead of ~N * 3.

struct HostStdout;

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

struct HostStderr;

impl Write for HostStderr {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        host::stderr(&String::from_utf8_lossy(bytes));
        Ok(bytes.len())
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

// -- stdin bridge -----------------------------------------------------
//
// Ristretto's wasm `FileInputStream.readBytes` branch calls the sync
// `Read::read` on whatever we installed via
// `ConfigurationBuilder::stdin`. JSPI lets `host::read_stdin` return a
// JS Promise and the guest suspends until it resolves — same mechanism
// `Thread.sleep` already uses via `wasi:io/poll.block`. From Rust's
// perspective the call looks synchronous.
//
// `read_stdin` may return more bytes than fit in `buf` (e.g. the user
// pasted a long line). We stash the overflow in `leftover` and drain
// it on the next `read` call before asking the host for more.

struct HostStdin {
    leftover: Vec<u8>,
    first_read_fired: AtomicBool,
}

impl HostStdin {
    fn new() -> Self {
        Self {
            leftover: Vec::new(),
            first_read_fired: AtomicBool::new(false),
        }
    }
}

impl Read for HostStdin {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        if buf.is_empty() {
            return Ok(0);
        }
        if !self.leftover.is_empty() {
            let take = self.leftover.len().min(buf.len());
            buf[..take].copy_from_slice(&self.leftover[..take]);
            self.leftover.drain(..take);
            return Ok(take);
        }
        if !self.first_read_fired.swap(true, Ordering::Relaxed) {
            host::stdin_requested();
        }
        let max = u32::try_from(buf.len()).unwrap_or(u32::MAX);
        let bytes = host::read_stdin(max);
        if bytes.is_empty() {
            return Ok(0);
        }
        let take = bytes.len().min(buf.len());
        buf[..take].copy_from_slice(&bytes[..take]);
        if take < bytes.len() {
            self.leftover.extend_from_slice(&bytes[take..]);
        }
        Ok(take)
    }
}
