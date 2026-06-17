export enum Difficulty {
  EASY = "Easy",
  MEDIUM = "Medium",
  HARD = "Hard",
}

export enum DSAPattern {
  SLIDING_WINDOW = "Sliding Window",
  TWO_POINTERS = "Two Pointers",
  FAST_SLOW_POINTERS = "Fast & Slow Pointers",
  PREFIX_SUM = "Prefix Sum",
  HASHING = "Hashing / HashMap",
  MERGE_INTERVALS = "Intervals",
  CYCLIC_SORT = "Cyclic Sort",
  LINKED_LIST = "Linked List",
  IN_PLACE_LINKED_LIST_REVERSAL = "In-place Linked List Reversal",
  STACK = "Stack",
  MONOTONIC_STACK = "Monotonic Stack / Queue",
  MODIFIED_BINARY_SEARCH = "Binary Search",
  TREE_BFS = "Tree Breadth-First Search",
  TREE_DFS = "Tree Depth-First Search",
  GRAPH_TRAVERSAL = "Graph Traversal",
  TOPOLOGICAL_SORT = "Topological Sort",
  UNION_FIND = "Union-Find (Disjoint Set)",
  ADVANCED_GRAPHS = "Advanced Graphs",
  BACKTRACKING = "Backtracking",
  ONE_D_DP = "1-D Dynamic Programming",
  TWO_D_DP = "2-D Dynamic Programming",
  GREEDY = "Greedy",
  HEAP_PRIORITY_QUEUE = "Heap / Priority Queue",
  TRIE = "Trie / Prefix Tree",
  BIT_MANIPULATION = "Bitwise Manipulation",
  MATH_GEOMETRY = "Math & Geometry",
}

/**
 * SM-2 quality scores. Anything below HARD (3) is treated as a failed
 * recall and resets the repetition streak.
 */
export enum QualityScore {
  TOTAL_BLACKOUT = 0, // No recollection at all, could not even start
  BLACKOUT = 1, // Recognized the problem but produced nothing usable
  INCORRECT = 2, // Wrong solution, pattern only clicked after seeing the answer
  HARD = 3, // Correct, but slow or needed hints
  GOOD = 4, // Correct with minor hesitation
  EXCELLENT = 5, // Correct, fast, optimal complexity
}

export interface IReviewMetrics {
  repetitionStreak: number; // Consecutive successful reviews (score >= 3)
  intervalDays: number; // Days to wait before the next review
  easeFactor: number; // SM-2 multiplier, starts at 2.5
  nextReviewDate: string; // ISO date string: YYYY-MM-DD
  lastReviewedAt: string | null; // ISO timestamp of the last attempt
}

export interface IAttemptHistory {
  date: string;
  quality: QualityScore;
  timeSpentSeconds: number;
}

export interface IProblemMetadata {
  url: string;
  notes: string; // Free-form hints written by the user
  createdAt: string; // Timestamp when the problem was registered
  timeSpentSeconds: number; // Running average solve time, in seconds
  history: IAttemptHistory[]; // Full record of past attempts
}

export interface IProblem {
  id: string; // Unique identifier, e.g. "lc-121"
  title: string;
  difficulty: `${Difficulty}`;
  pattern: `${DSAPattern}`;
  metrics: IReviewMetrics;
  metadata: IProblemMetadata;
}

export interface IDatabaseSchema {
  problems: IProblem[];
  lastSyncAt: string;
}

/** Aggregated stats for a single pattern, used in the analytics report. */
export interface IPatternStat {
  total: number;
  dueCount: number;
  avgEaseFactor: number;
  avgQuality: number | null; // null when there is no attempt history yet
}
