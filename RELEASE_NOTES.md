# TouchDeck v1.1.1

- Fix control panel startup launching its elevated window hidden.
- Display the panel before querying Windows service and network status.
- Keep launcher failures visible, show a startup error dialog, and write diagnostics to the temporary folder as TouchDeck-panel-*.log.
- Extend the safe GUI smoke test to display and close the actual dialog without installing or changing services.

Validation: all 35 tests pass on the development machine; Windows script parsing, service XML validation, and native feeder compilation pass. Administrative installation actions were not exercised by the smoke test.

Extract the entire ZIP, then open TouchDeck Control Panel.cmd and approve the Windows administrator prompt. Use Install / update service to update the installed copy and Start menu shortcut.
