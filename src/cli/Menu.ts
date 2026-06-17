import { intro, select, text, confirm, note, outro, isCancel } from "@clack/prompts";
import pc from "picocolors";
import { StorageService } from "../services/Storage.js";
import { Problem } from "../models/Problem.js";
import { SM2Engine } from "../models/Engine.js";
import { CLIPresenter } from "./Presenter.js";
import { Difficulty, DSAPattern, QualityScore } from "../types/index.js";

type MainMenuChoice = "review" | "add" | "browse" | "import" | "analytics" | "exit";

/**
 * Drives the terminal app: the main menu loop and the core flows
 * (review, add, browse/edit/delete, bulk import, analytics).
 */
export class CLIManager {
  private storage: StorageService;

  constructor(storage: StorageService) {
    this.storage = storage;
  }

  public async run(): Promise<void> {
    console.clear();
    intro(pc.cyan(pc.bold("KINETO — DSA Spaced Repetition Tracker")));

    let active = true;
    while (active) {
      console.clear();
      const choice = await this.promptMainMenu();
      if (choice === null) {
        active = false;
        continue;
      }

      try {
        switch (choice) {
          case "review":
            await this.executeReviewRoutine();
            break;
          case "add":
            await this.executeCreationRoutine();
            break;
          case "browse":
            await this.executeBrowseRoutine();
            break;
          case "import":
            await this.executeBulkImportRoutine();
            break;
          case "analytics":
            await this.viewAnalyticsReport();
            break;
          case "exit":
            active = false;
            break;
        }
      } catch (error) {
        note(pc.red((error as Error).message), "Error");
      }
    }

    outro(pc.cyan("See you next session."));
  }

  private async promptMainMenu(): Promise<MainMenuChoice | null> {
    const selection = await select({
      message: "What would you like to do?",
      options: [
        { value: "review", label: "Review due problems" },
        { value: "add", label: "Add a new problem" },
        { value: "browse", label: "Browse / edit / delete problems" },
        { value: "import", label: "Bulk import problems" },
        { value: "analytics", label: "View progress report" },
        { value: "exit", label: "Quit" },
      ],
    });
    if (isCancel(selection) || selection === "exit") return null;
    return selection as MainMenuChoice;
  }

  /** Walks through every due problem and records a review score for each. */
  private async executeReviewRoutine(): Promise<void> {
    const todayStr = new Date().toISOString().split("T")[0]!;
    const queue = await this.storage.getDueQueue(todayStr);

    if (queue.length === 0) {
      note("Nothing is due today. Come back later.", "All clear");
      return;
    }

    note(`${queue.length} problem(s) due for review.`, "Review queue");

    const allProblems = await this.storage.loadAll();
    const allById = new Map(allProblems.map((p) => [p.id, p]));
    let reviewedCount = 0;

    for (const problem of queue) {
      CLIPresenter.renderProblemRow(problem);

      const action = await select({
        message: "What now?",
        options: [
          { value: "solve", label: "I attempted this — record the result" },
          { value: "skip", label: "Skip for now" },
          { value: "stop", label: "Stop reviewing" },
        ],
      });

      if (isCancel(action) || action === "stop") break;
      if (action === "skip") continue;

      const recorded = await this.captureReviewScore(problem);
      if (recorded === null) continue; // User backed out without confirming

      const target = allById.get(problem.id);
      if (!target) continue; // Should not happen, but guard anyway

      target.updateMetrics(recorded.metrics);
      target.addTimeSpent(recorded.seconds);
      target.metadata.history.push({
        date: todayStr,
        quality: recorded.score,
        timeSpentSeconds: recorded.seconds,
      });
      reviewedCount++;
    }

    if (reviewedCount > 0) {
      await this.storage.saveAll(allProblems);
      note(`Saved ${reviewedCount} review(s).`, "Done");
    } else {
      note("No reviews were recorded.", "Done");
    }
  }

