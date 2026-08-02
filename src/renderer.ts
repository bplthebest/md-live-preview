/**
 * Markdown → HTML rendering, isolated from vscode APIs so it's unit-testable.
 *
 * Security model: raw HTML in markdown source is DISABLED (`html: false`),
 * so markdown-it escapes it as text — no sanitizer dependency needed and no
 * XSS surface from document content. Combined with the webview's strict CSP
 * (see markdownPreviewPanel.ts), script injection is blocked at two layers.
 */
import MarkdownIt from "markdown-it";
// markdown-it-task-lists has no bundled types
// eslint-disable-next-line @typescript-eslint/no-var-requires
const taskLists = require("markdown-it-task-lists");

export function createRenderer(): MarkdownIt {
  const md = new MarkdownIt({
    html: false, // escape raw HTML — the core XSS defence
    linkify: true, // GFM: bare URLs become links
    typographer: false,
    breaks: false,
  }).use(taskLists, { enabled: false, label: true });

  // GFM strikethrough and tables are on by default in markdown-it.

  // Inject data-line attributes on block-level tokens so the webview can map
  // rendered elements back to source lines (used for scroll sync).
  injectLineNumbers(md);

  return md;
}

function injectLineNumbers(md: MarkdownIt): void {
  const rules = [
    "paragraph_open",
    "heading_open",
    "blockquote_open",
    "bullet_list_open",
    "ordered_list_open",
    "list_item_open",
    "table_open",
    "code_block",
    "fence",
    "hr",
  ];
  for (const rule of rules) {
    const original =
      md.renderer.rules[rule] ??
      ((tokens, idx, options, _env, self) =>
        self.renderToken(tokens, idx, options));
    md.renderer.rules[rule] = (tokens, idx, options, env, self) => {
      const token = tokens[idx];
      if (token.map && token.map.length) {
        token.attrSet("data-line", String(token.map[0]));
      }
      return original(tokens, idx, options, env, self);
    };
  }
}

export function render(md: MarkdownIt, source: string): string {
  return md.render(source);
}
