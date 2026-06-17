import {
  Difficulty,
  DSAPattern,
  type IProblem,
  type IProblemMetadata,
  type IReviewMetrics,
} from "../types/index.js";

/**
 * A single DSA problem with its spaced-repetition state and history.
 */
export class Problem implements IProblem {
  public id: string;
  public title: string;
  public difficulty: `${Difficulty}`;
  public pattern: `${DSAPattern}`;
  public metrics: IReviewMetrics;
  public metadata: IProblemMetadata;

  constructor(data: Partial<IProblem>) {
    this.id = data.id ?? `lc-${Date.now()}`;
    this.title = data.title ?? "Untitled Problem";
    this.difficulty = data.difficulty ?? Difficulty.MEDIUM;
    this.pattern = data.pattern ?? DSAPattern.SLIDING_WINDOW;

    this.metrics = data.metrics ?? Problem.defaultMetrics();

    const partialMeta = data.metadata;
    this.metadata = {
      url: partialMeta?.url ?? "",
      notes: partialMeta?.notes ?? "",
      createdAt: partialMeta?.createdAt ?? new Date().toISOString(),
      timeSpentSeconds: partialMeta?.timeSpentSeconds ?? 0,
      history: partialMeta?.history ?? [],
    };
  }

  public static defaultMetrics(): IReviewMetrics {
    return {
      repetitionStreak: 0,
      intervalDays: 0,
      easeFactor: 2.5,
      nextReviewDate: new Date().toISOString().split("T")[0]!,
      lastReviewedAt: null,
    };
  }

  /** Replaces the scheduling metrics after an SM-2 calculation. */
  public updateMetrics(newMetrics: IReviewMetrics): void {
    this.metrics = { ...newMetrics };
  }

  /** Overwrites the study notes / hints for this problem. */
  public updateNotes(newNotes: string): void {
    this.metadata.notes = newNotes;
  }

  /**
   * Folds a new attempt's time into a running average rather than
   * overwriting it, so the figure reflects overall solve speed and
   * not just the most recent run.
   */
  public addTimeSpent(seconds: number): void {
    const attemptsSoFar = this.metadata.history.length;
    if (attemptsSoFar === 0) {
      this.metadata.timeSpentSeconds = seconds;
      return;
    }
    const currentTotal = this.metadata.timeSpentSeconds * attemptsSoFar;
    this.metadata.timeSpentSeconds = (currentTotal + seconds) / (attemptsSoFar + 1);
  }

  /**
   * True if this problem's next review date is today or earlier.
   * Both sides are plain YYYY-MM-DD strings, so lexicographic
   * comparison is equivalent to chronological comparison.
   */
  public isDue(todayStr: string): boolean {
    return this.metrics.nextReviewDate <= todayStr;
  }

  /** Plain-object snapshot matching the database schema. */
  public toJSON(): IProblem {
    return {
      id: this.id,
      title: this.title,
      difficulty: this.difficulty,
      pattern: this.pattern,
      metrics: { ...this.metrics },
      metadata: {
        ...this.metadata,
        history: this.metadata.history.map((entry) => ({ ...entry })),
      },
    };
  }
}