  /**
   * Asks for a score and time, shows what will be recorded, and lets
   * the user redo the entry if they made a mistake before it's
   * committed. Returns null if the user backs out entirely.
   */
  private async captureReviewScore(problem: Problem): Promise<{
    score: QualityScore;
    seconds: number;
    metrics: ReturnType<typeof SM2Engine.calculate>;
  } | null> {
    while (true) {
      const scoreInput = await select({
        message: "How did it go? (0 = no idea, 5 = perfect)",
        options: [
          { value: "0", label: "0 — Total blank, couldn't start" },
          { value: "1", label: "1 — Recognized it, but got nowhere" },
          { value: "2", label: "2 — Wrong answer, understood it after seeing the solution" },
          { value: "3", label: "3 — Solved it, but needed hints or struggled" },
          { value: "4", label: "4 — Solved it well, small hesitation" },
          { value: "5", label: "5 — Solved it fast and cleanly" },
        ],
      });
      if (isCancel(scoreInput)) return null;
      const score = Number(scoreInput) as QualityScore;

      const timeInput = await text({
        message: "How long did it take (seconds)?",
        placeholder: "600",
        validate: (val) => {
          const num = Number(val);
          if (val === undefined || val.trim() === "" || isNaN(num) || num <= 0) {
            return "Enter a positive number.";
          }
          return undefined;
        },
      });
      if (isCancel(timeInput)) return null;
      const seconds = Number(timeInput);

      const nextMetrics = SM2Engine.calculate(problem.metrics, score);
      note(
        `Score: ${score}/5\n` +
          `Time: ${seconds}s\n` +
          `Next review: ${nextMetrics.nextReviewDate} (in ${nextMetrics.intervalDays}d)`,
        "About to save",
      );

      const confirmed = await confirm({ message: "Save this?" });
      if (isCancel(confirmed)) return null;
      if (confirmed) {
        return { score, seconds, metrics: nextMetrics };
      }
      // Not confirmed: loop back and let the user re-enter the score and time.
    }
  }

  /** Collects details for a new problem and appends it to storage. */
  private async executeCreationRoutine(): Promise<void> {
    const title = await text({
      message: "Problem name:",
      validate: (val) => (!val || val.trim().length === 0 ? "Name can't be empty." : undefined),
    });
    if (isCancel(title)) return;

    const url = await text({ message: "Link (optional):" });
    if (isCancel(url)) return;

    const diffInput = await select({
      message: "Difficulty:",
      options: [
        { value: Difficulty.EASY, label: "Easy" },
        { value: Difficulty.MEDIUM, label: "Medium" },
        { value: Difficulty.HARD, label: "Hard" },
      ],
    });
    if (isCancel(diffInput)) return;

    const patternInput = await select({
      message: "Pattern:",
      options: Object.values(DSAPattern).map((p) => ({ value: p as string, label: p as string })),
    });
    if (isCancel(patternInput)) return;

    const notes = await text({ message: "Notes or hints (optional):" });
    if (isCancel(notes)) return;

    const allProblems = await this.storage.loadAll();
    const freshProblem = new Problem({
      title: String(title).trim(),
      difficulty: diffInput as Difficulty,
      pattern: patternInput as DSAPattern,
      metadata: {
        url: String(url).trim(),
        notes: String(notes).trim(),
        createdAt: new Date().toISOString(),
        timeSpentSeconds: 0,
        history: [],
      },
    });

    allProblems.push(freshProblem);
    await this.storage.saveAll(allProblems);
    note(`Added "${freshProblem.title}" (${freshProblem.id}).`, "Saved");
  }

