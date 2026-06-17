import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Problem } from "../models/Problem.js";
import { DSAPattern, type IDatabaseSchema, type IPatternStat } from "../types/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DB_PATH = path.join(__dirname, "..", "..", "data", "db.json");

/**
 * Handles reading and writing the local JSON database, plus a few
 * derived queries (due queue, pattern stats, search) used by the CLI.
 */
export class StorageService {
  private dbPath: string;

  constructor(dbPath: string = DEFAULT_DB_PATH) {
    this.dbPath = dbPath;
  }

  /** Loads all problems from disk. Returns an empty list on first run. */
  public async loadAll(): Promise<Problem[]> {
    const raw = await this.readRawSchema();
    return raw.problems.map((p) => new Problem(p));
  }

  /**
   * Persists the full problem list back to disk. Writes to a temp
   * file first, then renames it into place. A rename is atomic on
   * POSIX filesystems, so a crash or kill mid-write can never leave
   * db.json half-written or corrupted — the old file stays intact
   * until the new one is fully ready.
   */
  public async saveAll(problems: Problem[]): Promise<void> {
    const schema: IDatabaseSchema = {
      problems: problems.map((p) => p.toJSON()),
      lastSyncAt: new Date().toISOString(),
    };
    await fs.mkdir(path.dirname(this.dbPath), { recursive: true });
    const tempPath = `${this.dbPath}.tmp-${process.pid}-${Date.now()}`;
    await fs.writeFile(tempPath, JSON.stringify(schema, null, 2), "utf-8");
    await fs.rename(tempPath, this.dbPath);
  }

  /** Returns problems due on or before the given date, most overdue first. */
  public async getDueQueue(todayStr: string): Promise<Problem[]> {
    const all = await this.loadAll();
    return all
      .filter((p) => p.isDue(todayStr))
      .sort((a, b) => (a.metrics.nextReviewDate < b.metrics.nextReviewDate ? -1 : 1));
  }

  /** Finds a single problem by its id, or null if not found. */
  public async findById(id: string): Promise<Problem | null> {
    const all = await this.loadAll();
    return all.find((p) => p.id === id) ?? null;
  }

  /**
   * Returns problems matching an optional title substring (case
   * insensitive) and/or an optional exact pattern, sorted by title.
   * Passing no filters returns everything.
   */
  public async search(filters: { titleQuery?: string; pattern?: string } = {}): Promise<Problem[]> {
    const all = await this.loadAll();
    const titleQuery = filters.titleQuery?.trim().toLowerCase();

    return all
      .filter((p) => {
        const matchesTitle = !titleQuery || p.title.toLowerCase().includes(titleQuery);
        const matchesPattern = !filters.pattern || p.pattern === filters.pattern;
        return matchesTitle && matchesPattern;
      })
      .sort((a, b) => a.title.localeCompare(b.title));
  }

  /** Removes a problem by id. Returns true if a problem was actually removed. */
  public async deleteById(id: string): Promise<boolean> {
    const all = await this.loadAll();
    const next = all.filter((p) => p.id !== id);
    if (next.length === all.length) return false;
    await this.saveAll(next);
    return true;
  }

  /**
   * Builds per-pattern statistics for the analytics report. Every
   * pattern in DSAPattern is included, even with zero problems
   * logged, so gaps in practice coverage are visible.
   */
  public async getPatternStats(): Promise<Map<string, IPatternStat>> {
    const all = await this.loadAll();
    const today = new Date().toISOString().split("T")[0]!;

    const stats = new Map<string, IPatternStat>();
    for (const pattern of Object.values(DSAPattern)) {
      stats.set(pattern, { total: 0, dueCount: 0, avgEaseFactor: 2.5, avgQuality: null });
    }

    const easeSums = new Map<string, number>();
    const qualitySums = new Map<string, { sum: number; count: number }>();

    for (const problem of all) {
      const entry = stats.get(problem.pattern);
      if (!entry) continue; // Defensive: ignore unknown/legacy pattern strings

      entry.total++;
      if (problem.isDue(today)) entry.dueCount++;

      easeSums.set(
        problem.pattern,
        (easeSums.get(problem.pattern) ?? 0) + problem.metrics.easeFactor,
      );

      if (problem.metadata.history.length > 0) {
        const qualityTotal = problem.metadata.history.reduce((sum, h) => sum + h.quality, 0);
        const prior = qualitySums.get(problem.pattern) ?? { sum: 0, count: 0 };
        qualitySums.set(problem.pattern, {
          sum: prior.sum + qualityTotal,
          count: prior.count + problem.metadata.history.length,
        });
      }
    }

    for (const [pattern, entry] of stats.entries()) {
      if (entry.total > 0) {
        entry.avgEaseFactor = easeSums.get(pattern)! / entry.total;
      }
      const q = qualitySums.get(pattern);
      entry.avgQuality = q ? q.sum / q.count : null;
    }

    return stats;
  }

  /** Reads and parses the JSON file, recovering gracefully if it's missing or corrupt. */
  private async readRawSchema(): Promise<IDatabaseSchema> {
    try {
      const content = await fs.readFile(this.dbPath, "utf-8");
      const parsed = JSON.parse(content) as Partial<IDatabaseSchema>;
      return {
        problems: Array.isArray(parsed.problems) ? parsed.problems : [],
        lastSyncAt: parsed.lastSyncAt ?? new Date().toISOString(),
      };
    } catch (error) {
      if (this.isFileNotFound(error)) {
        return { problems: [], lastSyncAt: new Date().toISOString() };
      }
      throw new Error(
        `Could not read the problem database at ${this.dbPath}. It may be corrupted. ` +
          `Original error: ${(error as Error).message}`,
      );
    }
  }

  private isFileNotFound(error: unknown): boolean {
    return (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code: string }).code === "ENOENT"
    );
  }
}
