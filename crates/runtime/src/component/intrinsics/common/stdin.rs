use std::io::{self, Read};
use std::sync::atomic::{AtomicBool, Ordering};

use crate::component::host;

pub(crate) struct HostStdin {
    // since reading on the java side is not guaranteed to read all at once,
    // we keep a buffer in the rust side to drain
    leftover: Vec<u8>,

    // we use this atomic signal to make sure that the browser opens stdin when
    // first called, thoughts: couldn't this be a tokio primitive? atomicbool might
    // cause weird behavior/slowdown on heavy stdin reads, but if a student is
    // pulling stdin in multiple threads i think they shouldn't be using this site lol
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

        // buffer length may exceed u32::max
        let max = u32::try_from(buf.len()).unwrap_or(u32::MAX);

        let bytes = host::read_stdin(max);

        if bytes.is_empty() {
            return Ok(0);
        }

        let take = bytes.len().min(buf.len());

        buf[..take].copy_from_slice(&bytes[..take]);

        if take < bytes.len() {
            // guaranteed to be empty before extend by earlier drain, may still resize
            self.leftover.extend_from_slice(&bytes[take..]);
        }

        Ok(take)
    }
}
