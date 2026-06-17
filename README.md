<div align="center">
  <img src=".github/assets/logo.svg" alt="Kineto logo" width="360" />
</div>

<div align="center">
    Kineto - A terminal-based spaced repetition tracker for DSA practice, powered by the SM-2 algorithm.
</div>

---

## What it does ?

Solving a problem once does not mean you will remember its pattern under interview pressure weeks later. Kineto tracks every DSA problem you solve and schedules when you should revisit it, using the same spaced repetition logic used in tools like Anki, adapted for algorithmic practice.

Solve a problem cleanly, and it returns weeks or months later. Struggle with it, and it returns the very next day. Over time, the review queue naturally concentrates on your actual weak points instead of repeating problems you have already mastered.

## Features

- Daily review queue, generated automatically from problems due today or earlier, most overdue first.
- SM-2 based scheduling with a six-point quality scale and a per-problem ease factor.
- Confirmation step before any score is saved, with the option to re-enter it if you make a mistake.
- Add, browse, search, edit, and delete problems.
- Bulk import from a JSON array, for seeding many problems at once.
- Progress report broken down by all 26 DSA patterns, including ones you have not practiced yet.
- Local-only storage with atomic writes, so an interrupted save can never corrupt your data.
- No accounts, no network calls, no telemetry.

## Requirements

- Node.js 18 or later.
- pnpm

## Installation

```bash
git clone
cd kineto
pnpm install
pnpm run build
pnpm start
```

The compiler output lives in `dist/` directory. After editing the source files in `src/` run `pnpm run build` again before `pnpm start` picks up the changes.

## Usage

Running `pnpm start` opens the main menu:

- **Review due problems** — work through today's queue and score each attempt
- **Add a new problem** — log a problem with its title, link, difficulty, pattern, and notes
- **Browse / edit / delete problems** — search your list and update or remove entries
- **Bulk import problems** — paste a JSON array to add many problems at once
- **View progress report** — see how many problems you have logged per pattern, how many are due, and your average performance

## Scoring

Every review is scored from 0 to 5 points.

| Score | Description                                                          |
| ----- | -------------------------------------------------------------------- |
| 0 - 2 | Failed recall. Streak resets, problem is due again tommorrow.        |
| 3     | Solved, but with effort. Short interval before the next review.      |
| 4 - 5 | Solved cleanly. Interval grows, pushing the next review further out. |

## How Scheduling Works

All data lives in a single local file at `data/db.json`. There is no external database and no cloud sync. Writes are atomic, meaning Kineto always writes to a temporary file first and only replaces the real database once the write finishes, so a crash or forced shutdown mid-save cannot leave the file corrupted.

To back up or move your data, copy `data/db.json`. Version-controlling that file is also a reasonable way to keep history across machines.

## Project Structure

```plaintext
src
├── cli               // Interactive menu and terminal output formatting
│   ├── Menu.ts
│   └── Presenter.ts
├── index.ts
├── models            // Problem entity and the SM-2 scheduling engine
│   ├── Engine.ts
│   └── Problem.ts
├── services          // Local JSON storage and queries
│   └── Storage.ts
└── types             // Shared enums and interfaces
    └── index.ts

5 directories, 7 files
```

## Development

| Command           | Description                       |
| ----------------- | --------------------------------- |
| `pnpm run build`  | Compile TypeScript to `dist/`     |
| `pnpm start`      | Run the compiled application      |
| `pnpm run dev`    | Build and run in one step         |
| `pnpm run format` | Format the codebase with Prettier |

## License

This project is licensed under the [MIT License](LICENSE).
