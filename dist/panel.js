"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorldCupSidebarProvider = void 0;
const vscode = __importStar(require("vscode"));
function escapeHtml(raw) {
    return raw
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}
function renderMatchLine(match) {
    const homeName = escapeHtml(match.home.name);
    const awayName = escapeHtml(match.away.name);
    const homeFlag = match.home.flagUrl ? `<img src="${match.home.flagUrl}" alt="" />` : "";
    const awayFlag = match.away.flagUrl ? `<img src="${match.away.flagUrl}" alt="" />` : "";
    return `
    <div class="match-row">
      <div class="match-top">
        <span class="tag">${escapeHtml(match.statusLabel)}</span>
        <span class="meta">${escapeHtml(`${match.stage} | Group ${match.group} | MD ${match.matchday}`)}</span>
      </div>
      <div class="score-row">
        <div class="team left">${homeFlag}<span>${homeName}</span></div>
        <div class="score">${escapeHtml(match.scoreText)}</div>
        <div class="team right"><span>${awayName}</span>${awayFlag}</div>
      </div>
      <div class="time">${escapeHtml(match.kickoff.toLocaleString("zh-CN"))}</div>
    </div>
  `;
}
function renderSection(title, matches, emptyText) {
    return `
    <section class="section">
      <div class="section-title">${escapeHtml(title)}</div>
      ${matches.length > 0
        ? matches.map((match) => renderMatchLine(match)).join("")
        : `<div class="empty">${escapeHtml(emptyText)}</div>`}
    </section>
  `;
}
class WorldCupSidebarProvider {
    extensionUri;
    static viewType = "worldCupLive.sidebar";
    view;
    lastSnapshot;
    constructor(extensionUri) {
        this.extensionUri = extensionUri;
    }
    resolveWebviewView(webviewView) {
        this.view = webviewView;
        webviewView.webview.options = {
            enableScripts: true
        };
        webviewView.webview.onDidReceiveMessage((message) => {
            if (message?.type === "refresh") {
                void vscode.commands.executeCommand("worldCupLive.refresh");
            }
            if (message?.type === "openDocs") {
                void vscode.commands.executeCommand("worldCupLive.openApiDocs");
            }
        });
        this.render();
    }
    update(snapshot) {
        this.lastSnapshot = snapshot;
        this.render();
    }
    showError(message) {
        if (!this.view) {
            return;
        }
        this.view.webview.html = this.getErrorHtml(message);
    }
    render() {
        if (!this.view) {
            return;
        }
        if (!this.lastSnapshot) {
            this.view.webview.html = this.getLoadingHtml();
            return;
        }
        this.view.webview.html = this.getHtml(this.lastSnapshot);
    }
    getLoadingHtml() {
        return this.getShellHtml("<div class=\"loading\">正在加载世界杯比赛数据...</div>");
    }
    getErrorHtml(message) {
        return this.getShellHtml(`
      <div class="error-box">
        <div class="section-title">加载失败</div>
        <div class="empty">${escapeHtml(message)}</div>
        <button class="primary" data-action="refresh">重试</button>
      </div>
    `);
    }
    getHtml(snapshot) {
        const featured = snapshot.featuredMatch
            ? `
        <section class="hero">
          <div class="hero-title">焦点比赛</div>
          ${renderMatchLine(snapshot.featuredMatch)}
        </section>
      `
            : `
        <section class="hero">
          <div class="hero-title">焦点比赛</div>
          <div class="empty">目前没有可展示的比赛。</div>
        </section>
      `;
        const content = `
      <div class="header">
        <div>
          <div class="title">World Cup Live</div>
          <div class="subtitle">最近更新：${escapeHtml(snapshot.updatedAt.toLocaleString("zh-CN"))}</div>
        </div>
        <div class="actions">
          <button class="ghost" data-action="openDocs">接口文档</button>
          <button class="primary" data-action="refresh">刷新</button>
        </div>
      </div>
      ${featured}
      ${renderSection("进行中", snapshot.liveMatches, "当前没有正在进行的比赛。")}
      ${renderSection("今日比赛", snapshot.todayMatches, "今天暂无比赛。")}
      ${renderSection("昨日赛果", snapshot.yesterdayMatches, "昨天暂无比赛。")}
      ${renderSection("后续赛程", snapshot.upcomingMatches.slice(0, 5), "暂无更多后续赛程。")}
      <div class="footer">数据源：<a href="${escapeHtml(snapshot.sourceUrl)}">${escapeHtml(snapshot.sourceName)}</a></div>
    `;
        return this.getShellHtml(content);
    }
    getShellHtml(content) {
        return `<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <style>
      :root {
        color-scheme: light dark;
      }
      body {
        margin: 0;
        padding: 12px;
        font-family: var(--vscode-font-family);
        color: var(--vscode-foreground);
        background: var(--vscode-sideBar-background);
      }
      .header, .match-top, .score-row, .actions, .team {
        display: flex;
        align-items: center;
      }
      .header, .match-top, .score-row {
        justify-content: space-between;
      }
      .header {
        gap: 12px;
        margin-bottom: 12px;
      }
      .title, .hero-title, .section-title {
        font-weight: 700;
      }
      .title {
        font-size: 16px;
      }
      .subtitle, .meta, .time, .footer, .empty {
        font-size: 12px;
        color: var(--vscode-descriptionForeground);
      }
      .actions {
        gap: 8px;
      }
      button {
        border: 1px solid var(--vscode-button-border, transparent);
        border-radius: 6px;
        padding: 6px 10px;
        cursor: pointer;
      }
      button.primary {
        color: var(--vscode-button-foreground);
        background: var(--vscode-button-background);
      }
      button.ghost {
        color: var(--vscode-foreground);
        background: var(--vscode-input-background);
      }
      .hero, .section, .error-box {
        border: 1px solid var(--vscode-editorWidget-border, transparent);
        border-radius: 10px;
        padding: 12px;
        margin-bottom: 12px;
        background: color-mix(in srgb, var(--vscode-sideBar-background) 82%, var(--vscode-editor-background));
      }
      .match-row + .match-row {
        border-top: 1px solid var(--vscode-editorWidget-border, transparent);
        margin-top: 10px;
        padding-top: 10px;
      }
      .score-row {
        gap: 10px;
        margin: 8px 0 6px;
      }
      .team {
        gap: 8px;
        min-width: 0;
        flex: 1;
      }
      .team.left {
        justify-content: flex-start;
      }
      .team.right {
        justify-content: flex-end;
      }
      .team span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      img {
        width: 20px;
        height: 14px;
        border-radius: 2px;
        object-fit: cover;
      }
      .score {
        font-size: 18px;
        font-weight: 700;
        min-width: 52px;
        text-align: center;
      }
      .tag {
        display: inline-flex;
        padding: 2px 8px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 700;
        color: var(--vscode-badge-foreground);
        background: var(--vscode-badge-background);
      }
      .loading {
        padding: 12px;
        color: var(--vscode-descriptionForeground);
      }
      .footer a {
        color: var(--vscode-textLink-foreground);
      }
    </style>
  </head>
  <body>
    ${content}
    <script>
      const vscode = acquireVsCodeApi();
      document.querySelectorAll("[data-action]").forEach((element) => {
        element.addEventListener("click", () => {
          vscode.postMessage({ type: element.getAttribute("data-action") });
        });
      });
    </script>
  </body>
</html>`;
    }
}
exports.WorldCupSidebarProvider = WorldCupSidebarProvider;
//# sourceMappingURL=panel.js.map