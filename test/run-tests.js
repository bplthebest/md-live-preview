// Unit tests for the renderer core (no vscode dependency). Run: npm test
const assert = require("assert");
const { createRenderer, render } = require("../out/renderer");

const md = createRenderer();
let passed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    console.error(`  ✗ ${name}\n    ${e.message}`);
    process.exitCode = 1;
  }
}

console.log("renderer");

test("GFM table renders", () => {
  const html = render(md, "| a | b |\n|---|---|\n| 1 | 2 |");
  assert.ok(html.includes("<table"));
  assert.ok(html.includes("<td>1</td>"));
});

test("GFM task list renders checkboxes", () => {
  const html = render(md, "- [x] done\n- [ ] todo");
  assert.ok(html.includes('type="checkbox"'));
  assert.ok(html.includes("checked"));
});

test("fenced code block renders", () => {
  const html = render(md, "```js\nconst x = 1;\n```");
  assert.ok(html.includes("<pre"));
  assert.ok(html.includes("language-js"));
});

test("strikethrough renders", () => {
  const html = render(md, "~~gone~~");
  assert.ok(html.includes("<s>gone</s>"));
});

test("bare URLs are linkified", () => {
  const html = render(md, "see https://example.com now");
  assert.ok(html.includes('<a href="https://example.com"'));
});

test("XSS: raw script tags are escaped, not executed", () => {
  const html = render(md, '<script>alert("xss")</script>');
  assert.ok(!html.includes("<script>"), "script tag must not pass through");
  assert.ok(html.includes("&lt;script&gt;"), "script tag must be escaped");
});

test("XSS: raw HTML event handlers are escaped", () => {
  const html = render(md, '<img src=x onerror="alert(1)">');
  assert.ok(!html.includes("<img src=x"), "raw img must not pass through");
});

test("XSS: javascript: links are not linkified", () => {
  const html = render(md, "[click](javascript:alert(1))");
  assert.ok(!html.includes('href="javascript:'), "javascript: href must be blocked");
});

test("data-line attributes injected on block elements", () => {
  const html = render(md, "# Title\n\npara one\n\npara two");
  assert.ok(html.includes('<h1 data-line="0"'));
  assert.ok(html.includes('data-line="2"'));
  assert.ok(html.includes('data-line="4"'));
});

test("headings, lists, blockquotes carry line info", () => {
  const html = render(md, "> quote\n\n- item");
  assert.ok(/<blockquote data-line="0"/.test(html));
  assert.ok(/<ul[^>]*data-line="2"/.test(html) || /<li[^>]*data-line="2"/.test(html));
});

console.log(`\n${passed} tests passed${process.exitCode ? ", with failures" : ""}`);
