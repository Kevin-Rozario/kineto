import { type IReviewMetrics, QualityScore } from "../types/index.js";

/**
 * Pure implementation of the SuperMemo-2 (SM-2) spaced repetition
 * algorithm. Stateless: takes the current metrics and a quality
 * score, returns the next metrics.
 */
export class SM2Engine {
  private static readonly MIN_EASE_FACTOR = 1.3;
  // Caps runaway intervals so a problem never gets scheduled absurdly
  // far into the future (about 1 year).
  private static readonly MAX_INTERVAL_DAYS = 365;

  public static calculate(current: IReviewMetrics, score: QualityScore): IReviewMetrics {
    if (score < QualityScore.TOTAL_BLACKOUT || score > QualityScore.EXCELLENT) {
      throw new RangeError(`Quality score must be between 0 and 5, received ${score}.`);
    }

    let repetitionStreak = current.repetitionStreak;
    let intervalDays = current.intervalDays;
    let easeFactor = current.easeFactor;

    if (score < QualityScore.HARD) {
      // Failed recall: restart the spacing progression.
      repetitionStreak = 0;
      intervalDays = 1;
    } else {
      if (repetitionStreak === 0) {
        intervalDays = 1;
      } else if (repetitionStreak === 1) {
        intervalDays = 6;
      } else {
        intervalDays = Math.round(intervalDays * easeFactor);
      }
      repetitionStreak++;
    }

    // Standard SM-2 ease factor adjustment.
    easeFactor = easeFactor + (0.1 - (5 - score) * (0.08 + (5 - score) * 0.02));
    easeFactor = Math.max(easeFactor, SM2Engine.MIN_EASE_FACTOR);
    intervalDays = Math.min(intervalDays, SM2Engine.MAX_INTERVAL_DAYS);

    const now = new Date();
    const nextDate = new Date(now);
    nextDate.setDate(now.getDate() + intervalDays);

    return {
      repetitionStreak,
      intervalDays,
      easeFactor,
      nextReviewDate: nextDate.toISOString().split("T")[0]!,
      lastReviewedAt: now.toISOString(),
    };
  }
}
