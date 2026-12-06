#!/usr/bin/env python3
"""Claude Wrapped extractor.

Reads the local Claude Code session logs in ~/.claude/projects and prints one
compact JSON document describing the year, followed by a share link.
It only reads files on this machine and makes no network calls.

Usage:
  python3 wrapped.py --year 2026 --plan-usd 200 --plan-name "Max 20x" --site https://example.com
"""

import argparse
import collections
import datetime as dt
import json
import os
import re
import sys
import base64
import zlib

LOG_ROOT = os.path.expanduser("~/.claude/projects")
HOME = os.path.expanduser("~")

SITTING_GAP = 30 * 60  # prompts closer than this belong to the same sitting
READ_TAIL = 5 * 60  # time to read the last answer of a sitting
WORK_GAP = 15 * 60  # Claude activity further apart than this is a break
PARALLEL_BUCKET = 10 * 60

TEMP_PREFIXES = ("/tmp", "/private/tmp", "/var/folders", "/private/var/folders")
NOISE_PREFIXES = ("<", "Caveat:", "[Request interrupted", "This session is being continued", "[Image")
INTERRUPTED = "[Request interrupted"
PLEASE = re.compile(r"\b(please|pls|plz)\b", re.I)
THANKS = re.compile(r"\b(thanks|thank you|thank u|thx|cheers)\b", re.I)
COMMAND = re.compile(r"<command-name>/?([^<\s]{1,80})</command-name>")
# the notice Claude Code writes into the log when a plan's usage limit stops a reply
LIMIT_TEXT = re.compile(r"usage limit reached|limit reached|hit your [\w -]{0,24}limit", re.I)
LIMIT_RESET = re.compile(r"\|(\d{10})\b")
LIMIT_MAX_WAIT = 7 * 24 * 3600
# keep secrets, emails and long tokens out of the first prompt we put in the link
SECRET = re.compile(r"\b(?:sk|pk|ghp|gho|xox[a-z])[-_][A-Za-z0-9_-]{8,}|\b[A-Za-z0-9_-]{32,}\b")
EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
FIRST_PROMPT_CHARS = 240
# slash commands that change settings or the session rather than run a skill
BUILTIN_COMMANDS = {
    "add-dir", "agents", "bashes", "bug", "clear", "color", "compact", "config", "context", "copy", "cost",
    "doctor", "effort", "exit", "export", "extra-usage", "fast", "feedback", "files", "help", "hooks", "ide",
    "install-github-app", "keybindings", "login", "logout", "mcp", "memory", "migrate-installer", "model",
    "output-style", "permissions", "plan", "plugin", "plugins", "privacy-settings", "quit", "release-notes",
    "rename", "resume", "rewind", "sandbox", "stats", "status", "statusline", "tasks", "terminal-setup",
    "theme", "todos", "upgrade", "usage", "vim",
}

# USD per million tokens: (input, output). Cache writes bill at 1.25x input, cache reads at 0.1x input.
# This is an estimate at public list prices; edit the table if prices change.
PRICES = {
    "fable-5-2": (8, 40), "fable-5-1": (10, 50), "fable-5": (10, 50),
    "opus-5-5": (4, 20), "opus-5": (5, 25),
    "opus-4-8": (5, 25), "opus-4-7": (5, 25), "opus-4-6": (5, 25), "opus-4-5": (5, 25),
    "opus-4-1": (15, 75), "opus-4": (15, 75),
    "sonnet-5-5": (2, 10), "sonnet-5": (2, 10),
    "sonnet-4-6": (3, 15), "sonnet-4-5": (3, 15), "sonnet-4": (3, 15),
    "haiku-5-5": (0.8, 4), "haiku-4-5": (1, 5), "haiku-3-5": (0.8, 4),
}
FAMILY_PRICES = {"fable": (8, 40), "opus": (5, 25), "sonnet": (3, 15), "haiku": (1, 5)}