  /** Lets the user search/filter problems, then view, edit, or delete one. */
  private async executeBrowseRoutine(): Promise<void> {
    const filterChoice = await select({
      message: "Filter by:",
      options: [
        { value: "all", label: "Show everything" },
        { value: "title", label: "Search by title" },
        { value: "pattern", label: "Filter by pattern" },
      ],
    });
    if (isCancel(filterChoice)) return;

    let titleQuery: string | undefined;
    let patternFilter: string | undefined;

    if (filterChoice === "title") {
      const q = await text({ message: "Type part of the title:" });
      if (isCancel(q)) return;
      titleQuery = String(q);
    } else if (filterChoice === "pattern") {
      const p = await select({
        message: "Pattern:",
        options: Object.values(DSAPattern).map((p) => ({ value: p as string, label: p as string })),
      });
      if (isCancel(p)) return;
      patternFilter = String(p);
    }

    const results = await this.storage.search({ titleQuery, pattern: patternFilter });
    if (results.length === 0) {
      note("No problems matched.", "Empty");
      return;
    }

    const picked = await select({
      message: `${results.length} match(es). Pick one to view:`,
      options: [
        ...results.map((p) => ({
          value: p.id,
          label: `${p.title} — ${p.pattern} (${p.difficulty})`,
        })),
        { value: "__back__", label: "Back to menu" },
      ],
    });
    if (isCancel(picked) || picked === "__back__") return;

    await this.viewEditDeleteLoop(String(picked));
  }

  /** Shows one problem's full detail and offers edit/delete actions until the user backs out. */
  private async viewEditDeleteLoop(problemId: string): Promise<void> {
    let viewing = true;
    while (viewing) {
      const problem = await this.storage.findById(problemId);
      if (!problem) {
        note("That problem no longer exists.", "Not found");
        return;
      }
      CLIPresenter.renderProblemRow(problem);

      const action = await select({
        message: "What would you like to do?",
        options: [
          { value: "edit", label: "Edit this problem" },
          { value: "delete", label: "Delete this problem" },
          { value: "back", label: "Back" },
        ],
      });
      if (isCancel(action) || action === "back") {
        viewing = false;
        continue;
      }
      if (action === "edit") {
        await this.editProblem(problem);
      } else if (action === "delete") {
        const confirmed = await confirm({
          message: `Delete "${problem.title}" permanently? This can't be undone.`,
        });
        if (!isCancel(confirmed) && confirmed) {
          await this.storage.deleteById(problem.id);
          note(`Deleted "${problem.title}".`, "Deleted");
          viewing = false;
        }
      }
    }
  }

  /** Lets the user pick a single field to update on an existing problem. */
  private async editProblem(problem: Problem): Promise<void> {
    const field = await select({
      message: "Edit which field?",
      options: [
        { value: "title", label: "Title" },
        { value: "url", label: "Link" },
        { value: "difficulty", label: "Difficulty" },
        { value: "pattern", label: "Pattern" },
        { value: "notes", label: "Notes" },
        { value: "cancel", label: "Cancel" },
      ],
    });
    if (isCancel(field) || field === "cancel") return;

    const allProblems = await this.storage.loadAll();
    const target = allProblems.find((p) => p.id === problem.id);
    if (!target) {
      note("That problem no longer exists.", "Not found");
      return;
    }

    if (field === "title") {
      const value = await text({
        message: "New title:",
        initialValue: target.title,
        validate: (val) => (!val || val.trim().length === 0 ? "Title can't be empty." : undefined),
      });
      if (isCancel(value)) return;
      target.title = String(value).trim();
    } else if (field === "url") {
      const value = await text({ message: "New link:", initialValue: target.metadata.url });
      if (isCancel(value)) return;
      target.metadata.url = String(value).trim();
    } else if (field === "difficulty") {
      const value = await select({
        message: "New difficulty:",
        options: [
          { value: Difficulty.EASY, label: "Easy" },
          { value: Difficulty.MEDIUM, label: "Medium" },
          { value: Difficulty.HARD, label: "Hard" },
        ],
      });
      if (isCancel(value)) return;
      target.difficulty = value as Difficulty;
    } else if (field === "pattern") {
      const value = await select({
        message: "New pattern:",
        options: Object.values(DSAPattern).map((p) => ({ value: p as string, label: p as string })),
      });
      if (isCancel(value)) return;
      target.pattern = value as DSAPattern;
    } else if (field === "notes") {
      const value = await text({ message: "New notes:", initialValue: target.metadata.notes });
      if (isCancel(value)) return;
      target.updateNotes(String(value).trim());
    }

    await this.storage.saveAll(allProblems);
    note("Updated.", "Saved");
  }

