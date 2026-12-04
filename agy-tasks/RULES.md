# Rules for the Claude and Antigravity loop

Claude plans and checks. Antigravity (`agy`) writes the code. One task at a time.

## For Antigravity

- Do only the task you were given. No extra improvements.
- **Do not run terminal commands.** Nobody is there to approve them, so they are refused and your run ends with nothing. Only read and edit files. Claude runs the checks.
- Before changing a web page, read `AGENTS.md` and `DESIGN.md`.
- **No Git and no GitHub:** no `git` commands that change anything, no `gh`, no push, no pull request, no upload.
- Do not open or change `.env` files.
- Do not install or upgrade packages, and do not download files, unless the task says so.
- Do not delete files, unless the task names them.
- Never invent data. A missing file means "no data", never "no fire".
- If the task cannot be done, stop and say why. Do not work around a failing test or check.
- If a file changes while you work and you did not change it, another agent is writing here. Stop and say so.
- When finished, write `agy-tasks/reports/<task name>.md`: files changed, and what you did not do.

## For Claude

- Do not start while another agent is editing this folder.
- Before starting, tell the user which task is starting, so they do not give the same task to another Antigravity window.
- Start each task with `bash agy-tasks/run.sh <task name>`. It saves a backup first.
- After it ends, check the work yourself. The report is not proof.
- At most 2 fix tries for one task.
- **Stop and ask the user** when: 2 fix tries failed; a download, key, upgrade or deletion is needed; a design choice is the user's; or `QUEUE.md` is finished.

## Undo

Backups are in `Compressed/GeoHarmonix-backups`, outside the project. They leave out `.env` and installed packages.
