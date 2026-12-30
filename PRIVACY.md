# Privacy Policy — Captured Pieces for Lichess

**Effective date:** 29 December 2026

Captured Pieces for Lichess (“the extension”) is an unofficial, open-source browser extension that adds a captured-pieces display to lichess.org. This policy explains what the extension does with information.

## Summary

**The extension does not collect, transmit, sell, or share personal data. It has no analytics, no advertising, no tracking, no cookies of its own, and makes no requests to third-party servers.**

## What the extension accesses

- **Page content on lichess.org:** On pages under `https://lichess.org/*`, the extension reads the local board DOM, move list, piece-set CSS variables, board orientation and player-name links so it can display captured pieces and the optional player-Elo suffix. When **Elo mode** is set to anything other than **None**, it requests the signed-in user's public Lichess profile/rating data from same-origin `lichess.org` API endpoints. This processing happens in your browser; the data is not sent anywhere else.
- **Extension settings:** Your display preferences (for example compact/full mode, newest-capture side, outline highlighting and layout choices) are stored using the browser's extension storage API (`chrome.storage.sync`). If you are signed in to your browser's sync service, the browser vendor may sync these settings between your own devices according to your browser settings; the developer of this extension does not receive or have access to them. If sync storage is unavailable, settings may be kept in local storage.
- **No private account information:** The extension does not read your Lichess email, password, messages, or private account details; when the optional Elo feature is enabled, it only uses the public username shown in the top bar to read that user's public ratings from lichess.org.

## What the extension does not do

- No network requests to the developer or to third parties.
- No analytics, telemetry, crash reporting, or usage statistics.
- No advertising or affiliate tracking.
- No selling, renting, or sharing of data.
- No remote code execution. All code and assets are contained in the extension package.
- No collection of health, financial, authentication, personal communications, location, web history, or personally identifiable information.

## Permissions

- **`storage`**: Stores your display preferences in browser extension storage so they persist and can sync between your own browser tabs/devices.
- **Content script access to `https://lichess.org/*`**: Required to add the captured-pieces display to Lichess pages. It runs only on lichess.org and only performs local DOM processing.

The extension does not request `host_permissions`, tabs, history, cookies, clipboard, downloads, or any other browser permission.

## Third-party services and links

The extension contains no third-party SDKs or analytics. Lichess itself is operated independently; your use of lichess.org is governed by Lichess's own terms and privacy policy. The extension is not affiliated with or endorsed by Lichess.

## Children's privacy

The extension does not collect personal data from anyone, including children.

## Changes to this policy

If a future version changes data practices (for example, adds a feature that requires network access or new permissions), this policy and the store privacy disclosures will be updated before that version is released.

## Contact

For privacy questions or bug reports, please open an issue on the project's public GitHub repository: <https://github.com/Makeshift-Monkey/Captured-Pieces-for-Lichess/issues> (or use the support contact listed on the Microsoft Edge Add-ons / Chrome Web Store listing).
