import * as vscode from "vscode";
import * as path from "path";
import { createRenderer, render } from "./renderer";

/**
 * Manages the single preview webview panel: lifecycle, HTML generation with
 * strict CSP, live updates on edit, and bidirectional scroll sync.
 */
export class MarkdownPreviewPanel {
  public static currentPanel: MarkdownPreviewPanel | undefined;
  private static readonly viewType = "mdLivePreview.preview";

  private readonly panel: vscode.WebviewPanel;
  private readonly extensionUri: vscode.Uri;
  private readonly md = createRenderer();
  private trackedDocument: vscode.TextDocument;
  private readonly disposables: vscode.Disposable[] = [];
  private updateTimer: ReturnType<typeof setTimeout> | undefined;
  /** Suppress echo loops: ignore editor scroll events briefly after the preview drove a reveal, and vice versa. */
  private lastPreviewDrivenScroll = 0;

  public static show(
    extensionUri: vscode.Uri,
    document: vscode.TextDocument,
    column: vscode.ViewColumn
  ): void {
    if (MarkdownPreviewPanel.currentPanel) {
      MarkdownPreviewPanel.currentPanel.track(document);
      MarkdownPreviewPanel.currentPanel.panel.reveal(column, true);
      return;
    }
    const panel = vscode.window.createWebviewPanel(
      MarkdownPreviewPanel.viewType,
      "Markdown Preview",
      { viewColumn: column, preserveFocus: true },
      {
        enableScripts: true,
        localResourceRoots: [vscode.Uri.joinPath(extensionUri, "media")],
        retainContextWhenHidden: true,
      }
    );
    MarkdownPreviewPanel.currentPanel = new MarkdownPreviewPanel(
      panel,
      extensionUri,
      document
    );
  }

  private constructor(
    panel: vscode.WebviewPanel,
    extensionUri: vscode.Uri,
    document: vscode.TextDocument
  ) {
    this.panel = panel;
    this.extensionUri = extensionUri;
    this.trackedDocument = document;

    this.panel.webview.html = this.buildHtml();
    this.postFullUpdate();

    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);

    // Live updates, debounced.
    vscode.workspace.onDidChangeTextDocument(
      (e) => {
        if (e.document.uri.toString() === this.trackedDocument.uri.toString()) {
          this.scheduleUpdate();
        }
      },
      null,
      this.disposables
    );

    // Follow the active markdown editor.
    vscode.window.onDidChangeActiveTextEditor(
      (editor) => {
        if (editor && editor.document.languageId === "markdown") {
          this.track(editor.document);
        }
      },
      null,
      this.disposables
    );

    // Editor → preview scroll sync.
    vscode.window.onDidChangeTextEditorVisibleRanges(
      (e) => {
        if (!this.scrollSyncEnabled()) return;
        if (Date.now() - this.lastPreviewDrivenScroll < 150) return;
        if (
          e.textEditor.document.uri.toString() ===
            this.trackedDocument.uri.toString() &&
          e.visibleRanges.length > 0
        ) {
          this.panel.webview.postMessage({
            type: "revealLine",
            line: e.visibleRanges[0].start.line,
          });
        }
      },
      null,
      this.disposables
    );

    // Messages from the webview.
    this.panel.webview.onDidReceiveMessage(
      (msg: { type: string; line?: number; href?: string }) => {
        switch (msg.type) {
          case "previewScrolled":
            this.revealInEditor(msg.line ?? 0);
            break;
          case "openLink":
            if (msg.href && /^https?:\/\//i.test(msg.href)) {
              vscode.env.openExternal(vscode.Uri.parse(msg.href));
            }
            break;
        }
      },
      null,
      this.disposables
    );
  }

  private track(document: vscode.TextDocument): void {
    if (document.uri.toString() !== this.trackedDocument.uri.toString()) {
      this.trackedDocument = document;
      this.postFullUpdate();
    }
  }

  private scrollSyncEnabled(): boolean {
    return vscode.workspace
      .getConfiguration("mdLivePreview")
      .get<boolean>("scrollSync", true);
  }

  private scheduleUpdate(): void {
    const delay = vscode.workspace
      .getConfiguration("mdLivePreview")
      .get<number>("debounceMs", 150);
    if (this.updateTimer) clearTimeout(this.updateTimer);
    this.updateTimer = setTimeout(() => this.postFullUpdate(), delay);
  }

  private postFullUpdate(): void {
    const html = render(this.md, this.trackedDocument.getText());
    this.panel.title = `Preview: ${path.basename(this.trackedDocument.fileName)}`;
    this.panel.webview.postMessage({ type: "update", html });
  }

  private revealInEditor(line: number): void {
    if (!this.scrollSyncEnabled()) return;
    this.lastPreviewDrivenScroll = Date.now();
    const editor = vscode.window.visibleTextEditors.find(
      (e) => e.document.uri.toString() === this.trackedDocument.uri.toString()
    );
    if (editor) {
      const pos = new vscode.Position(
        Math.min(line, editor.document.lineCount - 1),
        0
      );
      editor.revealRange(
        new vscode.Range(pos, pos),
        vscode.TextEditorRevealType.AtTop
      );
    }
  }

  /**
   * Webview shell. Content arrives exclusively via postMessage; the CSP allows
   * only our own nonce'd script and our own stylesheet — no inline scripts, no
   * remote code, images restricted to https/data/webview resources.
   */
  private buildHtml(): string {
    const webview = this.panel.webview;
    const nonce = getNonce();
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, "media", "main.js")
    );
    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, "media", "main.css")
    );
    const csp = [
      `default-src 'none'`,
      `img-src ${webview.cspSource} https: data:`,
      `style-src ${webview.cspSource}`,
      `font-src ${webview.cspSource}`,
      `script-src 'nonce-${nonce}'`,
    ].join("; ");

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link href="${styleUri}" rel="stylesheet">
  <title>Markdown Preview</title>
</head>
<body>
  <main id="content" aria-live="polite"></main>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }

  public dispose(): void {
    MarkdownPreviewPanel.currentPanel = undefined;
    if (this.updateTimer) clearTimeout(this.updateTimer);
    this.panel.dispose();
    while (this.disposables.length) {
      this.disposables.pop()?.dispose();
    }
  }
}

function getNonce(): string {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < 32; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}
