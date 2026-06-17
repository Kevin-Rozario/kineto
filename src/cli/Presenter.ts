import pc from "picocolors";
import { Problem } from "../models/Problem.js";
import { Difficulty, type IPatternStat } from "../types/index.js";

/**
 * All terminal output formatting lives here: colors, layout, and
 * column alignment. No business logic.
 */
export class CLIPresenter {
  /** Prints one problem as a bordered card. */
  public static renderProblemRow(problem: Problem): void {
    const diffColor = CLIPresenter.getColorByDifficulty(problem.difficulty as Difficulty);
    const easeColor =
      problem.metrics.easeFactor < 1.8
        ? pc.red
        : problem.metrics.easeFactor < 2.3
          ? pc.yellow
          : pc.green;

    console.log(
      pc.gray("\n┌──────────────────────────────────────────────────────────────────────"),
    );
    console.log(`│ ${pc.bold(pc.white(problem.title))} ${pc.gray(`(${problem.id})`)}`);
    console.log(pc.gray("├──────────────────────────────────────────────────────────────────────"));
    console.log(`│ Link:       ${pc.underline(pc.cyan(problem.metadata.url || "Not set"))}`);
    console.log(`│ Pattern:    ${pc.magenta(problem.pattern)}`);
    console.log(`│ Difficulty: ${diffColor(problem.difficulty)}`);
    console.log(
      `│ Progress:   Streak ${pc.cyan(problem.metrics.repetitionStreak)} · ` +
        `Next in ${pc.cyan(problem.metrics.intervalDays + "d")} · ` +
        `Ease ${easeColor(problem.metrics.easeFactor.toFixed(2))}`,
    );
    console.log(`│ Due:        ${pc.yellow(problem.metrics.nextReviewDate)}`);
    if (problem.metadata.notes) {
      console.log(`│ Notes:      ${pc.italic(pc.gray(problem.metadata.notes))}`);
    }
    console.log(
      pc.gray("└──────────────────────────────────────────────────────────────────────\n"),
    );
  }

  /** Prints a simple section header. */
  public static renderHeader(title: string): void {
    const line = "─".repeat(title.length + 4);
    console.log(`\n${pc.cyan(line)}`);
    console.log(`  ${pc.bold(pc.white(title))}`);
    console.log(`${pc.cyan(line)}\n`);
  }

  /**
   * Prints the per-pattern analytics table. Patterns with zero
   * logged problems are shown too, so the user can see which
   * patterns they haven't practiced yet.
   */
  public static renderMetricsSummary(stats: Map<string, IPatternStat>): void {
    if (stats.size === 0) {
      console.log(pc.gray("  No patterns to show.\n"));
      return;
    }

    const padPattern = 32;
    const padTotal = 8;
    const padDue = 8;
    const padEase = 10;
    const padQuality = 12;

    const header =
      "PATTERN".padEnd(padPattern) +
      "SOLVED".padEnd(padTotal) +
      "DUE".padEnd(padDue) +
      "EASE".padEnd(padEase) +
      "AVG SCORE".padEnd(padQuality);
    console.log(pc.bold(pc.underline(pc.white(header))));

    const sorted = [...stats.entries()].sort((a, b) => b[1].total - a[1].total);

    for (const [pattern, entry] of sorted) {
      const patternStr = pc.gray(pattern.padEnd(padPattern));
      const totalStr = pc.cyan(String(entry.total).padEnd(padTotal));
      const dueStr = (entry.dueCount > 0 ? pc.yellow : pc.gray)(
        String(entry.dueCount).padEnd(padDue),
      );

      let easeFormatter = pc.green;
      if (entry.total === 0) easeFormatter = pc.gray;
      else if (entry.avgEaseFactor < 1.8) easeFormatter = pc.red;
      else if (entry.avgEaseFactor < 2.3) easeFormatter = pc.yellow;
      const easeStr = easeFormatter(entry.avgEaseFactor.toFixed(2).padEnd(padEase));

      const qualityStr =
        entry.avgQuality === null
          ? pc.gray("—".padEnd(padQuality))
          : pc.cyan(entry.avgQuality.toFixed(1).padEnd(padQuality));

      console.log(`${patternStr}${totalStr}${dueStr}${easeStr}${qualityStr}`);
    }

    const untouched = sorted.filter(([, entry]) => entry.total === 0).length;
    if (untouched > 0) {
      console.log(pc.gray(`\n  ${untouched} pattern(s) have no problems logged yet.`));
    }
    console.log();
  }

  public static getColorByDifficulty(difficulty: Difficulty): (text: string) => string {
    switch (difficulty) {
      case Difficulty.EASY:
        return pc.green;
      case Difficulty.MEDIUM:
        return pc.yellow;
      case Difficulty.HARD:
        return pc.red;
      default:
        return pc.white;
    }
  }
}
