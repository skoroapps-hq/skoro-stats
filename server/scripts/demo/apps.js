// The demo's apps: the example app from config.example and three more of different sizes, so
// "All apps" has something to compare. Fictional, like all of the demo's numbers.
import { events } from "../../src/schema.js";
import { apps as example } from "../../config.example/apps.js";

export const apps = {
  ...example,
  habits: {
    schema: events({
      onboarding_step: { step: ["welcome", "first_habit", "reminders", "paywall"] },
      session_start: { days: ["0", "1", "2-7", "8-30", "31+"], habits: ["0", "1-3", "4-10", "11+"] },
      habit_checked: { streak: ["1", "2-6", "7-29", "30+"] },
      widget_added: { size: ["small", "medium", "large"] },
    }),
    onboarding: ["welcome", "first_habit", "reminders", "paywall"],
    panels: [
      { id: "habits", title: "Habits at launch", type: "values", event: "session_start", prop: "habits", order: ["0", "1-3", "4-10", "11+"] },
      { id: "streaks", title: "Check-ins by streak length", type: "values", event: "habit_checked", prop: "streak", order: ["1", "2-6", "7-29", "30+"] },
      { id: "widgets", title: "Widgets added", type: "values", event: "widget_added", prop: "size" },
    ],
  },
  // launched during the demo's 90 days: a launch spike, then a steady level
  budget: {
    schema: events({
      onboarding_step: { step: ["welcome", "currency", "first_account", "paywall"] },
      session_start: { days: ["0", "1", "2-7", "8-30", "31+"], accounts: ["1", "2-3", "4+"] },
      expense_added: { from: ["manual", "widget", "shortcut", "import"] },
      report_viewed: { period: ["week", "month", "year"] },
    }),
    onboarding: ["welcome", "currency", "first_account", "paywall"],
    panels: [
      { id: "accounts", title: "Accounts at launch", type: "values", event: "session_start", prop: "accounts", order: ["1", "2-3", "4+"] },
      { id: "expenses", title: "Expenses added: from where", type: "values", event: "expense_added", prop: "from" },
      { id: "reports", title: "Reports viewed", type: "values", event: "report_viewed", prop: "period", order: ["week", "month", "year"] },
    ],
  },
  // small and flat, like most side projects
  focus: {
    schema: events({
      onboarding_step: { step: ["welcome", "goal", "paywall", "done"] },
      focus_done: { minutes: ["15", "25", "50", "90"], outcome: ["done", "stopped"] },
    }),
    onboarding: ["welcome", "goal", "paywall", "done"],
    panels: [
      { id: "sessions", title: "Focus sessions: length · outcome", type: "values", event: "focus_done", props: ["minutes", "outcome"] },
    ],
  },
};
