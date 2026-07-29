import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { ulid } from "ulid";

/**
 * Every table uses a ULID text primary key, not an autoincrement integer —
 * see docs/ARCHITECTURE.md ("Data model") for why. Session tokens are a
 * separate high-entropy value, never derived from a row's ULID.
 */
const id = () => text("id").primaryKey().$defaultFn(() => ulid());
const ts = (name: string) => integer(name, { mode: "timestamp_ms" as const });
const now = () => sql`(unixepoch('now') * 1000)`;

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

export const users = sqliteTable(
  "users",
  {
    id: id(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    name: text("name"),
    deletedAt: ts("deleted_at"),
    createdAt: ts("created_at").notNull().default(now()),
  },
  (table) => [uniqueIndex("users_email_idx").on(table.email)],
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: ts("expires_at").notNull(),
    createdAt: ts("created_at").notNull().default(now()),
  },
  (table) => [
    uniqueIndex("sessions_token_hash_idx").on(table.tokenHash),
    index("sessions_user_id_idx").on(table.userId),
    index("sessions_expires_at_idx").on(table.expiresAt),
  ],
);

export const userProfiles = sqliteTable("user_profiles", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  goalTitle: text("goal_title").notNull(),
  goalCategory: text("goal_category", {
    enum: ["career", "fitness", "creative", "academic", "language", "other"],
  }).notNull(),
  goalDescription: text("goal_description"),
  programLengthDays: integer("program_length_days").notNull().default(180),
  currentLevel: text("current_level"),
  dailyTimeBudgetMinutes: integer("daily_time_budget_minutes"),
  generatedUpToDay: integer("generated_up_to_day").notNull().default(0),
  createdAt: ts("created_at").notNull().default(now()),
});

export const onboardingResponses = sqliteTable(
  "onboarding_responses",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    question: text("question").notNull(),
    answerRaw: text("answer_raw", { length: 4000 }).notNull(),
    aiFlag: text("ai_flag", {
      enum: ["genuine", "low_effort", "needs_followup", "contradictory"],
    }),
    createdAt: ts("created_at").notNull().default(now()),
  },
  (table) => [index("onboarding_responses_user_id_idx").on(table.userId)],
);

// ---------------------------------------------------------------------------
// Curriculum / daily loop
// ---------------------------------------------------------------------------

export const curriculumTasks = sqliteTable(
  "curriculum_tasks",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    dayNumber: integer("day_number").notNull(),
    sortOrder: integer("sort_order").notNull(),
    monthNumber: integer("month_number").notNull(),
    weekNumber: integer("week_number").notNull(),
    category: text("category", {
      enum: ["morning", "health", "learning", "office", "exercise", "build", "read", "journal", "sleep"],
    }).notNull(),
    title: text("title").notNull(),
    description: text("description"),
    estimatedMinutes: integer("estimated_minutes"),
    resourceUrl: text("resource_url"),
    taskType: text("task_type", { enum: ["action", "mcq", "reflection"] }).notNull().default("action"),
    generatedByAi: integer("generated_by_ai", { mode: "boolean" }).notNull().default(true),
    createdAt: ts("created_at").notNull().default(now()),
  },
  (table) => [
    uniqueIndex("curriculum_tasks_user_day_sort_idx").on(table.userId, table.dayNumber, table.sortOrder),
    index("curriculum_tasks_user_month_week_day_idx").on(
      table.userId,
      table.monthNumber,
      table.weekNumber,
      table.dayNumber,
    ),
  ],
);

