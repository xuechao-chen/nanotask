# NanoTask Design Document

## Overview

NanoTask is an ultra-lightweight daily task management app for Windows. It presents a timeline sidebar that hides as a thin strip on the left edge of the screen, expanding on hover to show a half-hour-granularity daily schedule.

## Core Requirements

1. Windows desktop app (Tauri)
2. Daily timeline with 30-minute slots, configurable start/end hours
3. Two-state window: collapsed (4px strip) ↔ expanded (auto-width timeline)
4. Task operations: add, delete, complete, drag-to-reschedule
5. Dark theme, local JSON file storage

## Window Behavior

### Collapsed State
- Fixed to left edge of screen, 4px wide, full screen height
- Always-on-top, no decorations, transparent background, skip taskbar
- Displays as a subtle semi-transparent bright vertical line

### Expanded State
- Triggered by mouse entering the 4px zone
- Width: `max(280px, calculated from longest task title)`, capped at 500px
- Collapses 300ms after mouse leaves (configurable)
- Expand/collapse uses CSS transition, ~200ms

### Tauri Window Config
- `always_on_top: true`
- `decorations: false`
- `transparent: true`
- `skip_taskbar: true`
- Dynamic `set_size()` and `set_position()` for expand/collapse

## Timeline UI

### Layout
```
┌──────────────────────────┐
│  NanoTask    ⚙  📅       │  ← Header: app name + settings + date
├──────────────────────────┤
│ 08:00 ─────────────────  │
│ 08:30 ─── Write report ✓ │  ← Completed: strikethrough + faded
│ 09:00 ─── Team meeting ─ │  ← Active: highlighted
│ 09:30 ─────────────────  │  ← Empty: clickable to add
│ ...                      │
│ 22:00 ─────────────────  │
└──────────────────────────┘
```

### Interactions
- Empty slot click → inline input, enter to create task
- Task click → toggle complete/incomplete
- Task right-click → context menu (delete)
- Task drag → move to another slot
- Red horizontal line indicates current time

### Visual Style (Dark Theme)
- Background: `#1a1a2e`
- Time labels: `#6c6c8a`
- Task text: `#e0e0e0`
- Current slot: 2px bright left border
- Completed: `#555` + strikethrough

## Data Model

### Storage Location
`%APPDATA%/nanotask/data/`

### Daily Task File (`tasks-YYYY-MM-DD.json`)
```json
{
  "date": "2026-03-09",
  "tasks": [
    {
      "id": "a1b2c3",
      "slot": "09:00",
      "title": "Team meeting",
      "completed": false,
      "createdAt": "2026-03-09T08:45:00"
    }
  ]
}
```

### Config File (`config.json`)
```json
{
  "startHour": 8,
  "endHour": 22,
  "collapseDelay": 300,
  "expandWidth": 280
}
```

## Technical Architecture

### Stack
- **Backend**: Tauri (Rust) — window management, file I/O
- **Frontend**: Vanilla HTML/CSS/JS — no framework needed for this complexity
- **Storage**: JSON files on disk

### Project Structure
```
nanotask/
├── src-tauri/
│   ├── src/
│   │   ├── main.rs       # Window creation and config
│   │   ├── commands.rs   # Tauri commands (file read/write)
│   │   └── lib.rs
│   ├── Cargo.toml
│   └── tauri.conf.json
├── src/
│   ├── index.html
│   ├── style.css
│   ├── app.js            # Main logic: timeline render, interactions
│   ├── store.js           # Data: read/write via Tauri commands
│   └── window.js          # Window control: expand/collapse
├── package.json
└── docs/
```

### Key Decisions
- No frontend framework — vanilla JS sufficient for timeline UI complexity
- Window control via `@tauri-apps/api/window` (`setSize`, `setPosition`)
- Data flow: Frontend JS → Tauri command → Rust file I/O → response
- Drag & drop via native HTML5 API