PERSONAS = {
    "night": ("The Midnight Compiler", "When the house goes quiet, your commits get loud."),
    "early": ("The Sunrise Shipper", "Coffee in one hand, a merged PR in the other, before 9am."),
    "conductor": ("The Orchestrator", "Why talk to one Claude when you can run a whole band?"),
    "builder": ("The Architect", "Edit, write, edit again. You came here to build things."),
    "detective": ("The Detective", "You read every file, grep every corner, then strike."),
    "terminal": ("The Shell Whisperer", "The terminal is your instrument, and you played it loud."),
    "tinkerer": ("The Tinkerer", "So many projects, so little overlap. Curiosity is the plan."),
    "diver": ("The Deep Diver", "Long sittings, deep focus. You go all the way down."),
    "storyteller": ("The Storyteller", "Your prompts read like design docs. Claude loved the context."),
}

STOP = set("""a an the and or but so if of to in on at by for with from as is are was were be been being this that
these those it its has had i me my you your we our they them their he she his her not no yes do does did done can could should
would will just also all any some what how why when where which who whom there here then than now please pls lets let
dont don't can't it's i'm ive i've okay ok yeah sure thanks thank make get got go use using want need see like one more
much very really into about after before because still again same each every other only well right new add fix check
file files code something way thing things work works working""".split())
TECH = set("""api url json yaml html css npm npx pnpm bun git github repo env cli ui ux sdk mcp llm ai claude anthropic
opus sonnet haiku fable mac macos ios android chrome app png jpg svg pdf csv sql postgres supabase vercel nextjs react
typescript javascript python tailwind vite docker localhost dev prod config todo async params uuid http https dns cdn
backend frontend login dashboard webhook oauth ssh pr prs ci tsx jsx md readme lint eslint biome zod trpc prisma drizzle
lol btw imo tbh wip""".split())


def parse_args():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--year", type=int, default=dt.date.today().year)
    ap.add_argument("--plan-usd", type=float, default=0, help="what you pay per month; 0 hides the value card")
    ap.add_argument("--plan-name", default="")
    ap.add_argument("--hide-projects", action="store_true", help="replace project names with 'Project 1', 'Project 2', ...")
    ap.add_argument("--hide-first-prompt", action="store_true", help="leave your first prompt of the year out of the story")
    ap.add_argument("--root", default=LOG_ROOT)
    ap.add_argument("--site", default="", help="base URL of the Claude Wrapped site, used to print a share link")
    ap.add_argument("--out", default="", help="also write the JSON to this file")
    return ap.parse_args()


def to_ts(value):
    if not isinstance(value, str):
        return None
    try:
        return dt.datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp()
    except ValueError:
        return None


_project_cache = {}


def project_for(cwd):
    if not cwd or cwd.startswith(TEMP_PREFIXES):
        return None
    if cwd in _project_cache:
        return _project_cache[cwd]
    path = re.split(r"/\.claude/worktrees/|/\.worktrees/|/\.t3/worktrees/", cwd)[0].rstrip("/") or "/"
    name = None
    probe = path
    while probe and probe not in ("/", HOME):
        if os.path.exists(os.path.join(probe, ".git")):
            name = os.path.basename(probe)
            break
        probe = os.path.dirname(probe)
    if name is None:
        name = "~" if path == HOME else os.path.basename(path) or path
    # worktree folders often carry a branch suffix; keep the repo part
    name = re.sub(r"-(t3|wt)-[0-9a-f]{6,}.*$", "", name)
    _project_cache[cwd] = name
    return name


def message_text(content):
    if isinstance(content, str):
        text = content
    elif isinstance(content, list):
        parts = []
        for block in content:
            if not isinstance(block, dict):
                continue
            if block.get("type") == "tool_result":
                return None
            if block.get("type") == "text":
                parts.append(block.get("text") or "")
        text = " ".join(parts)
    else:
        return None
    return text.strip()


