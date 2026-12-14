# Store listing text

Copy-paste material for the Chrome Web Store, Edge Add-ons and Firefox Add-ons (AMO). Keep it in step with the README when features change.

## Basics

| Field | Value |
|---|---|
| Name | GCP Project Color Coder |
| Category | Developer Tools |
| Language | English |
| Support URL | https://github.com/tanmaybatham/gcp-color-coder-extension/issues |
| Homepage URL | https://github.com/tanmaybatham/gcp-color-coder-extension |
| Privacy policy URL | https://github.com/tanmaybatham/gcp-color-coder-extension/blob/main/PRIVACY.md |
| Summary (limit 132 chars) | Color-code the Google Cloud Console by project, so you never run a command in prod thinking it's dev. |

The summary above is 101 characters. The manifest `description` is a separate string (also under 132) and is checked by `npm run package`.

## Detailed description

> Ever run a command in prod because the console looked exactly like dev? This extension fixes that.
>
> Set up a few rules ("anything with `prod` in the name is red") and the Google Cloud Console is colored by project the moment you open it, so you know where you are before you click.
>
> **What you get**
> - Match projects by ID, display name or regex. First match wins; drag to reorder.
> - Color a thin stripe, the whole header, the left navigation, or all of them. Add a page border, a bottom bar or a highlighted project picker.
> - Safety guard: Delete, Stop, Terminate and similar buttons ask first, or make you type the project ID.
> - Rules per Google account, so work and personal logins can look different.
> - Quick-add from the toolbar popup, and a gentle prompt when you open a project that has no color yet.
> - Fallback color for any project without a rule, so unknown never looks safe.
> - Bulk import: paste `gcloud projects list` and get rules for every project in seconds.
> - Pause any tab from the popup or with Alt+Shift+C.
> - Live preview, dark theme, colorblind-safe palettes, five optional animations.
> - Works on Cloud Shell too. Import and export rules as JSON to share with your team.
>
> **Private by design.** No analytics, no network requests, no remote code, no account. Your rules stay in your browser. Open source (MIT).
>
> Not affiliated with or endorsed by Google. Google Cloud is a trademark of Google LLC.

## Single purpose (Chrome Web Store)

> Visually distinguish Google Cloud Console projects by color so users can tell environments apart.

## Permission justifications

| Permission | Justification to paste |
|---|---|
| `storage` | Saves the user's color rules and settings in the browser's extension storage. |
| `activeTab` | Lets the toolbar popup read the URL of the tab the user opened it on, to show which rule applies to the current project. |
| Host access: `console.cloud.google.com`, `console.developers.google.com`, `shell.cloud.google.com`, `ssh.cloud.google.com` | The content script runs on these Google Cloud pages to read the project from the URL and header, apply the matching color, and run the optional safety guard. It runs on no other sites. |
| Remote code | **No.** All code ships inside the package. |

## Data usage disclosure (Chrome Web Store "Privacy practices")

- Collects: **none** of the listed data types. Tick nothing, then certify:
  - I do not sell or transfer user data to third parties.
  - I do not use or transfer user data for purposes unrelated to the item's single purpose.
  - I do not use or transfer user data to determine creditworthiness or for lending purposes.
- Firefox: the manifest already declares `data_collection_permissions: { required: ["none"] }`.

## Assets checklist

| Asset | Size | Notes |
|---|---|---|
| Store icon | 128 x 128 PNG | Included in the package (`icons/icon-128.png`). |
| Screenshots (1 to 5) | 1280 x 800 (or 640 x 400) | Suggested set: (1) a prod project with a red header, (2) the Settings page with live preview, (3) the safety guard dialog, (4) bulk import, (5) the popup quick-add. Blur real project names. |
| Small promo tile | 440 x 280 | Optional but improves placement. |
| Marquee promo tile | 1400 x 560 | Optional. |

Use made-up project IDs in every screenshot.

## Firefox (AMO) extras

- Summary: reuse the one above.
- Categories: Developer Tools (and optionally Web Development).
- Tell reviewers: "No build step. The uploaded zip is the source. `npm run package` only copies files and rewrites the manifest for Firefox."
- Users must allow site access in `about:addons` after installing (Firefox does not grant it automatically). Say so in the description or notes.
