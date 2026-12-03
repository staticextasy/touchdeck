# Validation record

Validated on 2026-12-02 before the initial TouchDeck publication.

## Completed

- Clean dependency installation: npm ci --ignore-scripts.
- Automated suite: 28 tests passed on Node.js 22.21.1 / Windows.
- Dependency audit: zero known runtime vulnerabilities reported by npm audit --omit=dev at validation time.
- Windows setup, service manager, and native bridge PowerShell parsing passed.
- Service XML checks passed: service identity, LocalService account, quoted paths, automatic start, and download archive selection.
- Embedded native C# feeder compiled successfully without calling vJoy.
- Browser app syntax check passed.
- Browser preview pairing succeeded and received RTT acknowledgments; disconnect worked.
- Browser-tested preset selection, named Save as, selected-layout persistence across reloads, Daylight/Midnight theme persistence, toggle preservation across Settings, control addition, and custom 2.5% grid persistence.
- Phone viewport 390 × 844: editor switched below controls, no horizontal page overflow.
- Tablet viewport 1024 × 768: controls remained within the surface, no horizontal page overflow.
- Browser error log was empty at the end of checks.
- Fullscreen request closed modal settings and left controls usable. The embedded test browser did not enter native fullscreen; this verifies fallback behavior only.

Browser testing discovered and fixed a custom grid size reverting before save. A regression test now covers immediate persistence while typing. Rename migration from the old TouchFlight browser storage key is covered by a regression test.

## Not claimed as tested

- Real iPad/Android multi-touch or native fullscreen.
- Physical vJoy output in joy.cpl, game bindings, and end-to-end latency.
- Administrative setup, service restart, driver installation, reboot recovery, and uninstallation on a disposable Windows installation.
- Actual Wi-Fi congestion, sleep/resume, or device battery-saving behavior.

## Hardware release checklist

1. On a disposable x64 Windows installation, run Setup TouchDeck.cmd and verify each downloaded component, service startup, private LAN firewall rule, and pairing code.
2. Repeat with a pre-existing vJoy installation and device. Confirm that the old device and other installed software are unchanged.
3. Verify all eight axes and all 128 buttons using joy.cpl or a suitable DirectInput tester.
4. On both iPad and Android, move two joysticks while pressing a third control; releasing one must not disturb the others.
5. Rotate the device, enter/exit fullscreen, open/close Settings, and lose focus during a held input. Verify centered axes, released contacts, and documented toggle behavior.
6. Import/export layouts, create and switch presets, edit controls, save copies, reload, and confirm browser persistence.
7. Verify snapping and resizing at each surface boundary with 1%, 2.5%, 5%, and 25% grids.
8. Change service port and bind address; restart and verify access and the updated firewall rule.
9. Disconnect Wi-Fi, close the tab, stop the server, and interrupt the native feeder. Verify neutralization and reconnect behavior.
10. Uninstall the service. Confirm the service and its firewall rule are removed, while vJoy, existing software, retained files, and browser layouts remain intact.

Do not describe software-only checks as proof of native device or game compatibility. Record hardware/browser versions and observed results when completing this checklist.

## v1.0.1 checks

Visual on/off buttons now send momentary input on every tap. Regression tests cover press/release while toggling both on and off, cancellation, and menu suspension. Setup preflight success and missing-file failure both produced readable logs without installing software. The CI line-ending issue was reproduced and fixed by making handler extraction tolerate CRLF. Read-only checks found a stopped legacy TouchFlight service still registered on the target PC, which the original rename guard rejected. Setup now migrates recognized legacy installations. An isolated migration test verifies reuse of the old port, device, and pairing code without calling a driver; full administrative migration still needs a real installation check.

## v1.1.0 checks

Added tests for confirmed layout overwrite/deletion, bounded retry scheduling, explicit pairing-code rejection, PowerShell GUI construction without system changes, and settings validation/save/backup. Rendered the control-panel form to an image to inspect field and action layout. Full GUI-driven administrative actions remain untested against a disposable installation.

The v1.1.0 suite now contains 35 passing local tests, including the browser socket lifecycle (drop, reconnect, manual stop, rejected code) and GUI construction/settings tests.

## Settings and hidden actions update

38 automated tests pass, including outside-tap dismissal and hidden PowerShell success/failure output capture. Script validation includes the new manual runner. Browser checks at desktop and 390px phone width confirmed two/single-column settings, no phone horizontal overflow, and outside-click dismissal. Screenshot capture was unavailable during this check. Administrative install/service actions, the manual server stop path, and physical iPad/Android touch behavior still require target-device verification.
