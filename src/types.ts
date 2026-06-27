export interface ApiTeam {
  id: string;
  name_en: string;
  name_fa: string;
  flag: string;
  fifa_code: string;
  iso2: string;
  groups: string;
}

export interface ApiGame {
  id: string;
  home_team_id: string;
  away_team_id: string;
  home_score: string;
  away_score: string;
  home_scorers: string;
  away_scorers: string;
  group: string;
  matchday: string;
  local_date: string;
  stadium_id: string;
  finished: string;
  time_elapsed: string;
  type: string;
  home_team_name_en: string;
  home_team_name_fa: string;
  away_team_name_en: string;
  away_team_name_fa: string;
}

export interface MatchTeam {
  id: string;
  name: string;
  fifaCode: string;
  iso2: string;
  flagUrl: string;
  group: string;
}

export type MatchStatus = "live" | "finished" | "upcoming";

export interface MatchRecord {
  id: string;
  kickoff: Date;
  kickoffText: string;
  group: string;
  matchday: string;
  stage: string;
  status: MatchStatus;
  statusLabel: string;
  home: MatchTeam;
  away: MatchTeam;
  homeScore: number | null;
  awayScore: number | null;
  scoreText: string;
}

export interface DataSnapshot {
  featuredMatch: MatchRecord | null;
  liveMatches: MatchRecord[];
  recentMatches: MatchRecord[];
  upcomingMatches: MatchRecord[];
  todayMatches: MatchRecord[];
  yesterdayMatches: MatchRecord[];
  updatedAt: Date;
  sourceName: string;
  sourceUrl: string;
}
