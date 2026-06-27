import * as vscode from "vscode";
import { ApiGame, ApiTeam, DataSnapshot, MatchRecord, MatchStatus, MatchTeam } from "./types";

const API_BASE = "https://worldcup26.ir/get";
const SOURCE_NAME = "worldcup26.ir";
const SOURCE_URL = "https://worldcup26.ir/api-docs/";
const FETCH_TIMEOUT_MS = 15_000;

type Language = "en" | "fa";

function normalizeText(raw: string | undefined | null): string {
  return raw?.trim() || "";
}

function parseScore(raw: string | undefined): number | null {
  if (!raw) {
    return null;
  }

  const parsed = Number.parseInt(raw, 10);
  return Number.isNaN(parsed) ? null : parsed;
}

function parseKickoff(raw: string): Date {
  const [datePart, timePart] = raw.split(" ");
  const [month, day, year] = datePart.split("/").map((value) => Number.parseInt(value, 10));
  const [hours, minutes] = timePart.split(":").map((value) => Number.parseInt(value, 10));

  return new Date(year, month - 1, day, hours, minutes, 0, 0);
}

function isFinished(game: ApiGame): boolean {
  return normalizeText(game.finished).toUpperCase() === "TRUE";
}

function isLive(game: ApiGame): boolean {
  const elapsed = normalizeText(game.time_elapsed).toLowerCase();
  return !isFinished(game) && elapsed.length > 0 && elapsed !== "notstarted";
}

function getStatus(game: ApiGame): MatchStatus {
  if (isLive(game)) {
    return "live";
  }

  if (isFinished(game)) {
    return "finished";
  }

  return "upcoming";
}

function getStatusLabel(game: ApiGame, kickoff: Date): string {
  const status = getStatus(game);
  if (status === "live") {
    const elapsed = normalizeText(game.time_elapsed).replace(/'/g, "");
    return elapsed ? `LIVE ${elapsed}'` : "LIVE";
  }

  if (status === "finished") {
    return "FT";
  }

  return kickoff.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function buildMatchTeam(teamMap: Map<string, ApiTeam>, teamId: string, fallbackName: string, language: Language): MatchTeam {
  const team = teamMap.get(teamId);
  return {
    id: teamId,
    name: language === "fa" ? normalizeText(team?.name_fa) || fallbackName : normalizeText(team?.name_en) || fallbackName,
    fifaCode: normalizeText(team?.fifa_code) || fallbackName.slice(0, 3).toUpperCase(),
    iso2: normalizeText(team?.iso2),
    flagUrl: normalizeText(team?.flag),
    group: normalizeText(team?.groups)
  };
}

function getScoreText(homeScore: number | null, awayScore: number | null, status: MatchStatus): string {
  if (status === "upcoming" && homeScore === 0 && awayScore === 0) {
    return "vs";
  }

  return `${homeScore ?? "-"}:${awayScore ?? "-"}`;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

function isSameDay(left: Date, right: Date): boolean {
  return startOfDay(left).getTime() === startOfDay(right).getTime();
}

function isYesterday(target: Date, today: Date): boolean {
  const yesterday = startOfDay(today);
  yesterday.setDate(yesterday.getDate() - 1);
  return isSameDay(target, yesterday);
}

function sortByKickoffAscending(matches: MatchRecord[]): MatchRecord[] {
  return [...matches].sort((left, right) => left.kickoff.getTime() - right.kickoff.getTime());
}

function sortByKickoffDescending(matches: MatchRecord[]): MatchRecord[] {
  return [...matches].sort((left, right) => right.kickoff.getTime() - left.kickoff.getTime());
}

function pickFeaturedMatch(matches: MatchRecord[], now: Date): MatchRecord | null {
  const live = sortByKickoffAscending(matches.filter((match) => match.status === "live"));
  if (live.length > 0) {
    return live[0];
  }

  const finished = sortByKickoffDescending(
    matches.filter((match) => match.status === "finished" && match.kickoff.getTime() <= now.getTime())
  );
  if (finished.length > 0) {
    return finished[0];
  }

  const upcoming = sortByKickoffAscending(matches.filter((match) => match.status === "upcoming"));
  return upcoming[0] ?? null;
}

async function requestJson<T>(path: string): Promise<T> {
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE}/${path}`, {
      signal: controller.signal,
      headers: {
        Accept: "application/json"
      }
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`);
    }

    return (await response.json()) as T;
  } finally {
    clearTimeout(timeoutHandle);
  }
}

export class WorldCupDataService {
  public async fetchSnapshot(language: Language): Promise<DataSnapshot> {
    const [{ games }, { teams }] = await Promise.all([
      requestJson<{ games: ApiGame[] }>("games"),
      requestJson<{ teams: ApiTeam[] }>("teams")
    ]);

    const teamMap = new Map<string, ApiTeam>(teams.map((team) => [team.id, team]));
    const now = new Date();

    const matches = games.map((game) => {
      const kickoff = parseKickoff(game.local_date);
      const status = getStatus(game);
      const homeScore = parseScore(game.home_score);
      const awayScore = parseScore(game.away_score);

      return {
        id: game.id,
        kickoff,
        kickoffText: game.local_date,
        group: normalizeText(game.group),
        matchday: normalizeText(game.matchday),
        stage: normalizeText(game.type) || "group",
        status,
        statusLabel: getStatusLabel(game, kickoff),
        home: buildMatchTeam(teamMap, game.home_team_id, game.home_team_name_en, language),
        away: buildMatchTeam(teamMap, game.away_team_id, game.away_team_name_en, language),
        homeScore,
        awayScore,
        scoreText: getScoreText(homeScore, awayScore, status)
      } satisfies MatchRecord;
    });

    const todayMatches = sortByKickoffAscending(matches.filter((match) => isSameDay(match.kickoff, now)));
    const yesterdayMatches = sortByKickoffAscending(matches.filter((match) => isYesterday(match.kickoff, now)));
    const liveMatches = sortByKickoffAscending(matches.filter((match) => match.status === "live"));
    const recentMatches = sortByKickoffDescending(matches.filter((match) => match.status === "finished")).slice(0, 8);
    const upcomingMatches = sortByKickoffAscending(matches.filter((match) => match.status === "upcoming")).slice(0, 8);

    return {
      featuredMatch: pickFeaturedMatch(matches, now),
      liveMatches,
      recentMatches,
      upcomingMatches,
      todayMatches,
      yesterdayMatches,
      updatedAt: now,
      sourceName: SOURCE_NAME,
      sourceUrl: SOURCE_URL
    };
  }

  public watchConfiguration(onChange: () => void): vscode.Disposable {
    return vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration("worldCupLive.refreshIntervalSeconds") || event.affectsConfiguration("worldCupLive.language")) {
        onChange();
      }
    });
  }
}