def skill_name(name):
    """A skill or command name without its plugin prefix, or None for built-in commands."""
    name = (name or "").strip().lstrip("/").split(":")[-1]
    if not name or name in BUILTIN_COMMANDS:
        return None
    return name[:60]


def limit_hit(row, message):
    """(kind, resets at, text) when this assistant row is a usage limit notice, else None."""
    text = message_text(message.get("content")) or ""
    if row.get("apiError") != "usage_limit_reached" and not (
        row.get("error") == "rate_limit" and LIMIT_TEXT.search(text)
    ):
        return None
    info = row.get("quotaLimits") or (row.get("apiErrorParams") or {}).get("rate_limit_info") or {}
    kind = info.get("rateLimitType") or ("seven_day" if "week" in text.lower() else "five_hour")
    resets = info.get("resetsAt")
    if not isinstance(resets, (int, float)):
        match = LIMIT_RESET.search(text)
        resets = int(match.group(1)) if match else None
    return kind, resets, text[:80]


def clip_prompt(text):
    """A prompt squeezed onto one line, secrets masked and cut at a word near the limit."""
    text = text.replace(HOME, "~")
    text = EMAIL.sub("•••", SECRET.sub("•••", text))
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) <= FIRST_PROMPT_CHARS:
        return text
    cut = text[: FIRST_PROMPT_CHARS - 1]
    space = cut.rfind(" ")
    if space > FIRST_PROMPT_CHARS * 0.7:
        cut = cut[:space]
    return cut.rstrip(" ,.;:-") + "…"


def count_lines(value):
    value = value or ""
    return value.count("\n") + 1 if value else 0


def read_logs(root, start, end):
    """Collect events, prompts, interruptions, skill runs, usage, tool calls and limit hits between two timestamps, deduplicated by id."""
    events, prompts, interrupts, skills, usage, tools, limits = {}, {}, {}, {}, {}, {}, {}
    for folder, _, names in os.walk(root):
        for name in names:
            if not name.endswith(".jsonl"):
                continue
            path = os.path.join(folder, name)
            try:
                if os.path.getmtime(path) < start:
                    continue
                handle = open(path, "r", encoding="utf-8", errors="ignore")
            except OSError:
                continue
            with handle:
                for line in handle:
                    if '"type":"user"' not in line and '"type":"assistant"' not in line:
                        continue
                    try:
                        row = json.loads(line)
                    except ValueError:
                        continue
                    kind = row.get("type")
                    ts = to_ts(row.get("timestamp"))
                    if kind not in ("user", "assistant") or ts is None or not start <= ts < end:
                        continue
                    project = project_for(row.get("cwd"))
                    if project is None:
                        continue
                    session = row.get("sessionId") or path
                    uid = row.get("uuid") or "%s:%s" % (path, ts)
                    events[uid] = (ts, session, project)
                    message = row.get("message") or {}
                    if kind == "user":
                        if row.get("isSidechain") or row.get("isMeta") or row.get("isCompactSummary"):
                            continue
                        text = message_text(message.get("content"))
                        command = COMMAND.search(text) if text and text.startswith("<") else None
                        if command and skill_name(command.group(1)):
                            skills[uid] = skill_name(command.group(1))
                        elif text and text.startswith(INTERRUPTED):
                            interrupts[uid] = ts
                        elif text and not text.startswith(NOISE_PREFIXES):
                            polite = (bool(PLEASE.search(text)), bool(THANKS.search(text)))
                            prompts[uid] = (ts, text[:400], len(text), session, polite, project)
                        continue
                    model = message.get("model") or ""
                    hit = limit_hit(row, message) if model == "<synthetic>" or row.get("error") else None
                    if hit:
                        kind, resets, text = hit
                        # retries inside one window repeat the notice; a window is one hit
                        key = (kind, resets) if resets else (kind, text, dt.date.fromtimestamp(ts))
                        if key not in limits or ts < limits[key][0]:
                            limits[key] = (ts, kind, resets)
                    mid = message.get("id")
                    if mid and model and not model.startswith("<"):
                        u = message.get("usage") or {}
                        usage[mid] = (
                            model,
                            int(u.get("input_tokens") or 0),
                            int(u.get("output_tokens") or 0),
                            int(u.get("cache_creation_input_tokens") or 0),
                            int(u.get("cache_read_input_tokens") or 0),
                        )
                    for block in message.get("content") or []:
                        if not isinstance(block, dict) or block.get("type") != "tool_use":
                            continue
                        tool = block.get("name") or "?"
                        if tool.startswith("mcp__"):
                            tool = "mcp:" + (tool.split("__") + ["?"])[1]
                        args = block.get("input") or {}
                        if tool == "Skill" and skill_name(args.get("skill")):
                            skills[block.get("id") or uid] = skill_name(args.get("skill"))
                        added = removed = 0
                        target = None
                        if tool == "Edit":
                            added, removed = count_lines(args.get("new_string")), count_lines(args.get("old_string"))
                            target = args.get("file_path")
                        elif tool == "MultiEdit":
                            for edit in args.get("edits") or []:
                                added += count_lines(edit.get("new_string"))
                                removed += count_lines(edit.get("old_string"))
                            target = args.get("file_path")
                        elif tool == "Write":
                            added, target = count_lines(args.get("content")), args.get("file_path")
                        tools[block.get("id") or uid + tool] = (tool, added, removed, target)
    return events, prompts, interrupts, skills, usage, tools, limits


