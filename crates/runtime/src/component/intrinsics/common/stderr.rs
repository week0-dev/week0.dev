//! Companion to `stdout`: ristretto's `FileOutputStream.writeBytes`
//! intrinsic routes fd 2 writes here, which forward each chunk to
//! `host::stderr`.

use std::io::{self, Write};

use crate::component::host;

pub(crate) struct HostStderr;

impl Write for HostStderr {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        host::stderr(&String::from_utf8_lossy(bytes));
        Ok(bytes.len())
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}
