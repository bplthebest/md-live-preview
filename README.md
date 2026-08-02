# Markdown Live Preview

A real-time Markdown preview for VS Code with synchronized scrolling, GitHub-Flavored Markdown, and native theme support. Open source under the MIT license.

## Features

- **Live preview** — re-renders as you type (debounced, configurable)
- **Synchronized scrolling** — scroll the editor, the preview follows; scroll the preview, the editor follows
- **Side-by-side mode** — one click from the editor title bar, or via Command Palette
- **GitHub-Flavored Markdown** — tables, task lists, strikethrough, fenced code blocks, auto-linked URLs
- **Theme-native** — colors come from VS Code CSS variables, so dark, light, and high-contrast themes all just work
- **Secure by default** — raw HTML in documents is escaped (`markdown-it` with `html: false`), the webview runs under a strict Content Security Policy with nonce'd scripts, and `javascript:` links are blocked. Two independent layers against XSS.

## Usage

1. Open any `.md` file.
2. Click the preview icon in the editor title bar, or run **Markdown Live Preview: Open Preview to the Side** from the Command Palette (`Cmd/Ctrl+Shift+P`).
3. Edit — the preview updates live. Scroll either pane — the other follows.

The preview follows whichever Markdown file is active, so one panel serves your whole session.

## Settings

| Setting | Default | Description |
|---|---|---|
| `mdLivePreview.scrollSync` | `true` | Two-way synchronized scrolling |
| `mdLivePreview.debounceMs` | `150` | Delay before re-render after an edit |

## Development

```bash
git clone <repo-url>
cd md-live-preview
npm install
npm run watch     # incremental compile
```

Press **F5** in VS Code to launch an Extension Development Host with the extension loaded. Open a `.md` file there and trigger the preview.

Run the unit tests (renderer + XSS regression tests):

```bash
npm test
```

Package a `.vsix` for local install or Marketplace publishing:

```bash
npm run package
```

### Architecture

```
src/extension.ts             activation + command registration
src/markdownPreviewPanel.ts  webview lifecycle, CSP, update + scroll-sync plumbing
src/renderer.ts              markdown-it setup (pure, unit-tested)
media/main.js                webview client: DOM updates, scroll mapping, link handling
media/main.css               theme-variable-driven styles
```

Scroll sync works by injecting `data-line` attributes on block elements during rendering; the webview maps visible elements back to source lines and both sides suppress echo loops with a short cooldown window.

## Contributing

Issues and PRs welcome. Guidelines:

- Keep dependencies minimal — currently just `markdown-it` and `markdown-it-task-lists` at runtime.
- Security-relevant changes (CSP, HTML handling) need a test in `test/run-tests.js`.
- Run `npm test` before submitting; PRs should describe the user-visible behavior change.

Planned/welcome contributions: math rendering (KaTeX) behind a setting, syntax highlighting in code blocks, export to HTML.

## License

MIT © 2026 Biswa Lenka — see the LICENSE file in this repository.
