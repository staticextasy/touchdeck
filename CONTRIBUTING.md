# Contributing

Open an issue describing the problem and steps to reproduce it. Include the Windows version, browser/device version, whether preview or vJoy is in use, and whether the input appears in joy.cpl. Never post pairing codes or private configuration files.

For a change, fork the repository and create a focused branch. Install with npm ci --ignore-scripts, run npm test and npm run check:windows, and describe what changed and how you checked it in the pull request. Include screenshots for interface changes and test on both narrow and wide viewports. Add regression tests for input, storage, or networking fixes.

Keep pointer-to-network delivery immediate; avoid animation-frame or polling delays in the input path. Preserve independent pointer ownership, bounded queues, and disconnect neutralization. Existing saved layouts should remain readable. Driver installation tests must use a disposable Windows machine or VM, not an unsuspecting user's setup.

Contributions are submitted under the repository's MIT license. Third-party components retain their own licenses.
