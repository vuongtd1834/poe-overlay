import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initI18n } from "../../i18n/i18n-init";
import { SettingsDialog } from "../settings-dialog";
import { defaultSettings } from "./fake-bridge";

describe("SettingsDialog: mouse copy button", () => {
  beforeEach(() => void initI18n("en"));

  it("defaults to Off and saves the picked side button", async () => {
    const onSave = vi.fn(async () => {});
    render(
      <SettingsDialog
        settings={{ ...defaultSettings, league: "Standard" }}
        leagues={[{ id: "Standard", text: "Standard" }]}
        recovered={false}
        onSave={onSave}
        onClose={() => {}}
        onReloadLeagues={() => {}}
      />,
    );
    const select = screen.getByLabelText("Copy item with mouse button") as HTMLSelectElement;
    expect(select.value).toBe("off");
    expect(screen.queryByText(/Windows only/)).toBeNull();

    fireEvent.change(select, { target: { value: "mouse5" } });
    expect(screen.getByText(/Windows only/)).toBeTruthy();
    fireEvent.click(screen.getByText("Save"));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0]).toEqual([
      expect.objectContaining({ mouseCopyButton: "mouse5", league: "Standard" }),
    ]);
  });
});
