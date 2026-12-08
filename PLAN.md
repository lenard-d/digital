# Digital Next: plan

Digital Next is a new desktop interface for the Digital logic simulator by Helmut Neemann.
It keeps the original simulation core and replaces the Swing interface.

## Goal

A modern, cross-platform desktop app for students who build and test digital circuits.
It must open and save the same `.dig` files as Digital v0.31, simulate them in the same way and pass the same tests.

## Chosen path

| Part | Choice | Reason |
|---|---|---|
| Shell | Electron | Runs on macOS, Windows and Linux with one code base. Native menus, file dialogs, file associations and dark mode come from the platform. Tauri would need a Rust layer and uses a different web engine on each OS (WebKit on macOS and Linux, WebView2 on Windows). The canvas and text rendering must look the same everywhere, so one engine (Chromium) is safer. |
| Interface | TypeScript, React, Vite | Requested stack. Type safety across the protocol. |
| Core | Java sidecar (option B) | The core has about 70,000 lines (`core`, `draw`, `analyse`, `testing`, `hdl`, `fsm`, `builder`). A TypeScript port could not reach feature parity and test parity in a reasonable time, and every port bug would change simulation results. The sidecar runs the unchanged core. File loading and saving use the original XStream code, so `.dig` compatibility is exact by construction. All 824 upstream tests keep running against the same code. |
| Java runtime | Bundled, trimmed with `jlink` | The user needs no separate Java. |
| Packaging | electron-builder | One config for macOS (`.app`, `.dmg`), Windows (NSIS) and Linux (AppImage, `.deb`). |

### Rejected options

- Swing with FlatLaf: ruled out by the user. It would also stay a macOS-only look.
- Full TypeScript port (option A): best long-term start time and no JVM, but too large and too risky for parity. The protocol is designed so that parts can move to TypeScript later, one capability at a time.
- Tauri: smaller bundle, but three different web engines and a Rust layer for process control.

## Architecture

```mermaid
flowchart LR
  subgraph Electron
    R[Renderer<br/>React canvas, palette,<br/>inspector, panels] <-- IPC --> M[Main process<br/>menus, dialogs, files,<br/>window state]
  end
  M <-- JSON lines<br/>stdin/stdout --> S[Java sidecar<br/>de.neemann.digital.next]
  S --> C[Unchanged Digital core<br/>load/save, model, tests,<br/>analysis, HDL, export]
```

- The sidecar owns each open document: the `Circuit`, its undo history and its file.
  The renderer never writes `.dig` XML. This prevents data loss.
- The renderer owns interaction: pan, zoom, selection, drag, wire drawing, keyboard.
  It sends high-level edits (`insertElement`, `moveSelection`, `insertWire`, `setAttributes` ...).
  The sidecar applies them with Digital's own `Modify*` classes, so the edit rules are the same as in Digital.
- The sidecar renders element shapes with Digital's own shape code into SVG fragments.
  Colors are CSS variables, so light and dark themes switch without a new render.
- Simulation runs in the sidecar. It sends frames with wire values and changed element shapes.
  Frames are limited to the display rate.

## Phases

1. Sidecar protocol, document model, SVG rendering, Electron shell, open and save.
2. Editor: palette with search, insert, select, move, wires, rotate, delete, copy and paste, undo and redo, inspector.
3. Simulation: run, stop, inputs, clocks, micro steps, measurement table and graph.
4. Tests: run embedded test cases, result view, test case editor.
5. Analysis: truth table, expressions, Karnaugh map, synthesis. Export: SVG, PNG, VHDL, Verilog.
6. Packaging: macOS app "Digital Next" (`de.lenard.digitalnext`), icon, `.dig` association, ad-hoc signing, Linux package.
7. Evidence: `FEATURES.md`, screenshots before and after, `REDESIGN.md`.

## Rules

- Do not change the file format. New app settings live in `~/.digitalnext.cfg`, not in `~/.digital.cfg`.
- Do not change core behavior. Core changes are allowed only to make code reusable without Swing, and the upstream tests must stay green.
- Keep the GPL-3.0 license and the copyright notices of Helmut Neemann.

## Bridge for external tools

Two functions connect Digital to external programs: the toolchain integration (FPGA tools such as
BASYS3) and the remote port used by Digital's assembler. Digital Next opens Digital's own window
for them in a separate process (`ClassicWindow`). All editors (truth table, state machine,
expressions, ordering, pin numbering, test case recording) are part of the new interface.

## Status (2026-12-06, second round)

| Measure | Result |
|---|---|
| Feature matrix | 140 rows: 67 same, 71 better, 2 bridge, 0 missing |
| Tests | 836 of 836 pass (upstream suite plus 11 sidecar tests and 1 compatibility test), checkstyle clean |
| UI tests | 7 Playwright tests in Electron, run off screen |
| File compatibility | Byte-identical saves for all example and test circuits (`CompatibilityTest`); same v0.31 test results for 330 examples and 9 own circuits after saving with Digital Next (`compat-check.sh`) |
| macOS app | `~/Applications/Digital Next.app`, `de.lenard.digitalnext`, ad-hoc signed, bundled Java 25 runtime, `.dig` association, PDF manual |
| Linux | AppImage and `.deb` built on macOS with a bundled Linux Temurin JRE. The `.deb` was unpacked in an Ubuntu 24.04 x64 container: the bundled Java runs the core, opens a circuit and passes its tests. The Electron window was not started on Linux. |
| Windows | NSIS installer built on macOS with a bundled Windows Temurin JRE; not run on Windows. |
| CI | `.github/workflows/digital-next.yml` builds and tests all three platforms natively; not run yet. |
