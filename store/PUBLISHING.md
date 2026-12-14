# Publishing a release

For maintainers. Everything is a command you run; nothing is pushed or uploaded automatically.

## 1. Cut the release

```
npm test                                   # all green first
git commit -am "Describe the change"       # the working tree must be clean for the next step
npm run bump -- minor "Added: what users get" "Fixed: what was broken" --tag
```

`--tag` bumps `version.js`, `manifest.json` and `CHANGELOG.md`, commits them as `Release vX.Y.Z`, and creates the annotated tag `vX.Y.Z` (its message is that version's changelog section). Use `minor` for a feature, `patch` for a fix, `major` for a breaking change. Already bumped without `--tag`? Commit, then `npm run tag`.

Publish the code and the tag:

```
git push origin main vX.Y.Z
```

## 2. Build the store uploads

```
npm run package
```

This runs the tests, checks the package against store rules (version match, 132-character description limit, icons, every referenced file present, no external resources, no network calls) and writes to `dist/`:

- `gcp-color-coder-chrome-vX.Y.Z.zip` for Chrome Web Store and Edge Add-ons
- `gcp-color-coder-firefox-vX.Y.Z.zip` for Firefox Add-ons
- `SHA256SUMS.txt`

The build is reproducible: the same source gives byte-identical zips.

## 3. Upload

Listing text, permission justifications and screenshot sizes are in [LISTING.md](LISTING.md).

**Chrome Web Store** (one-time $5 developer registration)
1. https://chrome.google.com/webstore/devconsole, **New item**, upload the Chrome zip.
2. Fill in the listing from LISTING.md, add screenshots, set the privacy policy URL to `PRIVACY.md`.
3. Visibility: *Public*, *Unlisted* (anyone with the link) or *Private* (your Google Workspace domain or named testers). *Unlisted* or *Private* is a good first step for a team.
4. Submit for review. Later releases: open the item, **Package**, **Upload new package**. Each upload needs a higher version than the last, which `bump` guarantees.

**Microsoft Edge Add-ons** (free)
1. https://partner.microsoft.com/dashboard/microsoftedge, **Create new extension**, upload the same Chrome zip.

**Firefox Add-ons (AMO)** (free)
1. https://addons.mozilla.org/developers/, **Submit a new add-on**.
2. *On this site* lists it publicly; *On your own* gives you a signed file to hand out yourself.
3. Upload the Firefox zip. Mention the notes in LISTING.md for reviewers. The add-on id is set in `scripts/build-firefox.js` (`GECKO_ID`); keep it the same for every release, and change it once to an address you control before the first upload.

## 4. GitHub release (optional but handy)

With the GitHub CLI:

```
gh release create vX.Y.Z dist/*.zip dist/SHA256SUMS.txt --title "vX.Y.Z" --notes-from-tag
```

Or draft it in the GitHub UI from the tag and attach the zips. Teammates who don't want a store can download the Chrome zip, unzip it, and **Load unpacked**.

## Review tips

- Reviews of an extension that runs on specific sites usually take from a few hours to a few days. The narrow host list and the absence of remote code help.
- If a review asks why `activeTab` is needed, paste the justification from LISTING.md.
- Never add a `key` to the manifest for the stores; the packaging check rejects it.