def spans(times, gap):
    out = []
    for t in times:
        if out and t - out[-1][1] <= gap:
            out[-1][1] = t
        else:
            out.append([t, t])
    return out


def price(model):
    key = re.sub(r"^claude-|-\d{8}$|\[.*\]$", "", model)
    if key in PRICES:
        return PRICES[key]
    for family, value in FAMILY_PRICES.items():
        if family in key:
            return value
    return None


def pretty_model(model):
    key = re.sub(r"^claude-|-\d{8}$|\[.*\]$", "", model)
    match = re.match(r"([a-z]+)-(\d+)(?:-(\d+))?", key)
    if not match:
        return model
    family, major, minor = match.groups()
    return "%s %s%s" % (family.capitalize(), major, "." + minor if minor else "")


def dictionary():
    for candidate in ("/usr/share/dict/words", "/usr/dict/words"):
        try:
            with open(candidate, encoding="utf-8", errors="ignore") as handle:
                return {w.strip().lower() for w in handle}
        except OSError:
            continue
    return None


def known(word, english):
    if word in english:
        return True
    for suffix in ("ing", "ed", "er", "es", "s", "ly"):
        if word.endswith(suffix) and len(word) > len(suffix) + 2:
            base = word[: -len(suffix)]
            if base in english or base + "e" in english or (len(base) > 2 and base[-1] == base[-2] and base[:-1] in english):
                return True
    return False


def language(prompt_list, project_names):
    """Words only you use (not in the dictionary) and your most repeated short phrase."""
    words = []
    english = dictionary()
    clean = [re.sub(r"\S*[/\\._@#=<>{}()\[\]`:]\S*", " ", p[1].lower()) for p in prompt_list]
    if english:
        seen_in = collections.Counter()
        for text in clean:
            for word in set(re.findall(r"(?<![a-z])[a-z]{3,}(?![a-z])", text)):
                seen_in[word] += 1
        # ties break alphabetically so the same logs always give the same link
        for word, n in sorted(seen_in.items(), key=lambda kv: (-kv[1], kv[0]))[:500]:
            if n < 5 or known(word, english) or word in STOP or word in TECH or word.rstrip("s") in TECH or word in project_names:
                continue
            words.append({"word": word, "count": n})
            if len(words) >= 6:
                break

    grams = collections.Counter()
    openings = set()
    for p, text in zip(prompt_list, clean):
        if p[2] > 160 or text[:30] in openings:
            continue
        openings.add(text[:30])
        tokens = re.sub(r"[^a-z' ]", " ", text).split()
        found = set()
        for size in (4, 3, 2):
            for i in range(len(tokens) - size + 1):
                gram = tuple(tokens[i:i + size])
                if sum(1 for w in gram if w not in STOP) >= 2:
                    found.add(gram)
        grams.update(found)
    catchphrase = None
    ranked = sorted(grams.items(), key=lambda kv: (-(kv[1] * (1 + 0.3 * (len(kv[0]) - 2))), kv[0]))
    if ranked and ranked[0][1] >= 5:
        catchphrase = {"phrase": " ".join(ranked[0][0]), "count": ranked[0][1]}
    return words, catchphrase


