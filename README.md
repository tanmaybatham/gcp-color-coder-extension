# GCP Project Color Coder

Ever run a command in prod because the console looked exactly like dev? This Chrome extension fixes that. It colors the Google Cloud Console by project, so you can tell where you are before you click something you'll regret.

You set up a few rules ("anything with `prod` in the name is red"), and from then on the console shows the right color whenever you open a matching project.

## How it works

When you open a page on `console.cloud.google.com`, the extension looks at which project you're in. It gets that from the `?project=` part of the URL, or from the project name in the header. It then compares it to your rules, and if one matches, it paints the console in that rule's color.

A few things you can do with it:

- **Match projects three ways.** By project ID, by display name, or with a regex. Regex rules are handy for catching a whole family of projects at once, like `.*-prod.*`.
- **Choose what gets colored.** Just a thin stripe along the top, the whole header bar, the left nav, or all of it.
- **Add some motion, or don't.** There are five animations (wave, pulse, scan, neon, gradient) plus a plain solid color. If animation isn't your thing, there's a switch to turn it all off.
- **Override per rule.** Want prod to pulse across the full header while everything else stays a quiet stripe? Each rule can have its own target and animation.
- **Pick colors easily.** Use a preset, drag around the color picker, or paste in a hex code.
- **Keep your rules anywhere.** They sync with your Chrome profile, and you can export and import them as JSON to share with teammates.
- **Guard dangerous clicks.** Turn on the safety guard for a rule and Delete, Stop, Terminate and similar buttons ask first (or make you type the project ID).
- **Go beyond the header.** Add a page border, a bottom bar or a highlighted project picker, per rule.
- **One rule per account.** Limit a rule to a Google account (email, domain or `authuser` index).
- **Set up in seconds.** Add a rule from the toolbar popup, or paste `gcloud projects list` output to create rules for every project at once.
- **Nothing slips through.** Projects with no rule can get a fallback color, and a small card offers to add a rule the first time you open one.
- **Works on Cloud Shell, too,** and in Firefox as well as Chrome. There is a dark theme and colorblind-safe palettes.

## Installation

The extension isn't on the Chrome Web Store, so you'll load it yourself:

1. Download or clone this repository:
   ```
   git clone https://github.com/tanmaybatham/gcp-color-coder-extension.git
   ```
2. Go to `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose this folder.
4. Pin the extension to your toolbar so it's easy to reach.

This also works in Edge, Brave and other Chromium-based browsers (Chrome 121 or newer).

### Firefox

Firefox needs a slightly different manifest, so build a Firefox copy first (Node.js 18+ required):

```
npm run build:firefox
```

Then open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and pick `dist/firefox/manifest.json`. For something you can install permanently, package it with `npx web-ext build -s dist/firefox` and sign it with Mozilla.

Firefox does not grant site access automatically. Open `about:addons`, choose the extension, then **Permissions**, and switch on access to the Google Cloud sites. Without this, nothing gets colored.

## Getting started

Click the extension icon while you're on the Cloud Console and the popup tells you where things stand:

- **Active project:** a rule matched, and you'll see its color.
- **Not configured:** this project has no rule yet. Name it, pick a color, optionally turn on the guard, and click **Add rule**. The color and guard are suggested from the project name (a `-prod` project gets red with the guard on). **More options** opens the Settings page with the rule pre-filled.
- **No project selected:** the URL doesn't include a project. Open any resource inside a project and try again.
- **Not on GCP Console:** you're on a different site.

The **Settings** button opens the full configuration page. You can also reach it from *Details → Extension options* on `chrome://extensions`.

### Pausing and shortcuts

Need the plain console for a minute (a screenshot, a screen share)? Click **Pause on this tab** in the popup. Color coding and the guard switch off for that tab only, a small **II** badge appears on the toolbar icon, and the tab stays paused across reloads until you resume it or close it.

| Shortcut | What it does |
|---|---|
| `Alt+Shift+C` | Pause or resume the current tab |
| `Alt+Shift+S` | Open Settings |

Change them at `chrome://extensions/shortcuts` (in Firefox: the gear icon on `about:addons`, then *Manage Extension Shortcuts*).

## Setting up your rules

Everything lives on the Settings page. Changes save automatically to your Chrome profile and show up in open console tabs right away, so there's no need to reload.

### Adding a rule