export const dailyTaskCompletions = sqliteTable(
  "daily_task_completions",
  {
    id: id(),
    curriculumTaskId: text("curriculum_task_id")
      .notNull()
      .references(() => curriculumTasks.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    dayNumber: integer("day_number").notNull(),
    completedAt: ts("completed_at").notNull().default(now()),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("daily_task_completions_task_idx").on(table.curriculumTaskId),
    index("daily_task_completions_user_day_completed_idx").on(table.userId, table.dayNumber, table.completedAt),
  ],
);

// ---------------------------------------------------------------------------
// AI-graded task types
// ---------------------------------------------------------------------------

export const mcqItems = sqliteTable(
  "mcq_items",
  {
    id: id(),
    curriculumTaskId: text("curriculum_task_id")
      .notNull()
      .references(() => curriculumTasks.id, { onDelete: "cascade" }),
    question: text("question").notNull(),
    optionsJson: text("options_json", { mode: "json" }).$type<string[]>().notNull(),
    correctIndex: integer("correct_index").notNull(),
    explanation: text("explanation"),
  },
  (table) => [uniqueIndex("mcq_items_task_idx").on(table.curriculumTaskId)],
);

export const mcqAttempts = sqliteTable(
  "mcq_attempts",
  {
    id: id(),
    curriculumTaskId: text("curriculum_task_id")
      .notNull()
      .references(() => curriculumTasks.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    selectedIndex: integer("selected_index").notNull(),
    isCorrect: integer("is_correct", { mode: "boolean" }).notNull(),
    attemptedAt: ts("attempted_at").notNull().default(now()),
  },
  (table) => [index("mcq_attempts_user_task_idx").on(table.userId, table.curriculumTaskId)],
);

export const reflections = sqliteTable(
  "reflections",
  {
    id: id(),
    curriculumTaskId: text("curriculum_task_id")
      .notNull()
      .references(() => curriculumTasks.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    responseText: text("response_text", { length: 4000 }).notNull(),
    aiFeedback: text("ai_feedback"),
    aiScore: integer("ai_score"),
    createdAt: ts("created_at").notNull().default(now()),
  },
  (table) => [uniqueIndex("reflections_task_idx").on(table.curriculumTaskId)],
);

// ---------------------------------------------------------------------------
// Daily analysis + plan generation
// ---------------------------------------------------------------------------

export const dailyAiAnalysis = sqliteTable(
  "daily_ai_analysis",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    dayNumber: integer("day_number").notNull(),
    summary: text("summary").notNull(),
    sentiment: text("sentiment"),
    suggestedAdjustments: text("suggested_adjustments", { mode: "json" }).$type<string[]>(),
    createdAt: ts("created_at").notNull().default(now()),
  },
  (table) => [
    uniqueIndex("daily_ai_analysis_user_day_idx").on(table.userId, table.dayNumber),
    index("daily_ai_analysis_user_day_desc_idx").on(table.userId, table.dayNumber),
  ],
);

export const planGenerationBatches = sqliteTable(
  "plan_generation_batches",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    fromDay: integer("from_day").notNull(),
    toDay: integer("to_day").notNull(),
    status: text("status", { enum: ["pending", "generating", "complete", "failed"] })
      .notNull()
      .default("pending"),
    errorMessage: text("error_message"),
    createdAt: ts("created_at").notNull().default(now()),
  },
  (table) => [
    // Partial unique index: at most one in-flight batch per user. Verify this
    // WHERE clause is actually emitted by the pinned drizzle-kit version
    // before relying on it alone — keep the app-level check-then-insert guard
    // in lib/curriculum/generate.ts regardless (see docs/ARCHITECTURE.md).
    uniqueIndex("plan_generation_batches_inflight_idx")
      .on(table.userId)
      .where(sql`${table.status} in ('pending','generating')`),
    index("plan_generation_batches_user_range_idx").on(table.userId, table.fromDay, table.toDay),
  ],
);

// ---------------------------------------------------------------------------
// Modules
// ---------------------------------------------------------------------------

export const healthLogs = sqliteTable(
  "health_logs",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    logDate: text("log_date").notNull(), // YYYY-MM-DD
    weightKg: real("weight_kg"),
    waterLiters: real("water_liters"),
    caloriesIn: integer("calories_in"),
    steps: integer("steps"),
    workoutType: text("workout_type"),
    workoutMinutes: integer("workout_minutes"),
    sleepHours: real("sleep_hours"),
    mood: integer("mood"),
    energy: integer("energy"),
    notes: text("notes"),
    createdAt: ts("created_at").notNull().default(now()),
    updatedAt: ts("updated_at").notNull().default(now()),
  },
  (table) => [uniqueIndex("health_logs_user_date_idx").on(table.userId, table.logDate)],
);

export const careerItems = sqliteTable(
  "career_items",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    category: text("category", {
      enum: ["resume", "portfolio", "linkedin", "github", "project", "interview", "networking", "brand"],
    }).notNull(),
    title: text("title").notNull(),
    status: text("status", { enum: ["not_started", "in_progress", "done"] })
      .notNull()
      .default("not_started"),
    dueDate: text("due_date"),
    completedAt: ts("completed_at"),
    url: text("url"),
    notes: text("notes"),
    createdAt: ts("created_at").notNull().default(now()),
  },
  (table) => [
    index("career_items_user_status_idx").on(table.userId, table.status),
    index("career_items_user_due_idx").on(table.userId, table.dueDate),
  ],
);

export const books = sqliteTable(
  "books",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    author: text("author"),
    type: text("type", { enum: ["book", "article", "paper"] }).notNull().default("book"),
    status: text("status", { enum: ["to_read", "reading", "done"] }).notNull().default("to_read"),
    totalPages: integer("total_pages"),
    currentPage: integer("current_page").notNull().default(0),
    startedAt: ts("started_at"),
    finishedAt: ts("finished_at"),
    rating: integer("rating"),
    url: text("url"),
    createdAt: ts("created_at").notNull().default(now()),
  },
  (table) => [index("books_user_status_idx").on(table.userId, table.status)],
);

