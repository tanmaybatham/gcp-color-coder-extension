# Changelog

All notable changes to this project are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.33.0] - 2026-12-14

### Added
- Store packaging. `npm run package` runs the tests, checks the build against store rules and writes reproducible `dist/gcp-color-coder-chrome-vX.Y.Z.zip` (Chrome Web Store and Edge) and `...-firefox-...zip` (Firefox Add-ons) plus `SHA256SUMS.txt`. The packages are about 76 KB and contain runtime files only.
- Git tags per version. `npm run bump -- minor "Added: ..." --tag` commits the release as "Release vX.Y.Z" and creates the annotated tag `vX.Y.Z` carrying that version's changelog; `npm run tag` tags an already-bumped version. Nothing is pushed automatically.
- `PRIVACY.md` (privacy policy) and `store/LISTING.md` and `store/PUBLISHING.md` with the listing text, permission justifications, asset checklist and the step-by-step for each store.

### Changed
- The `tabs` permission is replaced by the narrower `activeTab`, which removes the "read your browsing history" install warning. The popup and shortcuts work the same.

### Fixed
- The Settings page no longer loads fonts from Google Fonts, so opening it makes no network request. It uses Roboto or your system font.

## [1.32.0] - 2026-12-14

### Added
- New-project prompt. A couple of seconds after you open a project with no rule, a small card offers to add one on the spot, with a color suggested from the project name and the guard pre-ticked for production. Choose Add rule, Not now (this tab) or Never ask for this project.
- Settings can turn the prompt off and forget the projects you said "never" for.
- The prompt waits while an email-scoped account rule might still match, and stays away on paused tabs.

### Changed
- The popup quick-add and the on-page prompt share one suggestion routine.

## [1.31.0] - 2026-12-14

### Added
- Fallback color for unconfigured projects. Under "Unconfigured projects" in Settings, turn on a color, label and optional safety guard for any project that no rule matches, so an unknown project never looks like a safe one. Rules always take priority.

### Changed
- The popup says when it is showing the fallback color, and still offers to add a real rule.

## [1.30.1] - 2026-12-14

### Added
- If the picker cannot be found after the page has loaded, a one-line warning is written to the browser console (look for "GCP Color Coder").

### Fixed
- The "Project picker" extra highlight did nothing on the real console, because it only looked for a few guessed class names. It now also finds the picker by the project name or ID it displays in the header, and applies the highlight as inline styles that the page stylesheet cannot override.
- The full-header-bar coloring no longer repaints over the highlighted picker.

## [1.30.0] - 2026-12-14

### Added
- Firefox support. `npm run build:firefox` writes a Firefox-ready copy to `dist/firefox` (event-page background, add-on id, host permissions); the Chrome manifest is unchanged.
- README section on installing in Firefox, including the host-permission toggle Firefox requires.

### Changed
- Shadow roots are now read with `openOrClosedShadowRoot` (Firefox) and `chrome.dom.openOrClosedShadowRoot` (Chrome), which is more reliable than patching `attachShadow` from the content script.

## [1.29.0] - 2026-12-14

### Added
- Bulk import from `gcloud projects list`. Paste the table, JSON, YAML, CSV or a plain list of IDs; environments (production, staging, QA, development) are detected from the names and colored from your palette.
- Choose one rule per project (ID match) or one regex rule per environment; projects already covered by a rule are skipped; production rules can get the guard automatically.

### Changed
- Rules are now stored in several chunks when needed, so long rule lists no longer hit Chrome's 8 KB per-item sync limit. Short lists are stored exactly as before.

### Fixed
- Failing to save rules (for example when the sync quota is full) now shows an error instead of silently doing nothing.

## [1.28.0] - 2026-12-14

### Added
- Live preview on the settings page. A miniature console redraws as you edit a rule and shows the color target, animation and speed, page border, bottom bar, project picker highlight and guard.

### Changed
- The preview uses the same animation code as the content script, so what you see is what you get.

## [1.27.0] - 2026-12-14

