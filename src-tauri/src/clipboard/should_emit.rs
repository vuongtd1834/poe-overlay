//! Pure decision: should a clipboard text be emitted as `item-copied`?
//! Only item-looking text is ever hashed/kept; everything else is dropped by the caller.
use std::time::{Duration, Instant};

pub const ITEM_PREFIX: &str = "Item Class:";
pub const MAX_ITEM_BYTES: usize = 16 * 1024;
pub const DEDUPE_WINDOW: Duration = Duration::from_secs(5);

/// FNV-1a 64-bit; stable, dependency-free, enough for dedupe.
pub fn hash_text(text: &str) -> u64 {
    let mut h: u64 = 0xcbf29ce484222325;
    for b in text.as_bytes() {
        h ^= *b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    h
}

/// Returns `Some(hash)` when the text should be emitted.
pub fn should_emit(text: &str, last: Option<(u64, Instant)>, now: Instant) -> Option<u64> {
    if text.len() > MAX_ITEM_BYTES || !text.starts_with(ITEM_PREFIX) {
        return None;
    }
    let hash = hash_text(text);
    match last {
        Some((h, ts)) if h == hash && now.saturating_duration_since(ts) < DEDUPE_WINDOW => None,
        _ => Some(hash),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ITEM: &str = "Item Class: Belts\nRarity: Rare\n--------";

    #[test]
    fn emits_item() {
        let now = Instant::now();
        assert_eq!(should_emit(ITEM, None, now), Some(hash_text(ITEM)));
    }

    #[test]
    fn ignores_non_item() {
        assert_eq!(should_emit("hello", None, Instant::now()), None);
        assert_eq!(should_emit(" Item Class: x", None, Instant::now()), None);
    }

    #[test]
    fn ignores_oversized() {
        let big = format!("{ITEM}{}", "a".repeat(MAX_ITEM_BYTES));
        assert_eq!(should_emit(&big, None, Instant::now()), None);
    }

    #[test]
    fn dedupes_within_window_only() {
        let t0 = Instant::now();
        let last = Some((hash_text(ITEM), t0));
        assert_eq!(should_emit(ITEM, last, t0 + Duration::from_secs(4)), None);
        assert!(should_emit(ITEM, last, t0 + Duration::from_secs(5)).is_some());
    }

    #[test]
    fn different_item_emits_immediately() {
        let t0 = Instant::now();
        let last = Some((hash_text(ITEM), t0));
        let other = "Item Class: Rings\nRarity: Rare";
        assert!(should_emit(other, last, t0 + Duration::from_secs(1)).is_some());
    }
}