export const readingNotes = sqliteTable(
  "reading_notes",
  {
    id: id(),
    bookId: text("book_id").notNull().references(() => books.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    note: text("note").notNull(),
    page: integer("page"),
    isHighlight: integer("is_highlight", { mode: "boolean" }).notNull().default(false),
    createdAt: ts("created_at").notNull().default(now()),
  },
  (table) => [index("reading_notes_book_idx").on(table.bookId), index("reading_notes_user_idx").on(table.userId)],
);

export const deepWorkSessions = sqliteTable(
  "deep_work_sessions",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    sessionDate: text("session_date").notNull(),
    startTime: ts("start_time").notNull(),
    endTime: ts("end_time"),
    plannedMinutes: integer("planned_minutes").notNull().default(25),
    actualMinutes: integer("actual_minutes"),
    taskLabel: text("task_label"),
    curriculumTaskId: text("curriculum_task_id").references(() => curriculumTasks.id, { onDelete: "set null" }),
    interruptions: integer("interruptions").notNull().default(0),
    focusScore: integer("focus_score"),
    notes: text("notes"),
    createdAt: ts("created_at").notNull().default(now()),
  },
  (table) => [index("deep_work_sessions_user_date_idx").on(table.userId, table.sessionDate)],
);

export const journalEntries = sqliteTable(
  "journal_entries",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    entryDate: text("entry_date").notNull(),
    type: text("type", { enum: ["morning", "evening"] }).notNull(),
    content: text("content", { length: 4000 }).notNull(),
    mood: integer("mood"),
    gratitude: text("gratitude"),
    createdAt: ts("created_at").notNull().default(now()),
    updatedAt: ts("updated_at").notNull().default(now()),
  },
  (table) => [uniqueIndex("journal_entries_user_date_type_idx").on(table.userId, table.entryDate, table.type)],
);

export const weeklyReviews = sqliteTable(
  "weekly_reviews",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    weekNumber: integer("week_number").notNull(),
    weekStartDate: text("week_start_date").notNull(),
    wins: text("wins"),
    failures: text("failures"),
    lessons: text("lessons"),
    habitsReview: text("habits_review"),
    goalsNextWeek: text("goals_next_week"),
    createdAt: ts("created_at").notNull().default(now()),
  },
  (table) => [uniqueIndex("weekly_reviews_user_week_idx").on(table.userId, table.weekNumber)],
);

export const monthlyReviews = sqliteTable(
  "monthly_reviews",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    monthNumber: integer("month_number").notNull(),
    weightKg: real("weight_kg"),
    knowledgeSummary: text("knowledge_summary"),
    income: real("income"),
    projectsShipped: text("projects_shipped"),
    booksCompleted: integer("books_completed"),
    confidenceScore: integer("confidence_score"),
    reflection: text("reflection"),
    createdAt: ts("created_at").notNull().default(now()),
  },
  (table) => [uniqueIndex("monthly_reviews_user_month_idx").on(table.userId, table.monthNumber)],
);

/**
 * sourceId is a polymorphic reference (varies by sourceType) — no real FK is
 * possible in SQLite for this. Enforced only in application code. Do not
 * "fix" this into a literal FK later; see docs/ARCHITECTURE.md.
 */
export const xpEvents = sqliteTable(
  "xp_events",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    eventDate: text("event_date").notNull(),
    sourceType: text("source_type", {
      enum: ["task", "mcq", "reflection", "health", "deep_work", "journal", "review"],
    }).notNull(),
    sourceId: text("source_id").notNull(),
    xpAmount: integer("xp_amount").notNull().default(1),
    createdAt: ts("created_at").notNull().default(now()),
  },
  (table) => [
    uniqueIndex("xp_events_user_source_idx").on(table.userId, table.sourceType, table.sourceId),
    index("xp_events_user_date_idx").on(table.userId, table.eventDate),
  ],
);

// ---------------------------------------------------------------------------
// Moderation
// ---------------------------------------------------------------------------

export const aiGenerationLogs = sqliteTable(
  "ai_generation_logs",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    model: text("model").notNull(),
    responseJson: text("response_json", { mode: "json" }),
    flagged: integer("flagged", { mode: "boolean" }).notNull().default(false),
    createdAt: ts("created_at").notNull().default(now()),
  },
  (table) => [
    index("ai_generation_logs_user_idx").on(table.userId),
    index("ai_generation_logs_flagged_idx").on(table.flagged),
  ],
);
