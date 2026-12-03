# TouchDeck v1.1.2

- Close the command launcher and hide the PowerShell console once the control panel is visible. Startup errors still appear in a dialog and diagnostic log.
- Reuse the verified cached Node.js archive during install/update. The small official checksum file is still checked; a new Node 22 version or missing/corrupt archive triggers a download.
- Reuse the installed WinSW executable when its SHA-256 matches the required version, with a verified cached download as fallback.
- Verify replacement downloads before replacing cached files and clean up incomplete downloads on failure.
- Load Windows PowerShell's utility module explicitly for reliable checksum verification when launched from PowerShell 7.

Validation: Windows CI passes on Node.js 22 and 24, including the control panel display test, settings persistence, download cache reuse/repair, and server/browser tests. Administrative installation and physical game input are not covered by automated tests.

Extract the full ZIP and open TouchDeck Control Panel.cmd. Use Install / update service to update the installed copy and Start menu shortcut. Existing settings and vJoy are preserved.
