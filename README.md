# poe-filter-local

Local-only PoE2 price checker (Tauri 2 + React + TypeScript). Windows target; Linux for dev/CI.

## Tải và cài đặt (người dùng)

Yêu cầu: Windows 10/11 64-bit, Path of Exile 2 client tiếng Anh. Không cần quyền admin.

### 1. Tải về

Vào trang [Releases](https://github.com/vuongtd1834/poe-overlay/releases), mở bản mới nhất, mục **Assets**, chọn **một** trong ba file:

| File                                               | Dùng khi                                                                                     |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `poe-filter-local_X.Y.Z_x64-setup.exe`             | Khuyên dùng. Bộ cài thường, tự cài WebView2 nếu máy thiếu.                                   |
| `poe-filter-local_X.Y.Z_x64_en-US.msi`             | Muốn cài bằng MSI.                                                                           |
| `poe-filter-local-vX.Y.Z-windows-x64-portable.zip` | Không muốn cài. Giải nén, chạy `poe-filter-local.exe`. Cần WebView2 (có sẵn trên Win 10/11). |

### 2. Cài đặt

1. Chạy file vừa tải.
2. Windows SmartScreen sẽ cảnh báo vì app chưa ký số (unsigned): bấm **More info** → **Run anyway**.
3. Làm theo bộ cài, rồi mở **poe-filter-local** từ Start menu.

Bản portable: giải nén vào một thư mục bạn có quyền ghi (ví dụ `D:\Tools\poe-filter-local`), chạy `poe-filter-local.exe`.

### 3. Thiết lập lần đầu

1. Bấm **Settings**, chọn **League** (bấm **Reload leagues** nếu danh sách trống), chọn **Language** EN/VI, bấm **Save**.
2. Tùy chọn: **Copy item with mouse button** = Mouse 4/Mouse 5 để copy item bằng nút chuột phụ khi đang ở trong game. Mặc định Off.

Có 2 màn hình thì cửa sổ app tự mở ở màn hình phụ. Một màn hình thì nên để game ở chế độ **Windowed Fullscreen** để thấy được cửa sổ app.

### 4. Cách dùng

- Rê chuột lên item trong game, nhấn **Ctrl+Alt+C** (currency chỉ cần **Ctrl+C**). App tự đọc clipboard.
- Currency, fragment, essence, rune…: giá từ poe.ninja hiện ngay.
- Rare, magic, waystone, jewel, unique, gem: chỉnh filter, bấm **Search** để tra trade. Bấm **Trade ↗** để mở cùng lượt tìm trên trang trade (liên hệ người bán).
- **Pause** để tạm ngừng theo dõi clipboard.

### Cập nhật và gỡ cài đặt

- Cập nhật: tải bản mới ở Releases, cài đè lên bản cũ. Settings được giữ nguyên.
- Gỡ: **Settings → Apps → Installed apps → poe-filter-local → Uninstall**. Bản portable: xóa thư mục.
- Settings lưu ở `%APPDATA%\poe-filter-local\settings.json`, log ở `<thư mục cài>\logs\app.log` (dòng đầu ghi đường dẫn). Xóa thư mục `%APPDATA%\poe-filter-local` nếu muốn xóa sạch.

### Lỗi thường gặp

| Hiện tượng                         | Cách xử lý                                                                                                                    |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Copy item không có phản ứng        | Kiểm tra app không ở trạng thái Paused. Dùng Ctrl+Alt+C, không chỉ Ctrl+C.                                                    |
| "No league selected"               | Settings → chọn League → Save.                                                                                                |
| "Rate limited: Ns"                 | Chờ hết đếm ngược rồi bấm lại. App không tự gửi lại.                                                                          |
| "No aggregator price" (unique/gem) | Bình thường; bấm **Search** để tra trade.                                                                                     |
| Bản portable báo thiếu WebView2    | Cài [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) hoặc dùng bộ cài `setup.exe`. |

## Dev

    pnpm install
    pnpm tauri dev      # run app
    pnpm lint && pnpm typecheck && pnpm test
    cd src-tauri && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test

Linux deps (Debian/Ubuntu): `libwebkit2gtk-4.1-dev libsoup-3.0-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev libssl-dev patchelf`

Webview CSP forbids remote connections; all network access goes through Rust.

## Docs and release

See `docs/` (overview, architecture, code standards, deployment guide, `windows-smoke-checklist.md`). Pushing a `v*` tag builds an unsigned Windows installer into a draft GitHub Release. Anti-ban static check: `scripts/check-anti-ban-rules.sh`.
