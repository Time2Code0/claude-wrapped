function siteUrl() {
  const explicit = process.env.NEXT_PUBLIC_APP_URL;
  if (explicit) {
    return explicit;
  }
  const vercel = process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) {
    return `https://${vercel}`;
  }
  return "http://localhost:3000";
}

export const config = {
  author: {
    name: "Claude Wrapped",
    url: "https://github.com/Time2Code0",
  },
  description:
    "Your year with Claude Code as a tap-through story: hours together, streaks, top projects and your Claude personality. Copy one prompt, paste it into Claude Code, done.",
  keywords: ["Claude", "Claude Code", "Wrapped", "year in review", "stats"],
  name: "Claude Wrapped",
  socials: {
    github: "https://github.com/Time2Code0/claude-wrapped",
  },
  title: "Make your own Claude Wrapped",
  url: siteUrl().replace(/\/$/, ""),
  /** the year the site wraps */
  year: 2026,
} as const;

export type SiteConfig = typeof config;