def main():
    args = parse_args()
    year = args.year
    start = dt.datetime(year, 1, 1).timestamp()
    end = dt.datetime(year + 1, 1, 1).timestamp()
    print("Reading Claude Code logs for %d ..." % year, file=sys.stderr)
    events, prompts, interrupts, skills, usage, tools, limits = read_logs(args.root, start, end)
    if not prompts:
        sys.exit("No Claude Code prompts found for %d in %s" % (year, args.root))

    prev_events, prev_prompts, _, _, prev_usage, _, _ = read_logs(args.root, dt.datetime(year - 1, 1, 1).timestamp(), start)

    sessions_with_prompts = {p[3] for p in prompts.values()}
    events = [e for e in events.values() if e[1] in sessions_with_prompts]
    prompt_list = sorted(prompts.values())
    days_in_year = (dt.date(year + 1, 1, 1) - dt.date(year, 1, 1)).days

    # Your time: sittings built from your own prompts only.
    sittings = spans(sorted({p[0] for p in prompt_list}), SITTING_GAP)
    hours = [0.0] * 24
    weekdays = [0.0] * 7
    months = [0.0] * 12
    daily = [0.0] * days_in_year
    together = 0.0
    for s, e in sittings:
        e += READ_TAIL
        together += e - s
        t = s
        while t < e:
            step = min(60.0, e - t)
            moment = dt.datetime.fromtimestamp(t)
            if moment.year == year:
                share = step / 3600
                hours[moment.hour] += share
                weekdays[moment.weekday()] += share
                months[moment.month - 1] += share
                daily[moment.timetuple().tm_yday - 1] += share
            t += step
    longest = max(sittings, key=lambda r: r[1] - r[0])
    longest_prompts = [p for p in prompt_list if longest[0] <= p[0] <= longest[1]]

    # Claude's time: active spans per session, summed (parallel sessions stack up).
    by_session = collections.defaultdict(list)
    session_projects = collections.defaultdict(collections.Counter)
    for ts, session, project in events:
        by_session[session].append(ts)
        session_projects[session][project] += 1
    project_hours = collections.Counter()
    project_sessions = collections.Counter()
    claude_seconds = 0.0
    for session, times in by_session.items():
        times.sort()
        busy = sum(b - a for a, b in spans(times, WORK_GAP))
        claude_seconds += busy
        project = session_projects[session].most_common(1)[0][0]
        project_hours[project] += busy / 3600
        project_sessions[project] += 1

    buckets = collections.defaultdict(set)
    for ts, session, _ in events:
        buckets[int(ts // PARALLEL_BUCKET)].add(session)
    peak_bucket, peak_sessions = max(buckets.items(), key=lambda kv: len(kv[1]))

    active = [i for i, v in enumerate(daily) if v > 0]
    best = run = 0
    best_end = None
    previous = None
    for i in active:
        run = run + 1 if previous is not None and i == previous + 1 else 1
        if run > best:
            best, best_end = run, i
        previous = i
    busiest = max(range(days_in_year), key=lambda i: daily[i])
    day0 = dt.date(year, 1, 1)
    busiest_prompts = sum(1 for p in prompt_list if dt.date.fromtimestamp(p[0]) == day0 + dt.timedelta(busiest))

    tool_counts = collections.Counter(t[0] for t in tools.values())
    model_counts = collections.Counter()
    tokens = [0, 0, 0, 0]
    api_usd = 0.0
    for model, i, o, cw, cr in usage.values():
        model_counts[pretty_model(model)] += 1
        for k, v in enumerate((i, o, cw, cr)):
            tokens[k] += v
        rate = price(model)
        if rate:
            api_usd += (i * rate[0] + o * rate[1] + cw * rate[0] * 1.25 + cr * rate[0] * 0.1) / 1e6

    # Personality: the trait you over-index on the most.
    total_hours = sum(hours) or 1e-9
    tool_total = sum(tool_counts.values()) or 1
    subagents = tool_counts["Task"] + tool_counts["Agent"]
    avg_chars = sum(p[2] for p in prompt_list) / len(prompt_list)
    scores = {
        "night": sum(hours[h] for h in (22, 23, 0, 1, 2, 3)) / total_hours / 0.28,
        "early": sum(hours[h] for h in (5, 6, 7, 8)) / total_hours / 0.22,
        "conductor": max(subagents / max(1, len(sessions_with_prompts)) / 3, len(peak_sessions) / 8),
        "builder": sum(tool_counts[k] for k in ("Edit", "MultiEdit", "Write", "NotebookEdit")) / tool_total / 0.32,
        "detective": sum(tool_counts[k] for k in ("Read", "Grep", "Glob", "WebSearch", "WebFetch")) / tool_total / 0.42,
        "terminal": tool_counts["Bash"] / tool_total / 0.5,
        "tinkerer": len(project_hours) / 40,
        "diver": (longest[1] - longest[0]) / 3600 / 7,
        "storyteller": avg_chars / 900,
    }
    persona = max(scores, key=scores.get)

    names = [n for n, _ in project_hours.most_common(8)]
    alias = {n: ("Project %d" % (i + 1) if args.hide_projects else n) for i, n in enumerate(names)}
    project_words = {w.lower() for n in project_hours for w in re.split(r"[^A-Za-z]+", n) if w}
    words, catchphrase = language(prompt_list, project_words)

    active_months = sum(1 for m in months if m > 0) or 1
    cost = None
    if args.plan_usd > 0 or api_usd > 0:
        cost = {
            "apiUsd": round(api_usd, 2),
            "planUsdMonth": args.plan_usd,
            "planName": args.plan_name,
            "activeMonths": active_months,
        }

    prev_year = None
    if prev_prompts:
        prev_sittings = spans(sorted({p[0] for p in prev_prompts.values()}), SITTING_GAP)
        prev_year = {
            "year": year - 1,
            "hoursTogether": round(sum(e + READ_TAIL - s for s, e in prev_sittings) / 3600, 1),
            "prompts": len(prev_prompts),
            "tokens": sum(sum(u[1:]) for u in prev_usage.values()),
        }

    limit_stats = None
    if limits:
        limit_months = [0] * 12
        waited = 0.0
        for ts, kind, resets in limits.values():
            limit_months[dt.datetime.fromtimestamp(ts).month - 1] += 1
            if resets:
                waited += min(LIMIT_MAX_WAIT, max(0, resets - ts))
        limit_stats = {
            "hits": len(limits),
            "weekly": sum(1 for _, kind, _ in limits.values() if kind.startswith("seven_day")),
            "waitHours": round(waited / 3600, 1),
            "months": limit_months,
        }

    first_prompt = None
    if not args.hide_first_prompt:
        first = prompt_list[0]
        project = first[5]
        if args.hide_projects:
            project = alias.get(project, "")
        first_prompt = {
            "text": clip_prompt(first[1]),
            "at": dt.datetime.fromtimestamp(first[0]).isoformat(timespec="minutes"),
            "project": project or "",
        }
        if not first_prompt["text"]:
            first_prompt = None

    def iso_day(index):
        return (day0 + dt.timedelta(index)).isoformat()

    data = {
        "v": 1,
        "source": "claude-code",
        "year": year,
        "generatedAt": dt.date.today().isoformat(),
        "range": {"first": iso_day(active[0]), "last": iso_day(active[-1])},
        "totals": {
            "sessions": len(sessions_with_prompts),
            "prompts": len(prompt_list),
            "replies": len(usage),
            "hoursTogether": round(together / 3600, 1),
            "claudeHours": round(claude_seconds / 3600, 1),
            "activeDays": len(active),
            "projects": len(project_hours),
            "toolCalls": sum(tool_counts.values()),
            "linesAdded": sum(t[1] for t in tools.values()),
            "linesRemoved": sum(t[2] for t in tools.values()),
            "filesTouched": len({t[3] for t in tools.values() if t[3]}),
            "subagents": subagents,
            "skillRuns": len(skills),
            "skillsUsed": len(set(skills.values())),
            "avgPromptChars": round(avg_chars),
        },
        "tokens": {"input": tokens[0], "output": tokens[1], "cacheWrite": tokens[2], "cacheRead": tokens[3]},
        "cost": cost,
        "streak": {"days": best, "end": iso_day(best_end) if best_end is not None else None},
        "parallel": {
            "peak": len(peak_sessions),
            "at": dt.datetime.fromtimestamp(peak_bucket * PARALLEL_BUCKET).isoformat(timespec="minutes"),
        },
        "busiestDay": {"date": iso_day(busiest), "hours": round(daily[busiest], 1), "prompts": busiest_prompts},
        "longestSitting": {
            "hours": round((longest[1] - longest[0] + READ_TAIL) / 3600, 1),
            "start": dt.datetime.fromtimestamp(longest[0]).isoformat(timespec="minutes"),
            "prompts": len(longest_prompts),
        },
        "daily": [round(v, 1) for v in daily],
        "hours": [round(v, 1) for v in hours],
        "weekdays": [round(v, 1) for v in weekdays],
        "months": [round(v, 1) for v in months],
        "projects": [
            {"name": alias[n], "hours": round(project_hours[n], 1), "sessions": project_sessions[n]} for n in names
        ],
        "models": [{"name": n, "count": c} for n, c in model_counts.most_common(5)],
        "tools": [{"name": n, "count": c} for n, c in tool_counts.most_common(8)],
        "skills": [{"name": n, "count": c} for n, c in collections.Counter(skills.values()).most_common(6)],
        "words": words,
        "catchphrase": catchphrase,
        "manners": {
            "please": sum(1 for p in prompt_list if p[4][0]),
            "thanks": sum(1 for p in prompt_list if p[4][1]),
            "interrupts": len(interrupts),
        },
        "limits": limit_stats,
        "firstPrompt": first_prompt,
        "persona": {"key": persona, "title": PERSONAS[persona][0], "line": PERSONAS[persona][1]},
        "prevYear": prev_year,
    }

    text = json.dumps(data, separators=(",", ":"), ensure_ascii=False)
    if args.out:
        with open(args.out, "w", encoding="utf-8") as handle:
            handle.write(text)
    print(text)
    if args.site:
        packer = zlib.compressobj(9, zlib.DEFLATED, -15)
        packed = packer.compress(text.encode("utf-8")) + packer.flush()
        link = args.site.rstrip("/") + "/w#" + base64.urlsafe_b64encode(packed).decode("ascii").rstrip("=")
        print("\nSHARE_LINK " + link)
    print(
        "Done: %d prompts, %.0f hours together, %s tokens" % (len(prompt_list), together / 3600, format(sum(tokens), ",")),
        file=sys.stderr,
    )


if __name__ == "__main__":
    main()
