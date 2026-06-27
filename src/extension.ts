import * as vscode from "vscode";
import { WorldCupDataService } from "./dataService";
import { WorldCupSidebarProvider } from "./panel";
import { DataSnapshot, MatchRecord } from "./types";

const STATUS_BAR_PRIORITY = 100;

function getFlagEmoji(iso2: string): string {
  const normalized = iso2.trim().toUpperCase();
  const specialFlags: Record<string, string> = {
    ENG: "🏴",
    SCO: "🏴"
  };

  if (specialFlags[normalized]) {
    return specialFlags[normalized];
  }

  if (!/^[A-Z]{2}$/.test(normalized)) {
    return "";
  }

  return Array.from(normalized)
    .map((char) => String.fromCodePoint(127397 + char.charCodeAt(0)))
    .join("");
}

function formatTeamSummary(match: MatchRecord, side: "home" | "away"): string {
  const team = side === "home" ? match.home : match.away;
  const flag = getFlagEmoji(team.iso2);
  return [flag, team.fifaCode].filter(Boolean).join(" ");
}

function stageLabel(match: MatchRecord): string {
  return `${match.stage} | Group ${match.group} | Matchday ${match.matchday}`;
}

function buildMatchLine(match: MatchRecord): string {
  const flagHome = getFlagEmoji(match.home.iso2);
  const flagAway = getFlagEmoji(match.away.iso2);
  return [
    `${flagHome} ${match.home.name}`.trim(),
    `**${match.scoreText}**`,
    `${flagAway} ${match.away.name}`.trim(),
    `_${match.statusLabel} · ${stageLabel(match)}_`
  ].join("  \n");
}

function buildSection(title: string, matches: MatchRecord[]): string {
  const lines = matches.map((match) => `- ${buildMatchLine(match)}`);
  return [`### ${title}`, lines.join("\n")].filter(Boolean).join("\n\n");
}

function buildTooltip(snapshot: DataSnapshot): vscode.MarkdownString {
  const markdown = new vscode.MarkdownString(undefined, true);
  const sections: string[] = [
    "## 世界杯动态"
  ];

  if (snapshot.featuredMatch) {
    sections.push("### 当前焦点");
    sections.push(buildMatchLine(snapshot.featuredMatch));
  }

  if (snapshot.todayMatches.length > 0) {
    sections.push(buildSection("今日比赛", snapshot.todayMatches));
  } else if (snapshot.yesterdayMatches.length > 0) {
    sections.push(buildSection("昨日赛果", snapshot.yesterdayMatches));
  } else if (snapshot.upcomingMatches.length > 0) {
    sections.push(buildSection("最近赛程", snapshot.upcomingMatches.slice(0, 5)));
  } else {
    sections.push("暂无可展示的比赛。");
  }

  sections.push(`数据源：[${snapshot.sourceName}](${snapshot.sourceUrl})`);
  sections.push(`最近更新：${snapshot.updatedAt.toLocaleString("zh-CN")}`);

  markdown.isTrusted = true;
  markdown.supportHtml = false;
  markdown.appendMarkdown(sections.join("\n\n"));
  return markdown;
}

function buildStatusBarText(snapshot: DataSnapshot): string {
  const featured = snapshot.featuredMatch;
  if (!featured) {
    return "$(broadcast) 世界杯: 暂无比赛";
  }

  const prefix = featured.status === "live" ? "$(pulse)" : "$(trophy)";
  return `${prefix} ${formatTeamSummary(featured, "home")} ${featured.scoreText} ${formatTeamSummary(featured, "away")}`;
}

function getLanguage(): "en" | "fa" {
  const configured = vscode.workspace.getConfiguration("worldCupLive").get<string>("language", "en");
  return configured === "fa" ? "fa" : "en";
}

function getRefreshIntervalMs(): number {
  const seconds = vscode.workspace.getConfiguration("worldCupLive").get<number>("refreshIntervalSeconds", 60);
  return Math.max(30, seconds) * 1000;
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, STATUS_BAR_PRIORITY);
  const dataService = new WorldCupDataService();
  const sidebarProvider = new WorldCupSidebarProvider(context.extensionUri);

  let refreshTimer: NodeJS.Timeout | undefined;

  const scheduleRefresh = (task: () => Promise<void>) => {
    if (refreshTimer) {
      clearInterval(refreshTimer);
    }

    refreshTimer = setInterval(() => {
      void task();
    }, getRefreshIntervalMs());
  };

  const refresh = async (showErrors = false): Promise<void> => {
    try {
      statusBar.text = "$(sync~spin) 世界杯: 正在刷新...";
      statusBar.tooltip = "正在拉取最新比赛数据...";
      statusBar.show();

      const snapshot = await dataService.fetchSnapshot(getLanguage());
      statusBar.text = buildStatusBarText(snapshot);
      statusBar.tooltip = buildTooltip(snapshot);
      statusBar.command = "worldCupLive.focusSidebar";
      sidebarProvider.update(snapshot);
      statusBar.show();
    } catch (error) {
      const message = error instanceof Error ? error.message : "未知错误";
      statusBar.text = "$(warning) 世界杯: 数据获取失败";
      statusBar.tooltip = `数据获取失败：${message}`;
      sidebarProvider.showError(message);
      statusBar.show();

      if (showErrors) {
        void vscode.window.showErrorMessage(`世界杯数据刷新失败：${message}`);
      }
    }
  };

  context.subscriptions.push(
    statusBar,
    vscode.window.registerWebviewViewProvider(WorldCupSidebarProvider.viewType, sidebarProvider),
    vscode.commands.registerCommand("worldCupLive.refresh", async () => {
      await refresh(true);
    }),
    vscode.commands.registerCommand("worldCupLive.focusSidebar", async () => {
      await vscode.commands.executeCommand("workbench.view.extension.worldCupLiveContainer");
    }),
    vscode.commands.registerCommand("worldCupLive.openApiDocs", async () => {
      await vscode.env.openExternal(vscode.Uri.parse("https://worldcup26.ir/api-docs/"));
    }),
    dataService.watchConfiguration(() => {
      scheduleRefresh(() => refresh(false));
      void refresh(false);
    }),
    new vscode.Disposable(() => {
      if (refreshTimer) {
        clearInterval(refreshTimer);
      }
    })
  );

  scheduleRefresh(() => refresh(false));
  await refresh(false);
}

export function deactivate(): void {
  // Nothing to dispose here because subscriptions handle cleanup.
}