  /**
   * Imports many problems at once from a JSON array, so a large list
   * (e.g. all of NeetCode 150) doesn't require typing each one
   * through five separate interactive prompts.
   */
  private async executeBulkImportRoutine(): Promise<void> {
    note(
      "Paste a JSON array of problems, then press Enter twice.\n" +
        "Each item needs: title, difficulty, pattern. url and notes are optional.\n" +
        'Example: [{"title":"Two Sum","difficulty":"Easy","pattern":"Hashing / HashMap","url":"https://leetcode.com/problems/two-sum/"}]',
      "Bulk import",
    );

    const raw = await text({ message: "JSON array:" });
    if (isCancel(raw)) return;

    let parsed: unknown;
    try {
      parsed = JSON.parse(String(raw));
    } catch {
      note("That wasn't valid JSON. Nothing was imported.", "Error");
      return;
    }

    if (!Array.isArray(parsed)) {
      note("Expected a JSON array of problems. Nothing was imported.", "Error");
      return;
    }

    const validDifficulties = new Set<string>(Object.values(Difficulty));
    const validPatterns = new Set<string>(Object.values(DSAPattern));

    const accepted: Problem[] = [];
    const rejected: string[] = [];

    parsed.forEach((item, index) => {
      if (typeof item !== "object" || item === null) {
        rejected.push(`Item ${index + 1}: not an object.`);
        return;
      }
      const obj = item as Record<string, unknown>;
      const title = typeof obj.title === "string" ? obj.title.trim() : "";
      const difficulty = typeof obj.difficulty === "string" ? obj.difficulty : "";
      const pattern = typeof obj.pattern === "string" ? obj.pattern : "";

      if (!title) {
        rejected.push(`Item ${index + 1}: missing or empty title.`);
        return;
      }
      if (!validDifficulties.has(difficulty)) {
        rejected.push(`Item ${index + 1} ("${title}"): difficulty "${difficulty}" is not valid.`);
        return;
      }
      if (!validPatterns.has(pattern)) {
        rejected.push(`Item ${index + 1} ("${title}"): pattern "${pattern}" is not valid.`);
        return;
      }

      accepted.push(
        new Problem({
          title,
          difficulty: difficulty as Difficulty,
          pattern: pattern as DSAPattern,
          metadata: {
            url: typeof obj.url === "string" ? obj.url.trim() : "",
            notes: typeof obj.notes === "string" ? obj.notes.trim() : "",
            createdAt: new Date().toISOString(),
            timeSpentSeconds: 0,
            history: [],
          },
        }),
      );
    });

    if (accepted.length > 0) {
      const allProblems = await this.storage.loadAll();
      await this.storage.saveAll([...allProblems, ...accepted]);
    }

    const summaryLines = [`Imported ${accepted.length} problem(s).`];
    if (rejected.length > 0) {
      summaryLines.push(`Skipped ${rejected.length}:`);
      summaryLines.push(...rejected.slice(0, 10).map((r) => `  - ${r}`));
      if (rejected.length > 10) summaryLines.push(`  ...and ${rejected.length - 10} more.`);
    }
    note(summaryLines.join("\n"), accepted.length > 0 ? "Import complete" : "Nothing imported");
  }

  /** Shows the per-pattern stats table. */
  private async viewAnalyticsReport(): Promise<void> {
    CLIPresenter.renderHeader("Progress Report");
    const stats = await this.storage.getPatternStats();
    CLIPresenter.renderMetricsSummary(stats);
    await confirm({ message: "Back to menu?" });
  }
}
