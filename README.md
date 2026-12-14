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

## Installation

The extension isn't on the Chrome Web Store, so you'll load it yourself:

1. Download or clone this repository:
   ```
   git clone https://github.com/tanmaybatham/gcp-color-coder-extension.git
   ```
2. Go to `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose this folder.
4. Pin the extension to your toolbar so it's easy to reach.

This also works in Edge, Brave and other Chromium-based browsers.

## Getting started

Click the extension icon while you're on the Cloud Console and the popup tells you where things stand:

- **Active project:** a rule matched, and you'll see its color.
- **Not configured:** this project has no rule yet. Hit **Configure →** to add one.
- **No project selected:** the URL doesn't include a project. Open any resource inside a project and try again.
- **Not on GCP Console:** you're on a different site.

The **Settings** button opens the full configuration page. You can also reach it from *Details → Extension options* on `chrome://extensions`.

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
5. If you like, open the override section to give this rule its own target and animation.
6. Click **Add Rule**.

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

### Animation

Pick from `wave` (the default), `pulse`, `scan`, `neon`, `gradient`, or `solid` for no movement. Speed runs from 1 (very slow) to 5 (very fast), with 3 as normal. To switch off every animation at once, turn on **Disable animations** in Settings. Individual rules can also opt out.

### Per-rule overrides

Anything you set on a rule replaces the global setting for that rule only. Anything you leave alone falls back to the global defaults.

### Backing up and sharing

**Export** saves all your rules to `gcp-color-rules.json`. **Import** reads that file back in, or a plain array of rules. Rules that are already in your list (matched by their `uid`) are skipped, so an import never overwrites what you have.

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

## What's in the box

```
manifest.json   Extension manifest (Manifest V3)
content.js      Detects the project, matches rules and styles the console
popup/          The toolbar popup
options/        The Settings page: rules, color picker, import/export
icons/          Extension icons
```

## Permissions

The extension asks for as little as it needs:

- `storage` to save your rules and settings
- `tabs` so the popup can read the current tab's URL
- access only to `https://console.cloud.google.com/*`

## Good to know

- The popup can't check **Project Name** rules, because the name is only visible on the live page. Those rules work fine on the console itself.
- The Cloud Console's markup isn't a public API, so the selectors may need updating now and then.
