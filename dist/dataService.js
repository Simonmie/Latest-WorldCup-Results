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
exports.WorldCupDataService = void 0;
const vscode = __importStar(require("vscode"));
const API_BASE = "https://worldcup26.ir/get";
const SOURCE_NAME = "worldcup26.ir";
const SOURCE_URL = "https://worldcup26.ir/api-docs/";
const FETCH_TIMEOUT_MS = 15_000;
function normalizeText(raw) {
    return raw?.trim() || "";
}
function parseScore(raw) {
    if (!raw) {
        return null;
    }
    const parsed = Number.parseInt(raw, 10);
    return Number.isNaN(parsed) ? null : parsed;
}
function parseKickoff(raw) {
    const [datePart, timePart] = raw.split(" ");
    const [month, day, year] = datePart.split("/").map((value) => Number.parseInt(value, 10));
    const [hours, minutes] = timePart.split(":").map((value) => Number.parseInt(value, 10));
    return new Date(year, month - 1, day, hours, minutes, 0, 0);
}
function isFinished(game) {
    return normalizeText(game.finished).toUpperCase() === "TRUE";
}
function isLive(game) {
    const elapsed = normalizeText(game.time_elapsed).toLowerCase();
    return !isFinished(game) && elapsed.length > 0 && elapsed !== "notstarted";
}
function getStatus(game) {
    if (isLive(game)) {
        return "live";
    }
    if (isFinished(game)) {
        return "finished";
    }
    return "upcoming";
}
function getStatusLabel(game, kickoff) {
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
function buildMatchTeam(teamMap, teamId, fallbackName, language) {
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
function getScoreText(homeScore, awayScore, status) {
    if (status === "upcoming" && homeScore === 0 && awayScore === 0) {
        return "vs";
    }
    return `${homeScore ?? "-"}:${awayScore ?? "-"}`;
}
function startOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}
function isSameDay(left, right) {
    return startOfDay(left).getTime() === startOfDay(right).getTime();
}
function isYesterday(target, today) {
    const yesterday = startOfDay(today);
    yesterday.setDate(yesterday.getDate() - 1);
    return isSameDay(target, yesterday);
}
function sortByKickoffAscending(matches) {
    return [...matches].sort((left, right) => left.kickoff.getTime() - right.kickoff.getTime());
}
function sortByKickoffDescending(matches) {
    return [...matches].sort((left, right) => right.kickoff.getTime() - left.kickoff.getTime());
}
function pickFeaturedMatch(matches, now) {
    const live = sortByKickoffAscending(matches.filter((match) => match.status === "live"));
    if (live.length > 0) {
        return live[0];
    }
    const finished = sortByKickoffDescending(matches.filter((match) => match.status === "finished" && match.kickoff.getTime() <= now.getTime()));
    if (finished.length > 0) {
        return finished[0];
    }
    const upcoming = sortByKickoffAscending(matches.filter((match) => match.status === "upcoming"));
    return upcoming[0] ?? null;
}
async function requestJson(path) {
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
        return (await response.json());
    }
    finally {
        clearTimeout(timeoutHandle);
    }
}
class WorldCupDataService {
    async fetchSnapshot(language) {
        const [{ games }, { teams }] = await Promise.all([
            requestJson("games"),
            requestJson("teams")
        ]);
        const teamMap = new Map(teams.map((team) => [team.id, team]));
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
            };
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
    watchConfiguration(onChange) {
        return vscode.workspace.onDidChangeConfiguration((event) => {
            if (event.affectsConfiguration("worldCupLive.refreshIntervalSeconds") || event.affectsConfiguration("worldCupLive.language")) {
                onChange();
            }
        });
    }
}
exports.WorldCupDataService = WorldCupDataService;
//# sourceMappingURL=dataService.js.map