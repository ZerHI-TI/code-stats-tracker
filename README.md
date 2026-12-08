# Code Stats Tracker

Tracks how much time you spend coding in VS Code — by language, project, and hour of day. Everything is stored locally in a SQLite database on your machine; nothing is sent anywhere.

## Features

- **Status bar timer** — today's coding time, always visible; click it to open the dashboard.
- **Dashboard** — webview with charts: last 14 days, top languages, top projects, activity by hour.
- **Summaries** — weekly summary command with top languages/projects.
- **Streaks & goals** — consecutive-day streak and an optional daily goal with progress bar.
- **Export** — full history to CSV or JSON.

## How time is counted

Like WakaTime: activity events (typing, switching editors, saving, terminal use) keep a heartbeat alive. If you are inactive longer than `codeStats.idleTimeoutMinutes` (default 10), time stops counting.

## Commands

- `Code Stats: Open Dashboard`
- `Code Stats: Show Weekly Summary`
- `Code Stats: Set Daily Goal`
- `Code Stats: Export Data (CSV/JSON)`

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| `codeStats.idleTimeoutMinutes` | 10 | Inactivity timeout (1–60 min) |
| `codeStats.dailyGoalHours` | 0 | Daily goal in hours; 0 disables |
| `codeStats.statusBarFormat` | `{today} today` | Placeholders: `{today}`, `{week}`, `{lang}` |

## Requirements

VS Code 1.100+ (uses the built-in `node:sqlite` module — no native dependencies).

## Data location

`<VS Code globalStorage>/local-dev.code-stats-tracker/code-stats.db`