1. Choose how to match the project:

   | Match type | What it checks | Example |
   |---|---|---|
   | **Project ID** | An exact match on the ID in the URL | `my-app-prod-123` |
   | **Project Name** | The display name in the header (not case-sensitive) | `My Production Project` |
   | **Regex** | A pattern tested against both ID and name (not case-sensitive) | `.*-prod.*` |

2. Type the ID, name or pattern. If your regex is invalid, you'll get an error instead of a broken rule.
3. Give the rule a name. It appears in your rule list and in the popup.
4. Pick a color. Click a preset (hover over it to see the closest CSS color name), drag in the picker, or enter RGB values or a hex code like `#b71c1c`.
5. Optionally limit the rule to one Google account, and choose a safety guard (see below).
6. If you like, pick the rule's own target, animation and extra highlights. The **Live preview** under the form shows the result as you go.
7. Click **Add Rule**.

A good first rule: a red regex rule for `.*-prod.*`. One rule, and every production project is flagged.

### Editing, deleting and reordering

- **Edit:** click the pencil, make your changes, and click **Update Rule**. **Cancel** drops them.
- **Delete:** click the trash icon, then the check mark to confirm. Clicking the X backs out.
- **Reorder:** drag a rule by its handle. Rules are checked from top to bottom and the first match wins, so put your specific rules above the broad ones.

### Choosing what gets colored

| Target | What you get |
|---|---|
| `stripe` (the default) | A thin accent stripe across the top of the page |
| `bar` | The stripe, plus a tint over the whole header bar |
| `nav` | The left navigation menu |
| `all` | The header bar, the stripe and the left nav |

### Extra highlights

On top of the target above, each rule can add any of these:

