//! Pure monitor selection for startup window placement (physical pixels).

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct MonitorRect {
    pub x: i32,
    pub y: i32,
    pub w: u32,
    pub h: u32,
    pub primary: bool,
}

impl MonitorRect {
    fn contains(&self, px: i32, py: i32) -> bool {
        px >= self.x
            && py >= self.y
            && (px as i64) < self.x as i64 + self.w as i64
            && (py as i64) < self.y as i64 + self.h as i64
    }
}

/// Returns (monitor index, window top-left). Saved pos inside some monitor -> keep;
/// else first non-primary monitor; else primary (or first); window centered.
pub fn pick_monitor(
    monitors: &[MonitorRect],
    saved: Option<(i32, i32)>,
    win_w: u32,
    win_h: u32,
) -> Option<(usize, (i32, i32))> {
    if monitors.is_empty() {
        return None;
    }
    if let Some((sx, sy)) = saved {
        if let Some(i) = monitors.iter().position(|m| m.contains(sx, sy)) {
            return Some((i, (sx, sy)));
        }
    }
    let idx = monitors
        .iter()
        .position(|m| !m.primary)
        .or_else(|| monitors.iter().position(|m| m.primary))
        .unwrap_or(0);
    let m = &monitors[idx];
    let x = m.x + (m.w as i32 - win_w as i32) / 2;
    let y = m.y + (m.h as i32 - win_h as i32) / 2;
    Some((idx, (x, y)))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mon(x: i32, primary: bool) -> MonitorRect {
        MonitorRect {
            x,
            y: 0,
            w: 1920,
            h: 1080,
            primary,
        }
    }

    #[test]
    fn none_when_no_monitors() {
        assert_eq!(pick_monitor(&[], None, 400, 300), None);
    }

    #[test]
    fn single_monitor_centers() {
        let r = pick_monitor(&[mon(0, true)], None, 400, 300).unwrap();
        assert_eq!(r, (0, (760, 390)));
    }

    #[test]
    fn two_monitors_prefers_non_primary() {
        let r = pick_monitor(&[mon(0, true), mon(1920, false)], None, 400, 300).unwrap();
        assert_eq!(r, (1, (2680, 390)));
    }

    #[test]
    fn saved_pos_on_removed_monitor_falls_back() {
        let r = pick_monitor(&[mon(0, true)], Some((2500, 100)), 400, 300).unwrap();
        assert_eq!(r.0, 0);
        assert_eq!(r.1, (760, 390));
    }

    #[test]
    fn valid_saved_pos_kept() {
        let r = pick_monitor(&[mon(0, true), mon(1920, false)], Some((100, 50)), 400, 300).unwrap();
        assert_eq!(r, (0, (100, 50)));
    }
}
