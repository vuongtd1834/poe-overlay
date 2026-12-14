//! Pure decision: should a clipboard text be emitted as `item-copied`?
//! Only item-looking text is ever hashed/kept; everything else is dropped by the caller.
//!
//! The watcher re-reads an UNCHANGED clipboard every poll tick, so emission must be
//! change-based only. A time window would re-fire the same item periodically and the UI
//! would wipe its search results and filter edits each time.

pub const ITEM_PREFIX: &str = "Item Class:";
/// Some in-game panels (e.g. gem/skill panel, reward windows) copy items WITHOUT the
/// "Item Class:" line; such text starts at the rarity line. The parser handles both forms.
pub const RARITY_PREFIX: &str = "Rarity: ";
/// Section separator present in every item copy; guards the looser rarity-first form.
pub const SECTION_SEPARATOR: &str = "\n--------";
pub const MAX_ITEM_BYTES: usize = 16 * 1024;

/// FNV-1a 64-bit; stable, dependency-free, enough for change detection.
pub fn hash_text(text: &str) -> u64 {
    let mut h: u64 = 0xcbf29ce484222325;
    for b in text.as_bytes() {
        h ^= *b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    h
}

/// True for PoE item text within the size cap: "Item Class:" first, or rarity-first with
/// at least one item section separator.
pub fn is_item_text(text: &str) -> bool {
    text.len() <= MAX_ITEM_BYTES
        && (text.starts_with(ITEM_PREFIX)
            || (text.starts_with(RARITY_PREFIX) && text.contains(SECTION_SEPARATOR)))
}

/// Returns `Some(hash)` when `text` is an item that differs from the last emitted one.
/// The caller resets `last` to `None` when the clipboard stops holding an item, so
/// copying item A, then something else, then A again re-emits A.
pub fn should_emit(text: &str, last: Option<u64>) -> Option<u64> {
    if !is_item_text(text) {
        return None;
    }
    let hash = hash_text(text);
    (last != Some(hash)).then_some(hash)
}

#[cfg(test)]
mod tests {
    use super::*;

    const ITEM: &str = "Item Class: Belts\nRarity: Rare\n--------";

    #[test]
    fn emits_item() {
        assert_eq!(should_emit(ITEM, None), Some(hash_text(ITEM)));
    }

    #[test]
    fn ignores_non_item() {
        assert_eq!(should_emit("hello", None), None);
        assert_eq!(should_emit(" Item Class: x", None), None);
        assert!(!is_item_text("hello"));
    }

    #[test]
    fn accepts_item_copied_without_item_class_line() {
        let gem = "Rarity: Gem\nProjected Mirage\n--------\nLevel: 14";
        assert!(is_item_text(gem));
        let crlf = "Rarity: Rare\r\nGrim Bane\r\nVaal Mask\r\n--------\r\nItem Level: 80";
        assert!(is_item_text(crlf));
        // Rarity-first text without item sections is not an item.
        assert!(!is_item_text("Rarity: rare drops today"));
        assert!(!is_item_text("Rarity: X\nfoo"));
        assert_eq!(should_emit(gem, None), Some(hash_text(gem)));
    }

    #[test]
    fn ignores_oversized() {
        let big = format!("{ITEM}{}", "a".repeat(MAX_ITEM_BYTES));
        assert_eq!(should_emit(&big, None), None);
    }

    #[test]
    fn unchanged_clipboard_never_re_emits() {
        // Regression: a 5s window used to re-emit the same item and clear search results.
        let last = Some(hash_text(ITEM));
        for _ in 0..1000 {
            assert_eq!(should_emit(ITEM, last), None);
        }
    }

    #[test]
    fn different_item_emits_immediately() {
        let last = Some(hash_text(ITEM));
        let other = "Item Class: Rings\nRarity: Rare";
        assert_eq!(should_emit(other, last), Some(hash_text(other)));
    }

    #[test]
    fn same_item_re_emits_after_reset() {
        // Caller resets `last` when clipboard held non-item content in between.
        assert!(should_emit(ITEM, None).is_some());
    }
}