### Added
- Dark theme for the settings page and the popup. Choose Match system, Light or Dark under Appearance.
- Color palettes under Appearance: Standard, Colorblind-safe (Okabe-Ito), Colorblind-safe (Tol bright) and High contrast. The palette drives the preset swatches, the popup quick-add and the bulk-import colors.

## [1.26.0] - 2026-12-14

### Added
- Quick-add from the popup. On a project with no rule, name it, pick a color, optionally turn on the guard, and click Add rule. The name, color and guard are suggested from the project ID (for example `-prod` suggests red with the guard on).
- "More options" opens the settings page with the rule pre-filled.

### Changed
- The popup now asks the page for the real project name and account, so name rules and account rules show correctly there too.

## [1.25.0] - 2026-12-14

### Added
- Keyboard shortcuts. `Alt+Shift+C` pauses or resumes the current tab, `Alt+Shift+S` opens settings. Rebind them at `chrome://extensions/shortcuts`; the popup shows the current key.
- `background.js` (service worker) handles the shortcuts and the paused badge.

### Changed
- Minimum Chrome version is now 121.

## [1.24.0] - 2026-12-14

### Added
- Pause and resume color coding (and the guard) for the current tab from the toolbar popup. The choice is remembered for that tab until it is closed, including across reloads.
- A small "II" badge on the toolbar icon and an on-page notice show when a tab is paused.

## [1.23.0] - 2026-12-14

### Added
- Safety guard. A rule can ask for confirmation before buttons such as Delete, Stop, Terminate, Disable, Reset or Restart ("Confirm" mode), or require you to type the project ID ("Type ID" mode).
- The guard only reacts to real clicks, not to clicks the console triggers by script, and is switched off while a tab is paused.
- The rule list and the popup show a guard badge.

## [1.22.0] - 2026-12-14

### Added
- Extra highlights, chosen per rule on top of the color target: a colored page border, a colored bar along the bottom edge, and a highlighted project picker.
- The rule list shows which extras a rule uses.

## [1.21.0] - 2026-12-14

### Added
- Per-account rules. A rule can be limited to one signed-in Google account by email (`me@corp.com`), domain (`@corp.com`) or `authuser` index (`0`, `1`, ...).
- The account is read from the `?authuser=` URL parameter and from the "Google Account" button label.
- The rule list and the popup show an account badge; export and import keep the account field.

## [1.20.0] - 2026-12-14

### Added
- Color coding now also works on Cloud Shell (`shell.cloud.google.com`, `ssh.cloud.google.com` for Cloud Shell Editor) and `console.developers.google.com`, not just `console.cloud.google.com`.

### Changed
- The toolbar popup recognizes these pages too.

## [1.19.0] - 2026-12-14

### Added
- `version.js` is now the single source of truth for the version. The settings page footer and the popup header read it from there.
- `scripts/bump-version.js` bumps `version.js`, `manifest.json` and `CHANGELOG.md` together, so they cannot drift apart (`npm run bump -- minor "Added: ..."`).
- Automated tests (`npm test`) for rule matching, storage, gcloud parsing, palettes, version consistency, and a content-script smoke test.

### Changed
- Matching, animation helpers, palettes and rule schema moved into `shared.js`, used by the content script, popup and settings page (one implementation instead of three).

### Fixed
- A regex rule no longer tests the literal text "null" when the page has no project ID or name.
- Rules that match on project name or account email now apply once that information appears on the page, and again after you switch project inside the console.

## [1.18.1]

First public release on GitHub. Earlier version history was not recorded.

### Features
- Color-code the Google Cloud Console by project using rules.
- Match projects by ID, display name, or regex. The first matching rule wins.
- Color targets: top stripe, header bar, left navigation, or all.
- Animations: wave, pulse, scan, neon, gradient and solid, with five speed levels and a global switch to disable them.
- Per-rule overrides for color target and animation.
- Settings page with an HSV color picker, RGB/hex inputs, 21 presets, and drag-to-reorder rules.
- Toolbar popup showing the status of the current project.
- Import and export of rules as JSON.
- Rules and settings sync through the Chrome profile.
