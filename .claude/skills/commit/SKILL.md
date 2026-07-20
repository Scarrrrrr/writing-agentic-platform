---
name: commit
description: Analyze git workspace changes and generate structured commit messages. Use when the user asks to commit, summarize changes, write commit messages, or says '/commit', '帮我提交', '总结一下改动', '生成commit'.
---

# Commit Message Generator

## Workflow

### Step 1: Collect Changes

Run the following commands to gather all workspace changes:

```bash
# Show changed files overview
git diff --stat HEAD

# Show detailed diff for analysis
git diff HEAD

# Show staged changes separately (if any)
git diff --cached --stat

# Check for untracked files
git status --short
```

If there are untracked files, read their content to understand what they add.

### Step 2: Analyze and Categorize

Group changes into these categories based on the diff content:

| Category | Emoji | Use When |
|----------|-------|----------|
| feat     | ✨    | New feature or capability added |
| fix      | 🐛    | Bug fix |
| refactor | ♻️    | Code restructuring, no behavior change |
| docs     | 📝    | Documentation only |
| style    | 💄    | Formatting, whitespace, UI tweaks |
| chore    | 🔧    | Config, dependencies, tooling |
| test     | ✅    | Adding or updating tests |
| perf     | ⚡    | Performance improvements |

### Step 3: Generate Commit Message

Format rules:
- **First line**: `<emoji> <type>(<scope>): <concise summary in English>` (max 72 chars)
- **Blank line** after first line
- **Body**: Structured bullet-point summary in English, grouped by change area
- Each bullet describes **what** changed and **why** (not how)
- Reference specific file names or module names when relevant

**Template:**
```
<emoji> <type>(<scope>): <concise English summary>

- <area1>: <describe what changed and why in English>
- <area2>: <describe what changed and why in English>
...
```

**Example 1 — Single feature:**
```
✨ feat(reader): add game mode toggle for interactive reading

- Add Game Mode toggle button to reader screen for switching between immersive and interactive modes
- Introduce GameModeProvider to manage game mode state and persistence
- Update reader domain types to support dual-mode data structure
```

**Example 2 — Mixed changes:**
```
🔧 chore(project): upgrade Gradle and fix Android build compatibility

- Bump Gradle from 8.9 to 8.13 to meet RN 0.79 requirements
- Fix JVM vendor config in gradle.properties causing build failures
- Update local.properties template with ANDROID_HOME instructions
```

**Example 3 — Multiple scopes (use primary scope):**
```
♻️ refactor(auth): restructure authentication flow and session handling

- Move auth logic out of components into src/domains/auth/ for centralized management
- Refactor session refresh to prevent duplicate token refreshes on concurrent requests
- Update AuthForm component to consume the new domain-layer API
```

### Step 4: Confirm with User

Present the generated commit message to the user in a code block, then ask:

> 以上是本次改动的 commit message，是否确认提交？
> - **确认提交**：直接执行 `git add` + `git commit`
> - **修改 message**：告诉我需要调整的部分
> - **取消**：不执行提交

### Step 5: Execute Commit

Only after user confirms:

```bash
# Stage all changes
git add -A

# Commit with the generated message
git commit -m "<the generated message>"
```

If the user wants to modify the message, adjust accordingly and re-confirm before executing.

## Important Notes

- **Never commit without user confirmation**
- If changes span multiple unrelated areas, suggest splitting into multiple commits
- For merge commits or revert commits, use appropriate conventional format
- Keep the first line under 72 characters
- Body bullets should be concise but informative — one line each when possible
