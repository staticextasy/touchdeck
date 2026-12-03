# TouchDeck

**Turn a phone or tablet into a customizable touch controller for Windows games.**

TouchDeck runs on your gaming PC and serves a full-screen browser control surface over your local network. Joysticks, buttons, and sliders feed a vJoy virtual controller that compatible games can bind as ordinary axes and buttons. No mobile app or cloud account is required.

[Features](#features) · [Quick start](#quick-start) · [Windows service](#windows-service) · [Configuration](#configuration) · [Troubleshooting](#troubleshooting) · [Development and testing](#development-and-testing)

## Features

- Independent multi-touch joysticks, momentary buttons with optional visual on/off state, and sliders.
- Eight virtual axes and 128 buttons; up to 100 controls per layout.
- Browser editor with drag, resize, duplicate, remove, axis mapping, inversion, dead zones, and response curves.
- Optional snap-to-grid with custom spacing from 1–25%, including decimals.
- Named saved layouts, automatic saving, JSON import/export, and a top-bar layout selector.
- Twin-stick, flight, and blank starting layouts. Twin-stick is the default.
- Four themes, custom interface accent, and optional background grid.
- Responsive phone/tablet layouts, fullscreen where supported, and keyboard activation for buttons.
- Immediate event-driven input, compact binary packets, bounded queues, and disconnect/watchdog neutralization.
- Windows setup, start, stop, restart, status, and service-uninstall scripts.

## Requirements and compatibility

| Component | Requirement |
| --- | --- |
| Game output | x64 Windows 10/11 and a working 64-bit vJoy installation |
| Manual server | Node.js 22 or newer; Windows PowerShell 5.1 for the native bridge |
| Service setup | Administrator access and internet access for dependencies |
| Phone/tablet | Browser with Pointer Events and WebSocket support, on the same trusted LAN |
| Game | DirectInput joystick support, or a separately configured input mapper |

**vJoy is DirectInput, not Xbox/XInput.** TouchDeck does not emulate an Xbox controller. Games accepting only XInput need a separate mapper. Browser preview works without vJoy, but preview does not create a game controller.

Native iPad/Android touch delivery, fullscreen behavior, game compatibility, and driver/service installation still require testing on the target hardware. See [testing](#development-and-testing) for the checks performed and remaining manual checks.

## Quick start

### Run manually

1. Install [Node.js](https://nodejs.org/) 22 or newer.
2. Download or clone this repository and open its folder:

   ```powershell
   git clone https://github.com/staticextasy/touchdeck.git
   cd touchdeck
   npm ci --ignore-scripts
   npm start
   ```

   Alternatively, double-click **Start TouchDeck.cmd**. It installs the locked runtime dependency if missing.
3. Keep the terminal open. On your phone/tablet, open the printed **Phone / tablet** address, for example `http://192.168.1.50:3210`.
4. Open **Settings → Connect device**, enter the pairing code printed by the server, and connect.
5. Only one browser can control the PC at a time. Disconnect it before pairing another device. Stop the manual server with **Ctrl+C**.

For PC-only preview, visit `http://localhost:3210`. Use the PC's LAN address from other devices, not `localhost`.

### Enable game input

Install vJoy from the [upstream releases](https://github.com/BrunnerInnovation/vJoy/releases). The manual launcher does not install drivers.

In **Configure vJoy**, enable the device selected in `settings.json` (default: **1**), all eight axes (X, Y, Z, Rx, Ry, Rz, Slider, Dial), and **128 buttons**. Close other feeders using that device, then restart TouchDeck. The browser should report **Connected · vJoy**.

Press **Win+R**, run `joy.cpl`, open the vJoy device's Properties, and move your browser controls. Once the axes and buttons respond there, bind them in the game. **Connected · preview** means no native input is being sent.

## Windows control panel

Open **TouchDeck Control Panel.cmd** and approve administrator access. The PowerShell Windows Forms app brings together install/update, start, stop, restart, and uninstall service actions, plus **Start without service** and **Open controller**. Setup adds the panel to the Start Menu.

The status area refreshes every three seconds and shows service state, the listening port when detected, and local network addresses. A listener does not prove native game input; check vJoy in the browser and joy.cpl. Public-network warnings explain when the private-only firewall rule may not apply.

Use **Edit settings for** to choose the service file (`%ProgramData%\TouchDeck\settings.json`) or manual file (in the extracted folder). The exact path is shown. Edit and save the port, listen address, pairing code, vJoy device/DLL, preview mode, timeouts, and queue size. Values are validated and the previous file is kept as `.bak`. **Save does not restart the server**: use Restart service, or stop and restart the manual server, to apply it. Switching files or closing asks before discarding unsaved edits.

Control panel actions run without command or PowerShell terminals. The **TouchDeck activity** window shows live output and errors; **View activity** reopens it. Manual mode runs in the background: **Start without service** becomes **Stop manual server**, and closing the panel asks to stop that server. The standalone Start TouchDeck.cmd launcher still uses a console. It uses its own settings file and a private-LAN firewall rule. Node.js must already be installed, either globally or by TouchDeck setup. Full administrator service operations still require validation on your machine; automated tests construct the panel and exercise its settings logic without installing anything.

## Windows service

Extract the entire release ZIP, then double-click **Setup TouchDeck.cmd** and approve administrator access. Setup keeps its administrator window open on completion or failure and writes a timestamped `TouchDeck-setup-*.log` in your Windows TEMP folder. Failed elevated runs also print the last log lines in the original window. Setup:

1. Downloads a private Node.js 22 runtime and checks its official SHA-256 checksum.
2. Installs locked npm dependencies and a checksum-verified WinSW 2.14.2 service wrapper.
3. Installs the signed vJoy 2.2.2.0 driver if missing. With an existing driver, it selects an unused device slot; existing devices are not reconfigured.
4. Configures eight axes and 128 buttons, installs an automatic delayed-start service under LocalService, and creates Start Menu shortcuts.
5. Adds a firewall rule limited to private networks and the local subnet.

If vJoy requests a reboot, setup stops; reboot and rerun setup. It never reboots automatically. HTTP readiness does not prove driver output: verify `joy.cpl` separately.

| Launcher | Action |
| --- | --- |
| Setup TouchDeck.cmd | Install or update the service copy |
| Start TouchDeck Service.cmd | Start the service |
| Stop TouchDeck Service.cmd | Stop and release inputs |
| Restart TouchDeck Service.cmd | Restart; apply server settings and update the port firewall rule |
| Status TouchDeck Service.cmd | Show service status, pairing code, and connection addresses |
| Uninstall TouchDeck Service.cmd | Remove service registration and its firewall rule |

App files: `%ProgramFiles%\TouchDeck`. Settings and logs: `%ProgramData%\TouchDeck`. After updating source files, rerun setup to update the installed copy. Do not run the manual server alongside the service on the same port.

**Uninstall preserves vJoy, other preinstalled software, app files, settings, logs, and browser layouts.** It does not run any shared dependency uninstaller. After service removal, retained TouchDeck folders and Start Menu shortcuts can be removed manually if no longer needed. Browser layouts can be removed through browser site-data settings; export them first if you want a backup.

### Upgrading from TouchFlight

Browser layouts are automatically read from the old `touchflight` storage key when no TouchDeck library exists, then saved under the new name. Keep the same browser, PC address, and port; export layouts before changing any of these.

For an old Windows service installation, run **Setup TouchDeck.cmd**. Setup recognizes the original TouchFlight service only at its expected installation path, reads its settings (or legacy service metadata), stops it to release the port/device, and reuses its configuration. After the new TouchDeck service passes its HTTP startup check, setup removes the old service registration and its firewall rule. It retains the old files and vJoy devices. If an upgrade fails, the old service may remain stopped; review the setup log before restarting either feeder. Back up the old settings and export layouts before upgrading.

Unrecognized service paths or missing legacy settings stop migration with an explanation. TOUCHFLIGHT_CONFIG remains accepted as a fallback for older manual launch environments; prefer TOUCHDECK_CONFIG going forward.

## Customize your controller

Use **Edit layout** to add, drag, resize, duplicate, or remove controls. Select a control to edit its label, color, mapping, or response. Joysticks use two axes; sliders use one. Assign distinct axes for independent controls. If controls share an axis, the last one in the layout wins. Buttons sharing a number are combined.

**Snap to grid:** Enable it in Edit layout and choose a spacing from 1–25%. Positions use percentages so they scale with the screen. Dragging snaps the upper-left corner; resizing snaps the right/bottom edges. Surface bounds and minimum sizes take priority. Changing spacing does not rearrange existing controls. Inspector number fields remain exact.

**Layouts:** Imports and starting presets create saved dropdown entries immediately. Edits and the selected layout autosave. **Save as…** creates a separate copy for a new name, or asks for confirmation before overwriting a matching name (case-insensitive). Imports and presets still receive a suffix when their name already exists. Use **Layouts** in the top bar to load or delete any saved entry; deleting asks for confirmation and switches to another saved layout. **Export / Import** transfers JSON layouts between browsers. Libraries are stored in this browser for this server address and port, not synchronized through the PC. Private browsing or clearing site data can erase them.

**Appearance:** Settings offers Classic dark, Daylight, Midnight blue, and High contrast themes, an interface accent color, and a decorative grid toggle. Appearance and edit-grid preferences persist per browser. Individual control colors remain editable independently.

**Input behavior:** Sliders hold their position unless return-to-center is enabled. Slider 0–100% travel maps to the full -1…1 axis range. Settings, editing, and resizing release held contacts and center axes while retaining latched toggle state. All button inputs are momentary: pressed while your finger/key is down and released when it lifts. The optional on/off toggle remembers only the button light, never a held game input. Both switching the light on and switching it off send a normal press/release. The light is a local reminder, not feedback from the game. Output is neutral while menus are open or the browser lacks focus. Release inputs, disconnect, hiding the page, and switching layouts clear toggles. Live toggle states are not stored in layout files.

Fullscreen closes menus before switching. When a browser refuses fullscreen, the controller remains usable within the page. Multiple fingers can independently operate different controls; a second finger on the same control is ignored until the first releases it.

## Configuration

Manual runs read the project `settings.json`. The service reads `%ProgramData%\TouchDeck\settings.json`; edit it as administrator and use **Restart TouchDeck Service.cmd** to apply changes.

| Setting | Default | Purpose |
| --- | --- | --- |
| `port` | `3210` | Listening port, 1024–65535 |
| `host` | `0.0.0.0` | IPv4/IPv6 bind address; all IPv4 interfaces by default |
| `pairingCode` | `""` | Empty generates a code each launch; otherwise 8–128 letters, digits, `_` or `-`. Setup persists a code. |
| `vjoyDevice` | `1` | Configured vJoy device ID, 1–16 |
| `vjoyDll` | `""` | Optional full path to the 64-bit vJoy DLL |
| `previewOnly` | `false` | Skip the native bridge for interface/network testing |
| `inputTimeoutMs` | `600` | Server neutralizes stale input after this interval, 400–5000 ms |
| `nativeWatchdogMs` | `750` | Native fallback timeout, 500–10000 ms; at least input timeout + 100 |
| `maxPendingReports` | `64` | Native report queue limit, 1–128 |

Unknown settings, invalid types, and unsafe timeout combinations reject startup. Check a settings file with:

```powershell
node config.mjs --check-config settings.json
```

For private local configuration, copy to the ignored `settings.local.json` and set `$env:TOUCHDECK_CONFIG='settings.local.json'`. Do not commit pairing codes. Environment overrides remain available: `PORT`, `PAIR_CODE`, `VJOY_DEVICE`, `VJOY_DLL`, and `PREVIEW_ONLY=1` (or `0`).

## Networking and latency

Use a trusted private LAN. HTTP and the pairing code do **not** provide encrypted transport. Do not expose the service through public port forwarding. Guest Wi-Fi/client isolation, VPN routes, or a public Windows network profile can block access.

Input sends immediately from pointer events in 56-byte binary packets. Drawing is scheduled independently at display refresh. WebSocket compression is disabled, TCP_NODELAY is enabled, and only changed values are written to vJoy. Pending analog updates merge to the newest state while button edges are preserved; queue congestion disconnects rather than accumulating stale input. Idle heartbeats run every 200 ms. Server and native watchdog checks add their polling interval to configured timeout thresholds.

For low latency, use wired Ethernet for the PC and a nearby uncongested Wi-Fi access point for the mobile device. After pairing, dropped connections retry automatically with a 0.5–10 second backoff. Explicit Disconnect/Stop retrying cancels retries. A rejected code or busy controller stops retries and asks for attention. Codes remain in memory only; refresh requires pairing again. Reconnection clears old input rather than replaying held controls. Use Change pairing code in Settings if you edit the server code. The displayed RTT measures browser/server round trip, **not** touch-to-game latency. Zero latency is not possible; Wi-Fi, browser scheduling, driver processing, and the game all contribute.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Phone cannot open the page | Same LAN, PC LAN address, correct port, private-network firewall, no guest isolation |
| Pairing fails | Current code, only one connected browser, matching server address |
| Connected · preview | vJoy enabled, correct device/DLL, all axes and buttons configured; restart the server |
| Game sees no controller | Test in `joy.cpl`; confirm DirectInput support and game bindings |
| Fullscreen does not activate | Browser/platform may restrict it; use the full-page controller instead |
| Layouts appear missing | Same browser and server address/port; check private mode and site-data clearing |
| New code is not visible | Rerun setup for installed-service copies, then refresh the browser |
| Setup fails or its window closes | Read the `SETUP FAILED` line and the printed log path; logs are in `%TEMP%\TouchDeck-setup-*.log`. Extract the full ZIP first. |
| Service fails to start | Validate settings and inspect `%ProgramData%\TouchDeck\logs` |
| Port already in use | Stop the other instance or change the port; setup never kills unrelated processes |
| Buttons appear held | Use Release inputs; check toggle settings; reconnect after interruption |

## Development and testing

No build step or .NET SDK is required. The bridge compiles its C# feeder using Windows PowerShell.

```powershell
npm ci --ignore-scripts
npm test
npm run check:windows
npm audit --omit=dev
powershell -NoProfile -ExecutionPolicy Bypass -File windows/Setup.ps1 -CheckOnly
```

Tests cover packet encoding/validation, exclusive pairing and reconnection, native queue behavior, multi-touch ownership, layout persistence, theme/grid settings, snapping, modal/toggle behavior, and fullscreen API fallback. Setup preflight tests verify successful checks and logged missing-file failures without installing anything. Windows checks parse scripts, validate the service XML and account, and compile the C# feeder without installing or calling a driver. GitHub Actions runs tests on Windows with Node 22 and 24.

See [TESTING.md](TESTING.md) for the release validation record and physical-device checklist. Automated tests and desktop browser checks do not replace real iPad/Android multi-touch or native driver/game tests. The setup/uninstall scripts have not been exercised against a disposable Windows installation.

| Path | Responsibility |
| --- | --- |
| `public/` | Browser UI, controls, layout storage, themes, wire format |
| `server.mjs` | HTTP/WebSocket server and native bridge routing |
| `config.mjs` | Settings loading and validation |
| `input-pump.mjs` | Bounded native report queue |
| `bridge.ps1` | Native vJoy feeder and watchdog |
| `windows/` | Setup, service management, and validation |
| `test/` | Automated regression tests |

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Please include reproduction steps, browser/OS versions, and whether `joy.cpl` responds; remove pairing codes and private network details from shared logs.

## License and acknowledgments

[MIT](LICENSE). Copyright (c) 2026 StaticExtasy.

TouchDeck uses [ws](https://github.com/websockets/ws), [vJoy](https://github.com/BrunnerInnovation/vJoy), [WinSW](https://github.com/winsw/winsw), and [Node.js](https://nodejs.org/). Their licenses remain separate; driver/runtime/service-wrapper binaries are downloaded during setup, not bundled in this repository.

If the control panel does not open, extract the full ZIP and run **TouchDeck Control Panel.cmd**. Approve its Windows administrator prompt. Startup failures now stay visible and include a log path in your temporary folder (`TouchDeck-panel-*.log`). The panel opens before checking service/network status.

Browser settings use a wider two-column layout on larger screens and stack on phones. Tap or click outside the settings panel to close it, or use the close button that stays visible while scrolling.
