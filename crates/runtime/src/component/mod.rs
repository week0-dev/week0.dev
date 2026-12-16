use std::sync::Arc;

use ristretto_classloader::{ClassPath, ClassPathEntry, Memory};
use ristretto_vm::{ConfigurationBuilder, VM};
use tokio::sync::Mutex;

wit_bindgen::generate!({
    path: "wit",
    world: "runtime",
});

pub(crate) use learnrobotics::runtime::host;
pub(crate) use learnrobotics::runtime::practice_field;

mod intrinsics;
mod logging;

use intrinsics::{HostStderr, HostStdin, HostStdout, practice_field_entries, practice_field_reset};
use logging::init_logging;

struct Component;

impl Guest for Component {
    fn ping() {
        init_logging();

        tracing::info!(target: env!("CARGO_PKG_NAME"), "ping invoked");
        tracing::debug!(target: env!("CARGO_PKG_NAME"), wasm_target = "wasm32-wasip2", "ping details");

        host::log("Runtime component has been initialized");

        tracing::info!(target: env!("CARGO_PKG_NAME"), "ping complete");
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
    // Every `run` dispatch starts on a fresh practice field. The wasm
    // instance may be reused across runs, so the module-level FIELD
    // mutex has to be explicitly cleared here - no OnceLock-style
    // lazy init to avoid cross-run state leakage.
    practice_field_reset();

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

    let mut builder = ConfigurationBuilder::new()
        .java_home(std::path::PathBuf::from(java_home))
        .class_path(ClassPath::new(entries))
        .main_class(main_class)
        // I believe JIT does not work in WASM, see https://github.com/theseus-rs/ristretto/issues/344
        .interpreted(true)
        .stdin(Arc::new(Mutex::new(HostStdin::new())))
        .stdout(Arc::new(Mutex::new(HostStdout)))
        .stderr(Arc::new(Mutex::new(HostStderr)));
    for (signature, method) in practice_field_entries() {
        builder = builder.intrinsic(signature, method);
    }
    let configuration = builder.build().map_err(|e| e.to_string())?;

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
