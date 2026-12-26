import type { DocNode } from "./model";

export type TemplateCategory =
  | "Planners"
  | "Productivity"
  | "Learning"
  | "Personal"
  | "Trackers"
  | "Knowledge";

export const TEMPLATE_CATEGORIES: readonly TemplateCategory[] = [
  "Planners",
  "Productivity",
  "Learning",
  "Personal",
  "Trackers",
  "Knowledge",
];

export interface BuiltinTemplate {
  id: string;
  title: string;
  icon: string;
  category: TemplateCategory;
  description: string;
  tags: string[];
  previewLines: string[];
  buildDoc: () => DocNode;
}

const p = (text = ""): DocNode => ({
  type: "paragraph",
  content: text ? [{ type: "text", text }] : [],
});

const h = (level: 1 | 2 | 3, text: string): DocNode => ({
  type: "heading",
  attrs: { level },
  content: [{ type: "text", text }],
});

const bullet = (items: string[]): DocNode => ({
  type: "bulletList",
  content: items.map((text) => ({ type: "listItem", content: [p(text)] })),
});

const tasks = (items: string[]): DocNode => ({
  type: "taskList",
  content: items.map((text) => ({
    type: "taskItem",
    attrs: { checked: false },
    content: [p(text)],
  })),
});

const hr = (): DocNode => ({ type: "horizontalRule" });

const doc = (...content: DocNode[]): DocNode => ({ type: "doc", content });

