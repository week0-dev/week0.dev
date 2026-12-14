//! Intentional intrinsics for the `dev.week0.practice` Java package —
//! the Rust-side simulator surface that student code reaches via
//! `native` methods on `dev.week0.practice.Robot`.
//!
//! Each intrinsic is bound to `ConfigurationBuilder::intrinsic(...)`
//! in `component::run_classes_async` via `entries()`.

use std::sync::Arc;

use ristretto_classloader::Value;
use ristretto_vm::{IntrinsicMethod, Parameters, Result, Thread};

/// JVM descriptor key matching `public static native int probe()` on
/// `dev.week0.practice.Robot`. Returns `42` — the baseline demonstration
/// that end-to-end dispatch (Java → ristretto method registry → our
/// intrinsic → back to Java) works.
pub(crate) const PROBE_SIGNATURE: &str = "dev/week0/practice/Robot.probe()I";

fn probe(_thread: Arc<Thread>, _parameters: Parameters) -> Result<Option<Value>> {
    Ok(Some(Value::Int(42)))
}

/// All intrinsics this module contributes, ready to hand to
/// `ConfigurationBuilder::intrinsic(...)`.
pub(crate) fn entries() -> Vec<(&'static str, IntrinsicMethod)> {
    vec![(PROBE_SIGNATURE, IntrinsicMethod::Sync(probe))]
}
