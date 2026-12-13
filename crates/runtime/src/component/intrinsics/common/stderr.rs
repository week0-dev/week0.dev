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
