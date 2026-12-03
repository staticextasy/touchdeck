# TouchDeck v1.1.0

## Windows control panel

Open **TouchDeck Control Panel.cmd** for a PowerShell GUI with install/update, start, stop, restart, uninstall, manual startup, and an Open controller button. Service state, listening port, and network addresses refresh automatically.

Edit and save settings directly in the panel. Choose between the service settings in ProgramData and the manual settings in the extracted folder; the exact file path is visible. Validation and backups protect settings. Restart after saving to apply changes. The pairing code field can be shown or hidden.

## Browser improvements

- A top-bar Layouts button lists saved layouts with individual Delete buttons and confirmation.
- Save as with a matching name asks before overwriting it instead of creating another suffixed copy.
- Dropped connections retry automatically with bounded backoff and neutral inputs. Disconnect cancels retries. Rejected pairing codes prompt for a new code.
- Service setup installs the control panel shortcut and keeps the existing command launchers.

Download and extract **TouchDeck-v1.1.0.zip**. Open the control panel to update an existing service, then refresh the mobile browser. Service and manual settings are separate; editing the project settings does not change an installed service.

Automated tests cover GUI construction/settings persistence, layouts, retry scheduling, pairing rejection, protocol safety, and existing input behavior. Administrative installation/uninstallation and physical iPad/Android/vJoy/game operation still require verification on your hardware. See TESTING.md.
