# Security Policy

## Supported versions

Only the latest release receives security fixes.

## Reporting a vulnerability

Please **do not** open a public issue for security problems.

Use GitHub's private reporting instead: go to the **Security** tab of this repository and click **Report a vulnerability**. Include:

- A description of the issue and its impact
- Steps to reproduce it
- The extension version and browser

You can expect an acknowledgement within a few days. Once the issue is confirmed, a fix will be released and you'll be credited in the changelog if you'd like.

## What this extension does with your data

- It runs only on `https://console.cloud.google.com/*`.
- It reads the project ID and project name from the page, and the active tab's URL in the popup, to match your rules.
- Your rules and settings are saved in `chrome.storage.sync`, which syncs through your own Chrome profile.
- It makes no network requests of its own, and it has no analytics, tracking or remote code.

## Permissions

- `storage`: save rules and settings
- `tabs`: let the popup read the active tab's URL
- Host access limited to `https://console.cloud.google.com/*`

Any change that adds permissions or network access will be called out clearly in the changelog and release notes.
