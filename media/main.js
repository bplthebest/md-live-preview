// Webview client. Loaded with a nonce under a strict CSP.
// Receives rendered HTML via postMessage; sends scroll positions and link
// clicks back to the extension host.
(function () {
  "use strict";

  const vscode = acquireVsCodeApi();
  const content = document.getElementById("content");

  /** Suppress echo loops between revealLine (host→webview) and
   *  previewScrolled (webview→host). */
  let lastHostDrivenScroll = 0;
  let scrollNotifyTimer;

  window.addEventListener("message", (event) => {
    const msg = event.data;
    switch (msg.type) {
      case "update":
        updateContent(msg.html);
        break;
      case "revealLine":
        revealLine(msg.line);
        break;
    }
  });

  function updateContent(html) {
    // The HTML was produced by markdown-it with html:false, so document
    // content cannot contain raw script/markup; CSP is the second layer.
    const prevScroll = window.scrollY;
    content.innerHTML = html;
    window.scrollTo(0, prevScroll); // keep position through live updates
    // Restore any persisted scroll on first render after a reload.
    const state = vscode.getState();
    if (state && state.scrollY !== undefined && prevScroll === 0) {
      window.scrollTo(0, state.scrollY);
      vscode.setState({});
    }
  }

  function revealLine(line) {
    const target = findElementForLine(line);
    if (target) {
      lastHostDrivenScroll = Date.now();
      target.scrollIntoView({ block: "start", behavior: "auto" });
    }
  }

  function findElementForLine(line) {
    const els = content.querySelectorAll("[data-line]");
    let best = null;
    for (const el of els) {
      const elLine = parseInt(el.getAttribute("data-line"), 10);
      if (elLine <= line) best = el;
      else break;
    }
    return best;
  }

  function topVisibleLine() {
    const els = content.querySelectorAll("[data-line]");
    for (const el of els) {
      const rect = el.getBoundingClientRect();
      if (rect.bottom >= 0) {
        return parseInt(el.getAttribute("data-line"), 10);
      }
    }
    return 0;
  }

  window.addEventListener(
    "scroll",
    () => {
      vscode.setState({ scrollY: window.scrollY });
      if (Date.now() - lastHostDrivenScroll < 150) return;
      clearTimeout(scrollNotifyTimer);
      scrollNotifyTimer = setTimeout(() => {
        vscode.postMessage({ type: "previewScrolled", line: topVisibleLine() });
      }, 60);
    },
    { passive: true }
  );

  // External links: webviews don't navigate; hand them to the host.
  content.addEventListener("click", (event) => {
    const anchor = event.target.closest("a[href]");
    if (!anchor) return;
    const href = anchor.getAttribute("href");
    event.preventDefault();
    if (/^https?:\/\//i.test(href)) {
      vscode.postMessage({ type: "openLink", href });
    } else if (href.startsWith("#")) {
      const id = href.slice(1);
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ block: "start" });
    }
  });
})();
