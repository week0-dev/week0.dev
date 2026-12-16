//! Intrinsics are ristretto's method of mounting outside functionality into
//! the vm.

mod common;
mod practice_field;

pub(crate) use common::{HostStderr, HostStdin, HostStdout};
pub(crate) use practice_field::{entries as practice_field_entries, reset as practice_field_reset};
