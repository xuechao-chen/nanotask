# NanoTask

Ultra-lightweight daily task management app that lives on the left edge of your screen.

![Windows](https://img.shields.io/badge/platform-Windows-blue)
![Tauri v2](https://img.shields.io/badge/Tauri-v2-orange)

## Features

- **Edge sidebar** — collapses to a 4px strip on the left screen edge, expands on hover
- **Daily timeline** — half-hour slots with configurable start/end hours
- **Multi-slot tasks** — drag-select time range to create tasks spanning multiple slots
- **Drag & resize** — drag task body to move, drag top/bottom edges to resize
- **Overlap layout** — multiple tasks in the same slot arranged in columns (Google Calendar style)
- **Pinned tasks** — non-time-bound task list at the top, collapsible
- **Date picker** — click the date header to navigate to any day
- **Right-click menu** — complete or delete tasks via context menu
- **Inline editing** — double-click any task title to edit
- **Customizable strip** — color picker + opacity slider for the collapsed sidebar
- **Dark theme** — minimal dark UI designed for ambient desktop use
- **Always on top** — stays visible over other windows, skips the taskbar

## Tech Stack

- **Frontend**: Vanilla HTML / CSS / JavaScript (no framework)
- **Backend**: Rust + [Tauri v2](https://tauri.app/)
- **Storage**: Local JSON files in `%APPDATA%/nanotask/`

## Project Structure

```
nanotask/
├── src/                    # Frontend
│   ├── index.html          # Entry HTML
│   ├── app.js              # Main application logic
│   ├── store.js            # Data layer (Tauri command wrappers)
│   ├── window.js           # Window expand/collapse control
│   └── style.css           # Dark theme styles
├── src-tauri/              # Rust backend
│   ├── src/
│   │   ├── lib.rs          # App entry, window setup, DWM config
│   │   ├── commands.rs     # Tauri commands (CRUD, window control)
│   │   └── main.rs         # Binary entry point
│   ├── Cargo.toml          # Rust dependencies
│   └── tauri.conf.json     # Tauri window & build config
└── package.json
```

## Data Storage

All data stored under `%APPDATA%/nanotask/`:

| File | Description |
|------|-------------|
| `config.json` | Settings (hours, strip color/opacity, etc.) |
| `data/tasks-YYYY-MM-DD.json` | Daily tasks with time slots |
| `data/global-tasks.json` | Pinned tasks (not time-bound) |

## Prerequisites

- [Node.js](https://nodejs.org/) (>= 18)
- [Rust](https://rustup.rs/) (>= 1.77)
- Windows 10/11 (x64)

## Development

```bash
# Install dependencies
npm install

# Run in development mode
npx tauri dev
```

## Build

```bash
# Build release installer
npx tauri build
```

Output installers in `src-tauri/target/release/bundle/`:
- `nsis/NanoTask_0.1.0_x64-setup.exe` — NSIS installer
- `msi/NanoTask_0.1.0_x64_en-US.msi` — MSI installer

## Usage

1. After installation, NanoTask starts as a thin strip on the left screen edge.
2. Hover over the strip to expand the timeline.
3. **Add task**: click or drag-select time slots, then type a title.
4. **Move task**: drag the task body up/down.
5. **Resize task**: drag the top or bottom edge.
6. **Edit title**: double-click the task.
7. **Complete / Delete**: right-click the task.
8. **Delete**: select a task (click), then press `Delete` key.
9. **Pinned tasks**: use the `+` button in the "Pinned Tasks" header.
10. **Switch date**: click the date in the header to open the date picker.
11. **Settings**: click the gear icon to configure hours and strip appearance.

## License

MIT