- **Page border:** a frame around the whole window.
- **Bottom bar:** a colored strip along the bottom edge.
- **Project picker:** a solid, outlined highlight on the project selector in the header. (This one relies on Google's markup, like the header and nav targets.)

### Google account

The optional **Google account** field limits a rule to one signed-in account, which is handy when the same project looks different to your work and personal logins. Enter an email (`me@corp.com`), a whole domain (`@corp.com`), or the number from the `authuser` part of the URL (`0` is your first account, `1` the second, and so on). Leave it empty to match any account. The email is read from the account button in the console header; until it appears, email and domain rules wait and apply as soon as it does.

### Safety guard

Set **Safety guard** on a rule and clicking a button that starts with *Delete, Remove, Stop, Terminate, Shut down, Disable, Reset, Restart, Detach, Revoke, Suspend, Purge* and similar words opens a confirmation first:

- **Confirm destructive actions:** a dialog in the rule's color with Cancel and Proceed.
- **Type the project ID to confirm:** Proceed stays disabled until you type the project ID exactly.

It only reacts to real clicks, and it works from the button's label, so it is a seatbelt, not a security boundary: an action it doesn't recognize goes straight through, and the console's own "Are you sure?" dialogs still appear after you proceed.

### Animation

Pick from `wave` (the default), `pulse`, `scan`, `neon`, `gradient`, or `solid` for no movement. Speed runs from 1 (very slow) to 5 (very fast), with 3 as normal. To switch off every animation at once, turn on **Disable animations** in Settings. Individual rules can also opt out.

### Per-rule overrides

Anything you set on a rule replaces the global setting for that rule only. Anything you leave alone falls back to the global defaults.

### Backing up and sharing

**Export** saves all your rules to `gcp-color-rules.json`. **Import** reads that file back in, or a plain array of rules. Rules that are already in your list (matched by their `uid`) are skipped, so an import never overwrites what you have.

### Unconfigured projects

Two settings under **Unconfigured projects** make sure a project you haven't set up never looks like a safe one:

- **Fallback color.** Tick *Color projects that have no rule* and pick a color, a label and (optionally) a safety guard. Any project that no rule matches gets it. Rules always win over the fallback, and the popup still offers to add a real rule.
- **New-project prompt.** A couple of seconds after you open a project with no rule, a small card appears in the bottom-right corner with a color suggested from the project name and the guard pre-ticked for production. **Add rule** saves it on the spot, **Not now** hides it for that tab, and **Never ask for this project** silences it for good (undo that in Settings). Turn the whole thing off by unticking *Offer to add a rule*.

### Bulk import from gcloud

Run `gcloud projects list` (or add `--format=json`, `yaml` or `csv`; one ID per line works too), click **Bulk import** and paste the result. The extension spots the environment from names like `prod`, `stg`, `qa`, `dev`, `sandbox`, and shows you a table to adjust. Then choose:

- **One rule per project** (ID match), or
- **One regex rule per environment**, for a handful of tidy rules that also cover projects you create later.

Projects that an existing rule already covers are unticked. Production rules can get the safety guard automatically. Colors come from your chosen palette.

### Appearance

Under **Appearance** on the Settings page pick a light, dark or system theme (the popup follows it), and a color palette for the presets: Standard, two colorblind-safe palettes (Okabe-Ito and Tol bright) or High contrast.

### An example setup

| Name | Match type | Pattern | Color |
|---|---|---|---|
| Production | Regex | `.*-prod.*` | Red |
| Staging | Regex | `.*-(stg\|staging).*` | Orange |
| Development | Regex | `.*-dev.*` | Green |
| Sandbox | Project ID | `my-sandbox-42` | Blue |

## When something's off

- **Nothing is colored.** Check that the URL has `?project=...` and that one of your rules matches it. The popup will tell you whether the project is configured.
- **A name rule isn't matching.** The name has to match what's shown in the console header, ignoring case. If it still won't match, switch to a Project ID or regex rule.
- **The wrong color shows up.** The first matching rule wins. Drag the more specific rule higher up.
- **It stopped working after a Google update.** Google can change the console's markup at any time, and the extension depends on it. The `stripe` target is the most reliable, since it's an overlay and doesn't rely on Google's page structure.
- **Changes aren't showing.** Reload the extension on `chrome://extensions`, then refresh the console tab.
- **The popup says "Reload this tab".** The tab was open before the extension was installed or updated. Refresh it once.
- **The tab went plain.** It may be paused (look for the **II** badge). Click **Resume** in the popup or press `Alt+Shift+C`.
- **An account rule isn't matching.** Check the account in the popup. If you use an email, make sure it is spelled as the console shows it, or use the `authuser` number instead.

## What's in the box

```
manifest.json   Extension manifest (Manifest V3)
version.js      The version number: single source of truth, also renders it in the UI
shared.js       Matching, palettes, animation helpers, gcloud parsing (used everywhere)
content.js      Detects the project, matches rules and styles the console
background.js   Keyboard shortcuts and the paused badge
popup/          The toolbar popup
options/        The Settings page: rules, color picker, live preview, import/export
scripts/        bump-version.js, tag-version.js, build-firefox.js, package.js (store zips)
store/          Store listing text and the publishing guide
tests/          Unit tests and a content-script smoke test (npm test)
icons/          Extension icons
```

The version lives in `version.js`. Don't edit it by hand: `npm run bump -- minor "Added: ..."` updates `version.js`, `manifest.json` and `CHANGELOG.md` together. Add `--tag` to also commit the release and create the git tag `vX.Y.Z`.

## Sharing it

- **A teammate, today:** `npm run package`, then send them `dist/gcp-color-coder-chrome-v*.zip`. They unzip it and **Load unpacked** (steps above). Or export your rules and send the JSON.
- **Your team or the world:** publish to the Chrome Web Store (Unlisted or Private is a good start), Edge Add-ons and Firefox Add-ons. Listing text, permission justifications and the step-by-step are in [store/](store/PUBLISHING.md).


## Permissions

The extension asks for as little as it needs:

- `storage` to save your rules and settings
- `activeTab` so the popup can read the URL of the tab you opened it on (this avoids the broader "read your browsing history" permission)
- access only to the Google Cloud pages it colors: `console.cloud.google.com`, `console.developers.google.com`, `shell.cloud.google.com` and `ssh.cloud.google.com` (Cloud Shell)

Nothing leaves your browser. There are no network requests, analytics, web fonts or remote code. See the [privacy policy](PRIVACY.md).

## Good to know

- The popup asks the open console tab for the project name and account, so **Project Name** and account rules show up correctly there. If the tab was opened before the extension loaded, the popup falls back to the URL alone and can't check name rules until you refresh the tab.
- Rules are stored in your browser's sync storage in chunks, so a long list (hundreds of rules) fits, up to the browser's overall sync quota.
- The Cloud Console's markup isn't a public API, so the selectors may need updating now and then.
