//! Persisted user settings. Contains no secrets (no session cookies) by design.
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowPos {
    pub x: i32,
    pub y: i32,
}

/// Optional mouse side button that copies the hovered item (sends Ctrl+Alt+C to PoE2).
/// Off by default: enabling it installs a Windows mouse hook (see `mouse_copy`).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MouseCopyButton {
    /// XButton1 ("back")
    Mouse4,
    /// XButton2 ("forward")
    Mouse5,
    /// Unknown values in a hand-edited file also map here instead of resetting all settings
    /// (serde requires the `other` variant to be last).
    #[default]
    #[serde(other)]
    Off,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub league: String,
    /// "en" | "vi"
    pub language: String,
    pub ninja_ttl_min: u64,
    pub paused: bool,
    pub window_pos: Option<WindowPos>,
    pub debug: bool,
    pub mouse_copy_button: MouseCopyButton,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            league: String::new(),
            language: "en".into(),
            ninja_ttl_min: 45,
            paused: false,
            window_pos: None,
            debug: false,
            mouse_copy_button: MouseCopyButton::Off,
        }
    }
}

/// Allowed poe.ninja cache TTL range (minutes); also guards `ttl * 60_000` overflow.
pub const MIN_NINJA_TTL_MIN: u64 = 5;
pub const MAX_NINJA_TTL_MIN: u64 = 1440;

pub fn clamp_ninja_ttl_min(v: u64) -> u64 {
    v.clamp(MIN_NINJA_TTL_MIN, MAX_NINJA_TTL_MIN)
}

impl Settings {
    /// Normalise out-of-range values (hand-edited file or odd UI input).
    pub fn sanitized(mut self) -> Self {
        self.ninja_ttl_min = clamp_ninja_ttl_min(self.ninja_ttl_min);
        self
    }

    /// Apply the UI-editable subset onto self; Rust-owned fields (`paused`, `window_pos`)
    /// are kept, so a stale UI copy can never clobber them.
    pub fn merge_user_edits(&mut self, edits: &Settings) {
        self.league = edits.league.clone();
        self.language = edits.language.clone();
        self.ninja_ttl_min = clamp_ninja_ttl_min(edits.ninja_ttl_min);
        self.debug = edits.debug;
        self.mouse_copy_button = edits.mouse_copy_button;
    }
}

/// Result of loading settings; `recovered` tells the UI a corrupt file was reset.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadedSettings {
    pub settings: Settings,
    pub recovered: bool,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn no_secret_fields() {
        let v = serde_json::to_value(Settings::default()).unwrap();
        let mut keys: Vec<_> = v.as_object().unwrap().keys().cloned().collect();
        keys.sort();
        assert_eq!(
            keys,
            vec![
                "debug",
                "language",
                "league",
                "mouseCopyButton",
                "ninjaTtlMin",
                "paused",
                "windowPos"
            ]
        );
    }

    #[test]
    fn ttl_is_clamped() {
        assert_eq!(clamp_ninja_ttl_min(0), 5);
        assert_eq!(clamp_ninja_ttl_min(45), 45);
        assert_eq!(clamp_ninja_ttl_min(u64::MAX), 1440);
    }

    #[test]
    fn merge_keeps_rust_owned_fields() {
        let mut stored = Settings {
            paused: true,
            window_pos: Some(WindowPos { x: 1, y: 2 }),
            ..Settings::default()
        };
        let edits = Settings {
            league: "Dawn".into(),
            language: "vi".into(),
            ninja_ttl_min: 1,
            debug: true,
            paused: false,
            window_pos: None,
            mouse_copy_button: MouseCopyButton::Mouse5,
        };
        stored.merge_user_edits(&edits);
        assert_eq!(stored.league, "Dawn");
        assert_eq!(stored.language, "vi");
        assert_eq!(stored.ninja_ttl_min, 5);
        assert!(stored.debug && stored.paused);
        assert_eq!(stored.mouse_copy_button, MouseCopyButton::Mouse5);
        assert_eq!(stored.window_pos, Some(WindowPos { x: 1, y: 2 }));
    }

    #[test]
    fn partial_json_uses_defaults() {
        let s: Settings = serde_json::from_str(r#"{"league":"Dawn"}"#).unwrap();
        assert_eq!(s.league, "Dawn");
        assert_eq!(s.ninja_ttl_min, 45);
        assert_eq!(s.mouse_copy_button, MouseCopyButton::Off);
    }

    #[test]
    fn mouse_copy_button_serde() {
        let s: Settings = serde_json::from_str(r#"{"mouseCopyButton":"mouse5"}"#).unwrap();
        assert_eq!(s.mouse_copy_button, MouseCopyButton::Mouse5);
        // Unknown value falls back to Off instead of failing the whole file.
        let s: Settings = serde_json::from_str(r#"{"mouseCopyButton":"mouse9"}"#).unwrap();
        assert_eq!(s.mouse_copy_button, MouseCopyButton::Off);
        let v = serde_json::to_value(MouseCopyButton::Mouse4).unwrap();
        assert_eq!(v, "mouse4");
    }
}
