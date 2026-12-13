use std::io::{self, Write};

use crate::component::host;

pub(crate) struct HostStdout;

impl Write for HostStdout {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        host::stdout(&String::from_utf8_lossy(bytes));

        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}
