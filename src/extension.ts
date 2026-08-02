import * as vscode from "vscode";
import { MarkdownPreviewPanel } from "./markdownPreviewPanel";

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand("extension.openMarkdownPreview", () =>
      openPreview(context.extensionUri, vscode.ViewColumn.Active)
    ),
    vscode.commands.registerCommand("extension.openMarkdownPreviewToSide", () =>
      openPreview(context.extensionUri, vscode.ViewColumn.Beside)
    )
  );
}

export function deactivate(): void {
  MarkdownPreviewPanel.currentPanel?.dispose();
}

function openPreview(extensionUri: vscode.Uri, column: vscode.ViewColumn): void {
  const editor = vscode.window.activeTextEditor;
  if (!editor || editor.document.languageId !== "markdown") {
    vscode.window.showInformationMessage(
      "Markdown Live Preview: open a Markdown (.md) file first."
    );
    return;
  }
  MarkdownPreviewPanel.show(extensionUri, editor.document, column);
}
