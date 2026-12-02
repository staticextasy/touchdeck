# TouchDeck v1.0.1

A customizable browser controller for Windows games, with independent multi-touch joysticks, buttons, sliders, saved layouts, themes, and adjustable snap-to-grid editing.

## Changes

- Renamed TouchFlight to TouchDeck; existing browser layouts migrate automatically.
- On/off buttons now remember a visual indicator only. Every tap sends a normal press/release, even when switching the indicator off. They no longer hold a game input while lit.
- Setup now retains its administrator window, logs failures to a timestamped file in Windows TEMP, and repeats failure details in the original launcher.
- Added a non-installing setup preflight check and logged-failure tests.
- Fixed custom grid spacing persistence and Windows line-ending failures in the test suite.
- Added documentation, MIT license, and Windows CI on Node 22 and 24.

## Install

Download TouchDeck-v1.0.1.zip and extract the entire archive. Run Setup TouchDeck.cmd for the Windows service, or install Node.js 22+ and use Start TouchDeck.cmd for manual operation. Setup downloads its dependencies; this is not an offline installer.

Existing TouchFlight service users: follow the README migration steps before installing TouchDeck. Existing vJoy and other preinstalled software are preserved by service uninstall.

If setup fails, read the SETUP FAILED line and the displayed log path. Share that line when reporting the issue; redact pairing codes from full logs. These diagnostics do not establish the cause of the earlier installation failure.

## Validation and limitations

27 automated tests pass locally; Windows script parsing, service XML validation, and native C# compilation pass. This release workflow publishes only after the Windows Node 22/24 checks pass. See TESTING.md for the device checklist. Real iPad/Android fullscreen, physical vJoy/game output, and administrative install/uninstall are not claimed as fully tested.
