//! Ristretto's wasm `FileInputStream.readBytes` branch calls the sync
//! `Read::read` on whatever we installed via
//! `ConfigurationBuilder::stdin`. JSPI lets `host::read_stdin` return a
//! JS Promise and the guest suspends until it resolves — same mechanism
//! `Thread.sleep` already uses via `wasi:io/poll.block`. From Rust's
//! perspective the call looks synchronous.
//!
//! `read_stdin` may return more bytes than fit in `buf` (e.g. the user
//! pasted a long line). We stash the overflow in `leftover` and drain
//! it on the next `read` call before asking the host for more.

use std::io::{self, Read};
use std::sync::atomic::{AtomicBool, Ordering};

use crate::component::host;

pub(crate) struct HostStdin {
    leftover: Vec<u8>,
    first_read_fired: AtomicBool,
}

impl HostStdin {
    pub(crate) fn new() -> Self {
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
