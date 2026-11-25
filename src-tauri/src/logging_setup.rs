//! File logging with size-based rotation (5MB x 3 files) under `<data>/logs`.
//! Item text is never logged here; frontend decides debug logging.
use log::{LevelFilter, Log, Metadata, Record};
use std::fs::{self, File, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

const MAX_BYTES: u64 = 5 * 1024 * 1024;
const KEEP: usize = 3;

struct RotatingLogger {
    path: PathBuf,
    file: Mutex<File>,
}

fn rotate(path: &Path) {
    for i in (1..KEEP).rev() {
        let from = path.with_extension(format!("log.{i}"));
        let to = path.with_extension(format!("log.{}", i + 1));
        let _ = fs::rename(from, to);
    }
    let _ = fs::rename(path, path.with_extension("log.1"));
}

impl Log for RotatingLogger {
    fn enabled(&self, _: &Metadata) -> bool {
        true
    }
    fn log(&self, r: &Record) {
        let Ok(mut f) = self.file.lock() else { return };
        if f.metadata().map(|m| m.len()).unwrap_or(0) >= MAX_BYTES {
            rotate(&self.path);
            if let Ok(nf) = OpenOptions::new()
                .create(true)
                .append(true)
                .open(&self.path)
            {
                *f = nf;
            }
        }
        let ts = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let _ = writeln!(f, "{ts} {} {}: {}", r.level(), r.target(), r.args());
    }
    fn flush(&self) {
        if let Ok(mut f) = self.file.lock() {
            let _ = f.flush();
        }
    }
}

/// Change verbosity at runtime (Settings "debug" toggle).
pub fn apply_debug(debug: bool) {
    log::set_max_level(if debug {
        LevelFilter::Debug
    } else {
        LevelFilter::Info
    });
}

/// Install the global logger. Errors are ignored (logging must never block startup).
pub fn init(data_dir: &Path, debug: bool) {
    let dir = data_dir.join("logs");
    if fs::create_dir_all(&dir).is_err() {
        return;
    }
    let path = dir.join("app.log");
    let Ok(file) = OpenOptions::new().create(true).append(true).open(&path) else {
        return;
    };
    let logger = RotatingLogger {
        path,
        file: Mutex::new(file),
    };
    if log::set_boxed_logger(Box::new(logger)).is_ok() {
        apply_debug(debug);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rotate_moves_current_to_dot_1() {
        let d = std::env::temp_dir().join(format!("pfl-log-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        let p = d.join("app.log");
        fs::write(&p, "x").unwrap();
        rotate(&p);
        assert!(!p.exists());
        assert!(d.join("app.log.1").exists());
    }
}