export const BUILTIN_TEMPLATES: readonly BuiltinTemplate[] = [
  {
    id: "daily-planner",
    title: "Daily Planner",
    icon: "☀️",
    category: "Planners",
    description: "Top three priorities, schedule blocks, quick tasks, and evening reflection.",
    tags: ["planner", "daily"],
    previewLines: ["Top 3 Priorities", "Focus Blocks", "Quick Tasks", "Evening Reflection"],
    buildDoc: () =>
      doc(
        h(2, "Top 3 Priorities"),
        tasks(["Priority 1", "Priority 2", "Priority 3"]),
        h(2, "Focus Blocks"),
        bullet(["Morning: ", "Afternoon: ", "Evening: "]),
        h(2, "Quick Tasks"),
        tasks(["", ""]),
        hr(),
        h(2, "Evening Reflection"),
        bullet(["What went well: ", "What to improve tomorrow: ", "Grateful for: "]),
      ),
  },
  {
    id: "weekly-planner",
    title: "Weekly Planner",
    icon: "📅",
    category: "Planners",
    description: "Plan weekly goals, day-by-day focus, habits, and Sunday review.",
    tags: ["planner", "weekly"],
    previewLines: ["Weekly Goals", "Monday–Sunday Plan", "Habit Check-in", "Weekly Review"],
    buildDoc: () =>
      doc(
        h(2, "Weekly Goals"),
        tasks(["Goal 1", "Goal 2", "Goal 3"]),
        h(2, "Day by Day"),
        bullet(["Monday: ", "Tuesday: ", "Wednesday: ", "Thursday: ", "Friday: ", "Saturday: ", "Sunday: "]),
        h(2, "Weekly Review"),
        bullet(["Biggest win: ", "Unfinished items to carry forward: ", "Focus for next week: "]),
      ),
  },
  {
    id: "monthly-planner",
    title: "Monthly Planner",
    icon: "🗓️",
    category: "Planners",
    description: "High-level themes, milestones, key dates, and end-of-month retrospective.",
    tags: ["planner", "monthly"],
    previewLines: ["Monthly Theme", "Key Milestones", "Important Dates", "Retrospective"],
    buildDoc: () =>
      doc(
        h(2, "Monthly Theme"),
        p("Focus area for this month..."),
        h(2, "Key Milestones"),
        tasks(["Milestone 1", "Milestone 2", "Milestone 3"]),
        h(2, "Important Dates"),
        bullet(["Week 1: ", "Week 2: ", "Week 3: ", "Week 4: "]),
        h(2, "Month-End Review"),
        bullet(["Highlights: ", "Lessons learned: ", "Next month adjustments: "]),
      ),
  },
  {
    id: "personal-planner",
    title: "Personal Planner",
    icon: "🧭",
    category: "Planners",
    description: "Balanced solo workspace for priorities, routines, and personal errands.",
    tags: ["planner", "personal"],
    previewLines: ["Focus Areas", "Morning & Evening Routine", "Errands & Admin", "Notes"],
    buildDoc: () =>
      doc(
        h(2, "Focus Areas"),
        bullet(["Health: ", "Work / Study: ", "Home: ", "Leisure: "]),
        h(2, "Daily Routines"),
        tasks(["Morning reset & water", "Focused deep-work block", "Evening tidy & plan tomorrow"]),
        h(2, "Errands & Admin"),
        tasks(["", ""]),
        h(2, "Notes"),
        p(""),
      ),
  },
  {
    id: "project-management",
    title: "Project Plan",
    icon: "🚀",
    category: "Productivity",
    description: "Scope, deliverables, timeline phases, risks, and launch checklist.",
    tags: ["project", "planning"],
    previewLines: ["Overview & Goal", "Scope & Deliverables", "Milestones", "Risks & Next Steps"],
    buildDoc: () =>
      doc(
        h(2, "Overview & Goal"),
        p("What problem does this project solve and what does done look like?"),
        h(2, "Scope & Deliverables"),
        tasks(["Deliverable 1", "Deliverable 2", "Deliverable 3"]),
        h(2, "Milestones"),
        bullet(["Phase 1 — Discovery: ", "Phase 2 — Build: ", "Phase 3 — Review & Ship: "]),
        h(2, "Risks & Notes"),
        bullet(["Open question: ", "Constraint: "]),
      ),
  },
  {
    id: "task-tracker",
    title: "Task Tracker",
    icon: "✅",
    category: "Productivity",
    description: "Structured task board organized by High, Medium, and Backlog priorities.",
    tags: ["tasks", "productivity"],
    previewLines: ["High Priority", "In Progress", "Waiting / Blocked", "Someday / Backlog"],
    buildDoc: () =>
      doc(
        h(2, "High Priority"),
        tasks(["", ""]),
        h(2, "In Progress"),
        tasks([""]),
        h(2, "Waiting / Blocked"),
        tasks([""]),
        h(2, "Backlog"),
        tasks([""]),
      ),
  },
  {
    id: "content-planner",
    title: "Content Planner",
    icon: "✍️",
    category: "Productivity",
    description: "Capture ideas, outline drafts, track edits, and prepare publishing.",
    tags: ["content", "writing"],
    previewLines: ["Idea Bank", "Outline & Hook", "Draft Checklist", "Archive"],
    buildDoc: () =>
      doc(
        h(2, "Working Title"),
        p("One-sentence angle or takeaway..."),
        h(2, "Idea & Outline"),
        bullet(["Opening hook: ", "Key point 1: ", "Key point 2: ", "Key point 3: ", "Conclusion: "]),
        h(2, "Draft Checklist"),
        tasks(["First draft complete", "Verify facts & links", "Edit for clarity", "Final proofread"]),
      ),
  },
  {
    id: "habit-tracker",
    title: "Habit Tracker",
    icon: "🔥",
    category: "Trackers",
    description: "Simple offline weekly tracker for building consistent daily habits.",
    tags: ["habits", "tracker"],
    previewLines: ["Core Habits", "Weekly Check-off", "Streak Notes", "Adjustments"],
    buildDoc: () =>
      doc(
        h(2, "Core Habits"),
        tasks(["Exercise / Walk (30 min)", "Read (20 min)", "Journal entry", "Sleep before target time"]),
        h(2, "Weekly Reflection"),
        bullet(["Days completed: /7", "What made habits easier: ", "Friction to remove: "]),
      ),
  },
  {
    id: "goal-tracker",
    title: "Goal Tracker",
    icon: "🎯",
    category: "Trackers",
    description: "Turn big goals into measurable outcomes and weekly action steps.",
    tags: ["goals", "tracker"],
    previewLines: ["Outcome", "Why It Matters", "Action Milestones", "Progress Log"],
    buildDoc: () =>
      doc(
        h(2, "Goal Outcome"),
        p("Describe the measurable result and target date."),
        h(2, "Why It Matters"),
        p(""),
        h(2, "Action Milestones"),
        tasks(["Step 1", "Step 2", "Step 3"]),
        h(2, "Progress Log"),
        bullet(["Date — Update: "]),
      ),
  },
  {
    id: "expense-tracker",
    title: "Expense Tracker",
    icon: "💰",
    category: "Trackers",
    description: "Private local log for monthly budget targets, recurring bills, and spending.",
    tags: ["finance", "tracker"],
    previewLines: ["Monthly Budget", "Fixed Bills", "Variable Spending", "Savings Summary"],
    buildDoc: () =>
      doc(
        h(2, "Monthly Budget"),
        bullet(["Income: ", "Target savings: ", "Spending limit: "]),
        h(2, "Fixed Bills"),
        tasks(["Rent / Housing", "Utilities", "Internet / Phone"]),
        h(2, "Spending Log"),
        bullet(["Groceries: ", "Transport: ", "Dining: ", "Other: "]),
        h(2, "End-of-Month Summary"),
        p("Total spent vs. budget: "),
      ),
  },
  {
    id: "reading-list",
    title: "Reading List",
    icon: "📚",
    category: "Learning",
    description: "Track articles, essays, and books to read with quick takeaways.",
    tags: ["reading", "books"],
    previewLines: ["Currently Reading", "Up Next", "Finished", "Favorite Quotes"],
    buildDoc: () =>
      doc(
        h(2, "Currently Reading"),
        tasks(["Title — Author"]),
        h(2, "Up Next"),
        tasks(["", ""]),
        h(2, "Finished"),
        bullet(["Title — Rating / takeaway: "]),
        h(2, "Favorite Quotes"),
        p(""),
      ),
  },
  {
    id: "book-tracker",
    title: "Book Notes",
    icon: "📖",
    category: "Learning",
    description: "Deep summary sheet for a single book with chapter notes and highlights.",
    tags: ["books", "notes"],
    previewLines: ["Book Details", "Core Ideas", "Chapter Highlights", "Actionable Takeaways"],
    buildDoc: () =>
      doc(
        h(2, "Book Details"),
        bullet(["Author: ", "Category: ", "Started: ", "Finished: ", "Rating: "]),
        h(2, "Summary in 3 Sentences"),
        p(""),
        h(2, "Key Ideas & Highlights"),
        bullet(["", ""]),
        h(2, "How I Will Apply This"),
        tasks([""]),
      ),
  },
  {
    id: "study-notes",
    title: "Study Notes",
    icon: "🎓",
    category: "Learning",
    description: "Cornell-inspired offline note layout with key concepts, summary, and self-quiz.",
    tags: ["study", "learning"],
    previewLines: ["Topic & Source", "Key Concepts", "Detailed Notes", "Review Questions"],
    buildDoc: () =>
      doc(
        h(2, "Topic & Source"),
        bullet(["Subject: ", "Source / Chapter: "]),
        h(2, "Key Concepts"),
        bullet(["Concept 1: ", "Concept 2: "]),
        h(2, "Detailed Notes"),
        p(""),
        hr(),
        h(2, "Review Questions"),
        tasks(["Question 1?", "Question 2?"]),
        h(2, "Summary"),
        p(""),
      ),
  },
  {
    id: "course-notes",
    title: "Course Notes",
    icon: "🧠",
    category: "Learning",
    description: "Organize syllabus modules, assignments, exam prep, and resource links.",
    tags: ["course", "study"],
    previewLines: ["Course Overview", "Modules", "Assignments & Deadlines", "Exam Review"],
    buildDoc: () =>
      doc(
        h(2, "Course Overview"),
        bullet(["Instructor / Platform: ", "Start date: ", "Goal: "]),
        h(2, "Modules"),
        tasks(["Module 1", "Module 2", "Module 3"]),
        h(2, "Assignments & Deadlines"),
        tasks([""]),
        h(2, "Resources"),
        bullet([""]),
      ),
  },
  {
    id: "research-notes",
    title: "Research Notes",
    icon: "🔬",
    category: "Learning",
    description: "Capture hypothesis, sources, evidence, synthesis, and open questions.",
    tags: ["research", "notes"],
    previewLines: ["Research Question", "Sources", "Findings & Evidence", "Open Questions"],
    buildDoc: () =>
      doc(
        h(2, "Research Question"),
        p(""),
        h(2, "Sources"),
        bullet(["Source 1: ", "Source 2: "]),
        h(2, "Findings & Evidence"),
        bullet(["", ""]),
        h(2, "Synthesis"),
        p(""),
        h(2, "Open Questions"),
        tasks([""]),
      ),
  },
  {
    id: "personal-journal",
    title: "Personal Journal",
    icon: "🌿",
    category: "Personal",
    description: "Calm daily reflection prompt with gratitude, mood, and free writing.",
    tags: ["journal", "personal"],
    previewLines: ["Check-in", "Gratitude", "Free Writing", "Tomorrow Intention"],
    buildDoc: () =>
      doc(
        h(2, "Check-in"),
        bullet(["Mood: ", "Energy: ", "Highlight so far: "]),
        h(2, "Gratitude"),
        bullet(["", "", ""]),
        h(2, "Free Writing"),
        p(""),
        h(2, "Intention for Tomorrow"),
        p(""),
      ),
  },
  {
    id: "travel-planner",
    title: "Travel Planner",
    icon: "🧳",
    category: "Personal",
    description: "Itinerary outline, bookings reference, packing checklist, and budget.",
    tags: ["travel", "personal"],
    previewLines: ["Trip Details", "Itinerary", "Packing Checklist", "Places to Visit"],
    buildDoc: () =>
      doc(
        h(2, "Trip Details"),
        bullet(["Destination: ", "Dates: ", "Stay: ", "Budget: "]),
        h(2, "Itinerary"),
        bullet(["Day 1: ", "Day 2: ", "Day 3: "]),
        h(2, "Packing Checklist"),
        tasks(["Documents & ID", "Chargers & adapters", "Clothes & essentials", "Medications"]),
        h(2, "Places & Food to Try"),
        bullet([""]),
      ),
  },
  {
    id: "knowledge-base",
    title: "Knowledge Base",
    icon: "🗂️",
    category: "Knowledge",
    description: "Index hub linking evergreen notes, references, how-tos, and resources.",
    tags: ["knowledge", "reference"],
    previewLines: ["Overview", "Core Topics", "Quick References", "Maintenance"],
    buildDoc: () =>
      doc(
        h(2, "Overview"),
        p("Central map of notes and references for this topic."),
        h(2, "Core Topics"),
        bullet(["Topic A: ", "Topic B: ", "Topic C: "]),
        h(2, "Quick References"),
        bullet([""]),
        h(2, "Needs Review"),
        tasks(["Update outdated references", "Link related pages"]),
      ),
  },
  {
    id: "second-brain",
    title: "Second Brain Hub",
    icon: "✨",
    category: "Knowledge",
    description: "Clean PARA-style index for Projects, Areas, Resources, and Archive.",
    tags: ["second-brain", "knowledge"],
    previewLines: ["Active Projects", "Ongoing Areas", "Resources", "Weekly Capture Inbox"],
    buildDoc: () =>
      doc(
        h(2, "Projects (Active with deadlines)"),
        bullet(["", ""]),
        h(2, "Areas (Ongoing standards)"),
        bullet(["Health", "Finance", "Learning", "Personal"]),
        h(2, "Resources (Topics & reference)"),
        bullet([""]),
        h(2, "Capture Inbox"),
        tasks([""]),
      ),
  },
];
