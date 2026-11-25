import { useState } from "react";

interface Props {
  label: string;
  value: number;
  /** Filter currently off; re-enabling re-syncs the text to the value that will be sent. */
  disabled?: boolean;
  /** `null` = user cleared the box -> the filter is dropped (not "min 0"). */
  onValue: (value: number | null) => void;
}

/** Numeric min box that keeps its own text so clearing it is representable. */
export function FilterMinInput({ label, value, disabled = false, onValue }: Props) {
  const [text, setText] = useState(String(value));
  // Re-sync when the preset value changes from outside (new item) but not while typing.
  const [seen, setSeen] = useState(value);
  const [seenDisabled, setSeenDisabled] = useState(disabled);
  if (value !== seen || disabled !== seenDisabled) {
    const valueChanged = value !== seen;
    setSeen(value);
    setSeenDisabled(disabled);
    // An enabled filter must show exactly what is sent (blank box + old value = drift).
    const stale = text.trim() === "" || Number(text) !== value;
    if (stale && (!disabled || valueChanged)) setText(String(value));
  }
  return (
    <input
      type="number"
      aria-label={label}
      value={text}
      onChange={(e) => {
        const raw = e.target.value;
        setText(raw);
        const n = Number(raw);
        onValue(raw.trim() === "" || !Number.isFinite(n) ? null : n);
      }}
    />
  );
}
