<div align="center">

# ✦ Claude Wrapped

**Your year with Claude Code, told as a tap-through story.**

Hours together · streaks · top projects · late-night sessions · your Claude personality

[![Next.js](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)](https://react.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38bdf8?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Privacy](https://img.shields.io/badge/data-stays%20on%20your%20machine-d97757)](#-privacy)

<br />

<img src="docs/homepage.png" alt="The Claude Wrapped landing page: a dot-matrix WRAPPED title over a night sky, the line &quot;Make your own Claude Wrapped.&quot;, Make yours and Walk through 2026 buttons, and Byte the pixel runner on a row of dotted trees." width="100%" />

</div>

---

Spotify Wrapped, but for the hours you spent pair-programming with Claude.
Copy one prompt, paste it into Claude Code, and get a link to your own animated
year in review. No sign-up, no upload, no server-side storage.

## ✨ How it works

```mermaid
flowchart LR
    A["📋 Copy the prompt<br/>from the site"] --> B["🤖 Paste it into<br/>Claude Code"]
    B --> C["🐍 Claude runs a local<br/>Python extractor"]
    C --> D["🔗 You get a share link<br/>with stats after the #"]
    D --> E["🎬 Open your<br/>Wrapped story"]
```

1. **Copy the prompt.** The landing page hands you a single prompt (also served as plain markdown at [`/prompt.md`](src/app/prompt.md/route.ts)).
2. **Paste it into Claude Code.** Claude asks three quick questions: what plan you pay for, whether project names should be hidden, and whether your first prompt of the year may appear.
3. **Claude runs the extractor.** A dependency-free Python 3.8+ script reads your local logs in `~/.claude/projects` and builds a compact JSON summary.
4. **Open your link.** The stats are deflated, base64url-encoded and packed into the URL fragment. Open it and the story plays.

## 🎬 The story

Every card only appears when there is data for it, so each Wrapped is a little different.

| Card | What it shows |
| --- | --- |
| **First prompt** | The first thing you asked Claude this year, typed out again in a terminal |
| **Hours together** | Total time spent with Claude, counted by sittings |
| **Growth** | How much more you used Claude than last year, or since your first month |
| **Tokens** | Input, output and cache tokens you pushed through |
| **Value** | What your usage would have cost at API list prices vs. your plan |
| **Heatmap** | A GitHub-style contribution grid of your year, with your longest streak |
| **Clock** | The hours of the day you work best |
| **Session limits** | How often you hit your plan's usage limit, and how long you waited for resets |
| **Projects** | Your top projects (or anonymised as "Project 1, 2, …") |
| **Parallel** | The most Claude sessions you ran at once |
| **Toolbox** | Favourite models and tools |
| **Words** | Your catchphrase, most-used words and prompt length |
| **Persona** | Your Claude personality |
| **Export studio** | Posters you can download and share |

### Personas

| | |
| --- | --- |
| 🌙 **The Midnight Compiler** | When the house goes quiet, your commits get loud. |
| ☀️ **The Sunrise Shipper** | Coffee in one hand, a merged PR in the other, before 9am. |
| 🎼 **The Orchestrator** | Why talk to one Claude when you can run a whole band? |
| 🏗️ **The Architect** | Edit, write, edit again. You came here to build things. |
| 🔍 **The Detective** | You read every file, grep every corner, then strike. |
| 🐚 **The Shell Whisperer** | The terminal is your instrument, and you played it loud. |
| 🧪 **The Tinkerer** | So many projects, so little overlap. Curiosity is the plan. |
| 🤿 **The Deep Diver** | Long sittings, deep focus. You go all the way down. |
| 📜 **The Storyteller** | Your prompts read like design docs. Claude loved the context. |

## 🔒 Privacy

Claude Wrapped is built so your data never leaves your hands.

- **Local only.** The extractor reads files on your machine and makes no network calls.
- **No backend storage.** Your stats live in the URL fragment (everything after `#`), which browsers never send to a server.
- **You choose what's shown.** Project names can be replaced with `Project 1`, `Project 2`, … via `--hide-projects`, and your first prompt of the year left out via `--hide-first-prompt`. When it is shown, it is cut to 240 characters with secrets, emails and your home folder masked.
- **Readable.** The script is embedded verbatim in the prompt; read [`wrapped.py`](src/lib/prompt/wrapped.py) before you run it.

## 🚀 Getting started

Requires **Node.js** and **pnpm**.

```bash
git clone https://github.com/Time2Code0/claude-wrapped.git
cd claude-wrapped
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) for the landing page, or [http://localhost:3000/demo](http://localhost:3000/demo) for a story with made-up numbers.

### Run the extractor by hand

```bash
python3 src/lib/prompt/wrapped.py \
  --year 2026 \
  --plan-usd 200 --plan-name "Max 20x" \
  --site http://localhost:3000
```

| Flag | Description |
| --- | --- |
| `--year` | Year to wrap (defaults to the current year) |
| `--plan-usd` | What you pay per month; `0` hides the value card |
| `--plan-name` | Plan label shown on the value card |
| `--hide-projects` | Replace project names with `Project 1`, `Project 2`, … |
| `--hide-first-prompt` | Leave your first prompt of the year out of the story |
| `--root` | Log directory (defaults to `~/.claude/projects`) |
| `--site` | Base URL used to print the share link |
| `--out` | Also write the JSON to this file |

### Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the dev server |
| `pnpm build` | Production build |
| `pnpm start` | Serve the production build |
| `pnpm check` | Lint and format check (Ultracite + Biome) |
| `pnpm fix` | Auto-fix lint and formatting issues |

### Environment

| Variable | Description |
| --- | --- |
| `NEXT_PUBLIC_APP_URL` | Public URL of the site. Falls back to the Vercel production URL, then `http://localhost:3000` |

## 🗺️ Routes

| Route | Purpose |
| --- | --- |
| `/` | Landing page with a playable pixel runner through the year and the "Make yours" prompt |
| `/w#…` | Your Wrapped story, decoded from the URL fragment |
| `/demo` | A demo story with made-up numbers |
| `/prompt.md` | The agent prompt as plain markdown |

## 🧱 Project structure

```
src/
├── app/                 # Next.js routes: landing, /w, /demo, /prompt.md
├── components/
│   ├── landing/         # Landing page and "Make yours" sheet
│   ├── story/           # Story player and cards
│   ├── studio/          # Poster export studio
│   └── pixel/           # Pixel sprites and dot-matrix text
├── config/site.ts       # Site name, URL, year, socials
└── lib/
    ├── prompt/          # Agent prompt and the Python extractor
    ├── wrapped/         # Schema, URL codec, stats and formatting
    ├── game/            # Landing page runner game
    ├── audio/           # Chiptune music and sound effects
    └── studio/          # Poster image export
```

## 🛠️ Built with

[Next.js 16](https://nextjs.org) · [React 19](https://react.dev) · [Tailwind CSS 4](https://tailwindcss.com) · [Base UI](https://base-ui.com) · [Hugeicons](https://hugeicons.com) · [Zod](https://zod.dev) · [modern-screenshot](https://github.com/qq15725/modern-screenshot) · [Ultracite](https://www.ultracite.ai) / [Biome](https://biomejs.dev)

## 📄 License

[MIT](LICENSE).

Fan-made. Not affiliated with or endorsed by Anthropic or Spotify. Claude, Claude Code and Clawd belong to Anthropic.
