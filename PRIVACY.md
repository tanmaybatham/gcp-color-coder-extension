# Privacy Policy

**GCP Project Color Coder** does not collect, transmit or sell any data. Everything it does happens inside your browser.

_Last updated: 2026-12-14 (version 1.33.0)_

## What the extension reads

On the Google Cloud pages it colors (`console.cloud.google.com`, `console.developers.google.com`, `shell.cloud.google.com`, `ssh.cloud.google.com`) it reads, only in memory and only to decide which rule applies:

- the page URL (the `project` and `authuser` parts),
- the project name shown in the console header, and
- the label of the "Google Account" button, to learn which account is signed in.

None of this is stored or sent anywhere. When you click the toolbar icon, it also reads the URL of the tab you opened the popup on.

## What the extension stores

| What | Where | Why |
|---|---|---|
| Your rules (names, patterns, colors, options) and settings (theme, palette, fallback color) | Your browser's extension storage (`storage.sync`) | So the extension works. Your browser may sync this between your own devices through your browser account (for example Chrome Sync or Firefox Sync). That sync is done by the browser, not by this extension. |
| Projects you chose "Never ask for this project" for, and a rule you are pre-filling | `storage.local` | To remember your choice and to hand a pre-filled rule from the popup to the Settings page. |
| Whether a tab is paused, and projects dismissed with "Not now" | `sessionStorage` of that tab | Cleared when you close the tab. |

You can delete all of it by removing the extension, or rule by rule in Settings.

## What the extension does not do

- It makes **no network requests**. There are no analytics, telemetry, crash reports, ads, fonts, or remote code.
- It does not have a server, an account system or any developer-side storage.
- It does not read or change anything on pages other than the Google Cloud pages listed above.
- It does not read the contents of your cloud resources. It only looks at the page header and, for the optional safety guard, the text of the buttons you click.

## Permissions

- `storage`: save your rules and settings.
- `activeTab`: let the popup read the URL of the tab you opened it on.
- Access to the four Google Cloud sites above: color the page and run the safety guard there.

## Sharing rules

Exporting rules creates a JSON file on your computer. It may contain project IDs, so share it only with people who should see them.

## Changes and contact

If this policy changes, the date and version above change with it and the change is listed in the [changelog](CHANGELOG.md). Questions: open an issue at https://github.com/tanmaybatham/gcp-color-coder-extension/issues. For security problems, see [SECURITY.md](SECURITY.md).
