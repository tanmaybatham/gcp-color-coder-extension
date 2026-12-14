# Contributing

Thanks for your interest in improving GCP Project Color Coder! Bug reports, ideas and pull requests are all welcome.

## Reporting bugs

Please open an issue and include:

- Your browser and version (for example, Chrome 130)
- The extension version (shown in the Settings page footer and the popup header)
- The rule you set up (match type, pattern and color target). Please replace real project IDs with made-up ones.
- What you expected and what happened instead
- A screenshot if the problem is visual

Because the extension depends on the Cloud Console's page structure, a bug is often "Google changed the markup". Mentioning which console page you were on helps a lot.

## Suggesting features

Open an issue describing the problem you're trying to solve before writing code. That way we can agree on the approach first.

## Running the extension locally

There is no build step. The extension is plain JavaScript, HTML and CSS.

1. Fork [tanmaybatham/gcp-color-coder-extension](https://github.com/tanmaybatham/gcp-color-coder-extension) and clone your fork.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the repository folder.
4. After changing code, click the reload icon on the extension's card, then refresh the console tab.

Debugging tips:

- **Content script (`content.js`):** open DevTools on a Cloud Console tab.
- **Background (`background.js`):** click *service worker* on the extension's card in `chrome://extensions`.
- **Popup:** right-click the popup and choose **Inspect**.
- **Settings page:** open it in a tab and use DevTools as usual.

## Pull requests

1. Create a branch from `main` for your change.
2. Keep the change focused. One fix or feature per pull request.
3. Follow the existing code style. The code uses plain ES5-style JavaScript (`var`, `function`), 2-space indentation and single quotes.
4. Run `npm test` (Node.js 18+, no dependencies to install). Then test manually on a real Cloud Console page: try at least one stripe and one full-bar rule, and check that rules still save, sync and import/export. The tests cover the logic, not Google's page layout.
5. Update `README.md` if you change user-facing behavior.
6. Record the change with the version script instead of editing the version or changelog by hand:
   ```
   npm run bump -- minor "Added: what users get" "Fixed: what was broken"
   ```
   Use `minor` for a feature, `patch` for a fix, `major` for a breaking change. This updates `version.js` (the single source of truth, which also renders the version in the UI), `manifest.json` and a new dated section in `CHANGELOG.md`. `npm run version:check` verifies they agree, and `npm test` does too.
   Maintainers add `--tag` to the bump to also commit the release as `Release vX.Y.Z` and create the annotated tag `vX.Y.Z` (the working tree must be clean, and nothing is pushed). Contributors don't need to: just describe the change in the pull request.
   For a Firefox build, run `npm run build:firefox` and load `dist/firefox/manifest.json` from `about:debugging`. Maintainers: `npm run package` builds the store uploads; see [store/PUBLISHING.md](store/PUBLISHING.md).
7. Open the pull request and describe what changed and why. Screenshots are great for visual changes.

## Guidelines

- Keep permissions minimal. Please don't add new permissions or host access without a strong reason, and explain it in the pull request.
- Don't add external network requests, analytics or remote code. Everything should run locally.
- Don't commit real project IDs, company names or other private details.

## Security issues

Please don't report vulnerabilities in public issues. See [SECURITY.md](SECURITY.md).

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](LICENSE).
