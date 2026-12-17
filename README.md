# Project Tracker

A personal dashboard for Work and Personal projects. Built with HTML, CSS and JavaScript modules. No build step or package installation is required.

## Run locally

From the repository root, with Python 3 installed, run

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [localhost:8000](http://localhost:8000) in a modern browser. Use the same address and port each time. Opening the HTML file directly can block JavaScript modules.

## Using the tracker

- **Quick Add** starts with a project from the current section. Use **Add project** to assign the task to more projects. You can also start a project or capture an idea.
- **Today & Upcoming** summarizes overdue work, today’s deadlines and the next six days for the selected section. Choose a populated group to open its first item or **View all** for the complete list.
- The dashboard remembers card or compact view separately from tracker data in this browser. **Clear filters** resets the search, filters, totals selection and latest-five limit within your current section. When more than five projects match, shortcuts to the five most recently updated appear below the list.

- Select **New project** and enter a name, or choose a **Captured idea** to fill in the name and description. Saving converts the idea to a project and removes it from the Ideas list. The section defaults to the selected section or Work in All. Change it if needed. The start date defaults to today for a new project. To change dates on an existing project, open it and choose **Edit dates**. Expand **More details** for description, status, priority, goal, success criteria, tags and notes. Collapsing the section keeps your entries.
- Select a project name to view its dated activity, edit it, add notes, duplicate it or archive it. Copies start with a new history and Not started status.
- Change status directly on a card or list row. Reopen returns a completed project to In progress.
- Search project names, descriptions, notes and tags. Matching tasks appear once below the filters, even when assigned to several projects. Filter by status, priority, tag and inclusive target dates. Sort by last update, target date, priority or name. Recently updated shows the five most recent matches.
- All, Work and Personal determine dashboard counts. List filters and search leave the counts unchanged. Total active includes completed projects. Due soon includes unfinished projects due today through seven days ahead, using local calendar dates. Earlier dates are overdue.
- Archived projects are excluded from the dashboard. Open **Archived** to restore a project with its history or permanently delete it after confirmation.

Use **Move to Completed** on a completed project to hide it from the main dashboard. Open the **Completed** total to find it, then choose **Show on dashboard** or **Reopen** to bring it back. Its tasks and project history stay with the same project.

Select any dashboard total to see every matching project in the current section. This clears search, filters and the latest-five restriction. Use **Total active** or **Clear filters** to return to the full list.

## Project workspace

Open a project to work directly in **Checklist**. Goals and guides are optional. On narrow screens, **Goals & details** jumps past the checklist. Expand **Overview** for the project description, objective and success criteria, **Guide** for shortcuts to each goal’s instructions, **Notes** for notes and activity, or **Calendar** for the project’s dates in chronological order. These panels use the same records as the checklist and main calendar.

## Import Tasks

Open a project or its **Goal → Checklist** and select **Import Tasks**. The header **Import** button is for tracker JSON backups.

1. Choose **Paste Task List** (List or CSV), or **Upload Task File** for a UTF-8 `.txt`, `.md` or `.csv` file. Use up to 500 entries and 10,000 source lines per preview. Files are limited to 1 MiB.
2. Choose **Preview Tasks**. Pick a project and optionally a goal. The starting project or goal is selected automatically.
3. Edit titles and completion boxes. Expand each row for description, priority, status and due date. Use the arrows, Remove or Add task to adjust the list.
4. Resolve ambiguous lines and duplicates. Select **Import Tasks** to append the ready entries in one save. Cancel leaves saved work unchanged. Going back to the input and generating a new preview starts over from the source.

Example list

```text
1. Collect footage
   Sort clips by location.
2) Design homepage
- [x] Confirm photo permissions
* [ ] Review mobile layout
```

Each numbered, bulleted, checkbox or plain text line becomes a task. Blank lines are ignored. Checked items start completed. Review indented lines before importing. For indented prose you can also choose **Append to parent description**. Markdown # headings are shown as skipped lines that can be included. For an indented list choose **Separate task** or **Subtask**. A subtask needs its parent earlier in the batch. Each counts separately and parent completion never changes the children. Deleting a parent keeps its subtasks.

Example task CSV

```csv
title,description,status,priority,due_date,completed
Collect footage,"Review clips, choose openers",In progress,High,2027-01-05,false
Review layout,,,,,true
```

Only the title column is required. Optional fields default to an empty description, Not started, Medium priority and no due date. Supported statuses are Not started, In progress, On hold and Completed. Priorities are Low, Medium and High. Dates use YYYY-MM-DD. Completion accepts true/false, yes/no and 1/0. If both status and completion are specified, they must agree. Quoted fields can contain commas, newlines or doubled quotes. Fix errors using the reported source line and preview again.

Duplicate checks ignore case, surrounding spaces and differences in repeated whitespace. They compare incoming titles with each other and with all tasks in the destination project, including other goals. Choose Skip duplicate, Import separately or Edit title. Nothing is automatically merged. Saved tasks keep their own IDs, timestamps, completion and project or goal links. A failed save leaves the preview available to retry.

Parsing and preview work locally. Under a row's details, optional **Suggest with AI** lets you review one title before sending a confirmed request. Suggestions can update a draft description, priority and due date. Goal grouping is advisory. The file and remaining rows are never sent automatically.

## Goal planning

Open a project and choose **Add goal**. The original project objective stays editable. **Use objective as success criteria** copies it into a draft without changing the original. Each goal has a description, motivation, success criteria, status, priority, optional date and timestamps.

- **Overview** shows the goal and its next action. Edit, duplicate or archive from here. Open Archived goals inside the project to restore a goal. Archived goals and their checklist deadlines leave scheduling views. Their tasks still count toward project progress.
- **Checklist** lets you add a title quickly or assign an existing general project task. Select a title to edit notes, due date, priority or assignment. Choose General project task to detach it. Use the arrows to reorder items. Completed rows stay visible unless you select Hide completed. Open More for move and delete actions.
- **Guide** presents ordered steps. Enter a step title and optionally add instructions, an expected outcome, duration and resource links. Enter one HTTP or HTTPS link per line. Link a step to a checklist item to complete or reopen the same task from either view. The next unfinished linked step is highlighted. Removing or moving the task to another goal preserves the instructions as information.
- The bar shows completed checklist items divided by all items, with the task count and a percentage rounded to one decimal when needed. Empty checklists show **No tasks yet**. At 100%, review the success criteria and explicitly mark the goal complete. Guide steps add no extra progress. Each task belongs to at most one goal and counts once per project.
- **Suggest a plan** is optional. Review or redact the description and success criteria, preview the exact request, then confirm one Gemini call. Select and edit individual action and instruction pairs before saving. Unselected proposals are discarded. Manual planning works with AI disabled.

## Tasks and milestones

Select a project name and use **Add task** or **Add milestone**. Select an item title to edit or delete it. Permanent deletion requires confirmation. Tasks use the same statuses and priorities as projects. Tasks and milestones can be saved without a date. Add a date later to put them on the calendar. Completing an item records the completion time and reopening clears it.

Type a title in **New task** and press Enter to add it and keep typing. Choose **Add task** for the full form, or edit the task later.

Check or uncheck a row to save completion immediately. Use Edit to change its details and More for keyboard-accessible move and delete actions. The project task array sets project order, and position sets order within a goal. Hidden rows still count. Progress counts completed active tasks divided by all active tasks. Each unique task counts once, including unassigned tasks and individual recurring occurrences. Projects without tasks show **No tasks yet**. Milestones and the independently editable project status do not affect this calculation. Archiving keeps the entire project together. Duplication resets completions and creates fresh IDs.

Use **Add task** or edit an existing task to manage its **Projects**. The current project is selected when you add a task from its checklist. Use **Add project** to search active projects and select additional assignments. A shared task has one title, description, priority, deadline, recurrence, and completion status. Project tags open the corresponding project.

Use **More → Remove from project** to keep the task in its other projects. **Undo** restores the assignment. **Delete task** prompts before deleting the shared record everywhere. If you delete a project, tasks assigned elsewhere survive. A goal or parent-task link in the removed project is cleared when its task moves to a different owning project. Tasks require at least one project.

Switch between **List**, **Kanban**, and **Table** in project and goal checklists. The tracker remembers the last view on this browser. Search, status, priority, and **Hide completed** apply across views in the current checklist.

- **List** keeps the checklist, completion checkboxes, manual ordering, and task actions.
- **Table** sorts by task name, status, priority, or due date. Choose **Edit inline** to update a name or status. Use **Save** or Enter to apply a name edit, and **Cancel** or Escape to discard it. Pure name changes offer **Undo** after saving. Pending edits stay available when you switch views or reopen the checklist in the same session.
- **Kanban** groups tasks by status. Use a card’s status menu on any device, or drag its handle to a different column with a mouse. A failed save leaves the task in its previous column and offers **Retry**. Completion follows the same recurrence rules as List.

Choose **Remove tasks** to select several tasks by checkbox, or choose **Select all** for the visible checklist. Archived tasks and hidden completed tasks are excluded. Review the selection with **Remove selected**, then choose **Delete permanently**. Permanent deletion removes each selected task from every assigned project and linked goal.

Use **More → Archive task** to exclude a task from progress and scheduling while keeping its completion state and guide links. Open **Archived tasks** and select **Restore task** to include it again. Archiving a goal alone keeps its tasks in project progress.

Choose **Repeat** and a due date for daily, weekly or monthly tasks. Completing a task creates one successor based on its scheduled date, even when that date has already passed. Monthly schedules clamp to the last available day and return to the original day when possible. Reopening and completing the same occurrence again does not create another successor. Select **None** to stop future generation. Existing occurrences remain, including any already scheduled. Copies and templates take one task per series.

## Calendar, upcoming work and timeline

- **Calendar** shows Monday–Sunday weeks or full months. Use the arrows and Today, or the mobile agenda. Select an event to open its source. Saving a task or milestone from the calendar returns to the same period. Removing its date removes the event and keeps the record. Goal deadline and Checklist deadline entries appear once each. Status and priority apply to the event. Open milestones use Not started and inherit project priority. Search, tags and target ranges apply to the parent project. Dates use the local calendar.
- **Today & Upcoming** groups unfinished project and goal deadlines, checklist items, tasks and milestones into overdue, today, tomorrow and days two through six from today. Complete tasks directly. An unfinished child remains visible even when its parent is completed. Archived projects and their children are excluded.
- **Timeline** groups overlapping projects by section. Use **Fit all** for the full span, **Today** for the current month, or the month controls. Select a row to open details. Missing dates appear separately. The editor rejects reversed ranges.

## Ideas and templates

**Capture** needs only a title. Open **Ideas** to edit, delete or convert an idea into a Work or Personal project. Conversion saves the new project and removes the idea in the same write.

Open a project and choose **Save as template**. Review the name, description, tags, task setup, and milestones before saving. Task notes and project history are omitted. To retain guide instructions and links, select **Include guide instructions and links**. The original project stays independent.

In **New project**, choose a **Project template** or leave **Blank project** selected. You can also choose **Use template** or preview tasks in **Templates**. Expand **Review tasks and deadlines** to edit or discard draft tasks before saving. Copies receive fresh IDs, remap checklist links within the new project, and start incomplete. Shared tasks become independent tasks assigned only to the new project.

Fixed templates keep their dates. Relative templates shift deadlines when you change the start date, while leaving individually edited deadlines and undated tasks as entered. Template edits and deletions leave projects already created from them intact. **Undo** can restore a deleted template.


## Built-in help

Select **Help** beside AI assistant, type a tracker question and press Enter, or browse topics. Answers use local keyword matching and work offline once the page has loaded. Help never reads projects, sends questions to a provider or uses an API key. Closing the dialog clears the conversation.

## Storage and backups

Projects stay in localStorage in this browser profile and origin. They do not sync across devices. Clearing site data or ending private browsing can erase projects. Export backups regularly.

The storage key remains `project-tracker.v1`. Versions 1–4 upgrade in memory to schema 5. Each task is stored once with its stable ID. Projects store ordered task IDs, and existing tasks retain their original assignment. The first persistent write keeps a migration snapshot in the same browser using the key suffix `.original`, `.v2-original`, `.v3-original` or `.v4-original` as applicable. Earlier copies are preserved. Existing IDs, completion records and project relationships remain intact. Unknown task creation and update dates are left null. New task records include timestamps and optional parent task IDs. If the write fails the original remains unchanged. Close older tabs before editing. Application versions supporting schema 4 or earlier cannot read schema 5. Earlier builds with stricter validation may reject data containing undated milestones or guide steps with blank instructions or outcomes.

**Export** downloads version 5 JSON including projects, goals, guide steps, checklist links, notes, archives, activity, tasks, milestones, recurrence, ideas and templates. JSON and CSV filenames use the local calendar date. CSV includes project rows only. Formula-like fields are prefixed with an apostrophe for spreadsheet safety. Neither format includes AI credentials or quota counters.

**Import** accepts versions 1 through 5 of tracker JSON. Versions 1–4 use embedded project tasks. Version 5 uses a shared task list and ordered project task IDs. Import rejects files that mix those layouts. Review counts and conflicts first. Task and milestone counts cover projects, including archived ones. Templates are counted separately.

- **Merge** adds new records, skips identical ones and keeps local versions on ID conflicts. The preview lists additions, identical records and conflicts. Each template and its children form one unit. Projects connected by shared tasks or a recurrence series are considered together. A conflict anywhere in that unit skips the entire incoming unit. A converted idea cannot be merged back while its resulting project is present.
- **Replace all** opens a confirmation. Choose **Confirm replacement** to proceed or **Cancel** to return to the review. Before writing, the tracker tries to keep one previous snapshot at `project-tracker.v1.recovery`. Download it from **Export → Download recovery JSON** and import that file to restore it. If the copy fails, download the current JSON before deciding whether to proceed. Recovery copies share browser storage and do not replace external backups.

Storage is limited. If reading fails, the app warns that work is temporary and leaves the original untouched. Export temporary work before leaving. Task and goal edits, idea conversion and imports require working persistent storage. A failed persistent write leaves the previous data in place. On localhost or HTTPS, browsers with Web Locks serialize tracker writes across cooperating tabs. Each writer compares the current stored bytes with its loaded snapshot inside the exclusive lock. This covers migration copies and backup replacement. A busy writer can be retried. Browsers without Web Locks can read and export data, but persistent writes require a browser with Web Locks. Close tabs running older tracker builds before editing. Those builds do not participate in locking.

A change from another tab displays recovery actions without closing the editor. **Download working JSON** exports this tab’s working records. **Download editor fields** saves the current input values for manual reference, including incomplete edits. For an importable backup containing a valid draft, submit the editor and choose **Download attempted save** after the conflict message. **Download latest saved JSON** exports the other tab’s persisted version. **Reload latest** asks before discarding local edits. A stale tab must reload before writing again, even when it edited a different project. Compare backups before choosing which edits to reapply.

If a save fails, keep the editor open. For a quota or permission error, export your work and resolve browser storage access or capacity before retrying. Existing migration copies are retained. If replacement fails after the recovery copy succeeds, the active records are still available and the recovery copy contains the pre-replacement records.

## Optional AI planning assistant

The static server above supports the full tracker without AI. To use the assistant, stop that server and run the following from the repository root with Python 3.11+ and system time zone data.

```sh
python3 -m server.server
```

Keep using [localhost:8000](http://localhost:8000) to retain access to the same browser data. The server listens on loopback only. Use it locally, without port sharing or public exposure. The assistant starts disabled.

### Free-only setup

1. Check [Google's billing rules](https://aistudio.google.com/docs/billing), [Gemini 3.5 Flash-Lite pricing](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite) and [active quotas](https://aistudio.google.com/rate-limit). Use only a dedicated, eligible Free Tier project without a billing account, payment method or paid credits. Do not share its quota with other apps. If free access or limits are unclear, leave AI disabled.
2. Set server environment variables in a private terminal or process manager. Supply `GEMINI_API_KEY` through a secret manager or a hidden Bash prompt such as `read -rs -p 'Gemini key: ' GEMINI_API_KEY; export GEMINI_API_KEY`. Never paste a key in the browser, repository, command history or a log.
3. Set `AI_FREE_RPD`, `AI_FREE_RPM` and `AI_FREE_TPM` to the verified integer daily request, per-minute request and per-minute token limits. Set `AI_FREE_TPD` if there is a daily token cap. Only after verification set `AI_FREE_TIER_CONFIRMED=1` and `AI_ENABLED=1`. Export these values to the server process and restart it. Leave AI off if additional provider restrictions cannot be enforced.
4. Open **AI assistant** and check the displayed allowance. The app cannot independently verify a key's billing status or guarantee provider billing behavior. Terms and quotas can change. Recheck periodically and disable AI if eligibility changes.

Only the fixed Gemini model receives confirmed requests. No external tools, model fallback or automatic retries are used. The preview is assembled on the local server. Check the complete body before sending. Google may use free-tier content to improve products. Avoid confidential information. Notes, other projects and activity are excluded. Review drafts in the project editor, then save explicitly. Plan suggestions can include editable task and milestone drafts. Discard unwanted items before saving the project. Summaries and next steps can be added as notes.

### Limits and recovery

- `AI_DAILY_LIMIT` defaults to 10 and can be lowered to 1–9. The smaller configured provider allowance wins. One attempt per 60 seconds, at most 3,000 input characters, 7,000 serialized UTF-8 bytes and 800 output tokens. The server budgets 8,192 tokens per attempt and requires at least that many per minute. Failed attempts still count. The provider connection uses a 20-second timeout.
- Usage, last request, reset, provider blocks and reminder state are in `~/.project-tracker/usage.sqlite3`, outside the served files. Keep this durable file across restarts. It contains no project content or key. All clients of this server share it. Separate servers on different devices cannot coordinate limits.
- Daily usage resets at midnight Pacific time. `AI_REMINDERS` defaults to `75,90` percent. 100% is always included. The panel checks on opening, after an attempt, or when you select **Check usage**. After a reset, review and confirm a fresh request.
- Daily provider exhaustion blocks calls through reset. If a rate limit or access failure has no definite reset, requests stay blocked until manual verification. After the next Pacific midnight and only after confirming a new provider period, free eligibility and available quota, run `python3 -m server.usage` with the same environment and follow its prompt. This releases an uncertain provider block without resetting counters. Never clear the database to bypass a limit.
- To disable AI, unset `AI_ENABLED` and restart. No tracker data migration is needed.

Run the isolated server checks with `python3 -m unittest discover -s tests`. They use temporary databases and simulated responses.

## Checks

Run `node --test tests/*.mjs` with Node.js 24.5+ for project, shared-task, migration, date, recurrence, template, timeline, backup and bulk task checks. Node is only needed for these checks. Run `python3 -m unittest discover -s tests` for server tests. Browser checks should use an isolated profile so they cannot change saved projects.

For browser tests, install Playwright Core and a compatible Chromium separately, then run the following from the repository root with Node.js 24.5+ and Python 3.11+.

```sh
python3 tests/browser/run.py /absolute/path/to/playwright-core/index.mjs /absolute/path/to/chromium
```

The runner starts the static HTTP server and the tracker handler on temporary loopback ports. Each host runs at 1440×900, 1280×800, 390×844, 320×700 and 768×1024 in fresh Chromium contexts. Tests use synthetic projects, disposable downloads and simulated assistant responses. The standalone file-backed check is also available with `node tests/browser/task-views.mjs` and the same two path arguments.
