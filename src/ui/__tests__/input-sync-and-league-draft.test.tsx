import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initI18n } from "../../i18n/i18n-init";
import { FilterMinInput } from "../filter-min-input";
import { SettingsDialog } from "../settings-dialog";
import type { Settings } from "../tauri-contract-types";

/** Mimics FilterPanel: clearing the box disables the filter, the checkbox re-enables it. */
function Harness() {
  const [f, setF] = useState({ value: 80, disabled: false });
  return (
    <>
      <input
        type="checkbox"
        aria-label="on"
        checked={!f.disabled}
        onChange={(e) => setF({ ...f, disabled: !e.target.checked })}
      />
      <FilterMinInput
        label="ilvl"
        value={f.value}
        disabled={f.disabled}
        onValue={(v) => setF(v === null ? { ...f, disabled: true } : { value: v, disabled: false })}
      />
      <output data-testid="sent">{f.disabled ? "off" : f.value}</output>
    </>
  );
}

describe("FilterMinInput sync (L-N2)", () => {
  it("re-ticking after clearing restores the sent value into the box", () => {
    render(<Harness />);
    const box = screen.getByLabelText("ilvl") as HTMLInputElement;
    fireEvent.change(box, { target: { value: "" } });
    expect(screen.getByTestId("sent").textContent).toBe("off");
    expect(box.value).toBe("");
    fireEvent.click(screen.getByLabelText("on"));
    expect(screen.getByTestId("sent").textContent).toBe("80");
    expect(box.value).toBe("80");
  });
});

describe("SettingsDialog league draft (L-N7)", () => {
  beforeEach(() => void initI18n("en"));
  it("does not overwrite an auto-picked league with empty on save", () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const settings = { league: "", language: "en" } as unknown as Settings;
    render(
      <SettingsDialog
        settings={settings}
        leagues={[{ id: "Runes of Aldur", text: "Runes of Aldur" }]}
        recovered={false}
        onSave={onSave}
        onClose={() => {}}
        onReloadLeagues={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ league: "Runes of Aldur" }));
  });
});
