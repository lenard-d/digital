# Digital Next

A modern desktop app for **[Digital](https://github.com/hneemann/Digital)**, the logic designer and circuit simulator by Helmut Neemann.
Digital Next keeps Digital's simulation core and file format and replaces the Swing interface with a new one for macOS, Windows and Linux.

![Digital Next, simulating a circuit in dark mode](docs/screenshots/after/2-simulate-dark.png)

## What is different

- **Edit like a modern editor:** drag parts from a searchable palette, drag wires from pins, branch from any wire, move parts with their wires attached, undo everything.
- **Properties next to the canvas:** no modal dialogs; every change applies at once.
- **Auto save:** a circuit or state machine with a file saves itself one second after the last change. **File > Auto Save** turns it off. **File > Revert to Opened Version** brings back the file as it was when you opened it; undo brings your changes back.
- **Simulation without extra windows:** values, timing diagram, terminal, keyboard, LED matrix, graphics card, VGA and RAM contents live in panels.
- **Tests and analysis in one place:** test results with expected and found values side by side; truth tables you can edit, minimized expressions, K-maps and a state machine editor.
- **Native app:** menu bar, shortcuts, tabs, dark mode, file association for `.dig`, bundled Java runtime.

The full comparison with Digital v0.31 is in [FEATURES.md](FEATURES.md). Design decisions are in [PLAN.md](PLAN.md), the redesign with before/after screenshots in [REDESIGN.md](REDESIGN.md).

## Compatibility

Digital Next reads and writes the same `.dig`, `.fsm` and `.tru` files as Digital.
Saving goes through Digital's own serializer, so a file saved in Digital Next opens in Digital v0.31 and behaves the same:

- `CompatibilityTest` saves every example and test circuit and compares the bytes with Digital's own save.
- `next/scripts/compat-check.sh` runs Digital v0.31's command line tests on circuits before and after saving them with Digital Next.

Digital Next uses its own settings files (`~/.digitalnext.cfg`, `~/.digitalnext-svg.cfg`), so it does not change the settings of an installed Digital.

## Download

Packages for macOS (Apple silicon), Windows and Linux are attached to the [releases](../../releases). A Java runtime is included.

| System | File | First start |
|---|---|---|
| macOS | `DigitalNext-<version>-arm64-mac.dmg` | See [Install on macOS](#install-on-macos). |
| Windows | `DigitalNext-Setup-<version>.exe` | Installs with one click for the current user. In the SmartScreen dialog, click **More info**, then **Run anyway**. |
| Linux (Ubuntu, Debian) | `digital-next_<version>_amd64.deb` | `sudo apt install ./digital-next_<version>_amd64.deb` |
| Linux (other) | `DigitalNext-<version>-x86_64.AppImage` | Make it executable and start it. |

### Install on macOS

The app needs a Mac with Apple silicon (M1 or newer). It does not run on Intel Macs.

1. Download `DigitalNext-<version>-arm64-mac.dmg` from the [releases](../../releases).
2. Open the DMG and drag **Digital Next** into **Applications**.
3. Open the app. macOS blocks it, because the app is not notarized by Apple. Click **Done**, not **Move to Trash**.
4. Open **System Settings > Privacy & Security**, scroll down and click **Open Anyway** next to Digital Next. Confirm with your password or Touch ID, then click **Open**.

After that, the app opens normally, and a double-click on a `.dig` file opens it in Digital Next.

Instead of steps 3 and 4, you can run this command once:

```sh
xattr -dr com.apple.quarantine "/Applications/Digital Next.app"
```

On macOS the app cannot install updates itself, because it is not signed with an Apple developer certificate. It shows a new version with a **Download** button. Install the new DMG the same way; steps 3 and 4 (or the command) are necessary again for each new version.

### Updates

The app checks the newest release on start and every 6 hours. On Windows and from the AppImage it downloads a new version in the background and installs it when you quit or click **Restart**. On macOS and with the `.deb`, it shows the new version with a **Download** button. **Check for Updates** in the menu checks at once.

## Build

Requirements: JDK 25, Maven, Node.js 22 and pnpm.

```sh
mvn -Pno-git-rev -Dgit.commit.id.describe=dev test   # upstream tests, sidecar tests, PDF manual
cd next
pnpm install
node scripts/build-sidecar.mjs    # Digital.jar with the sidecar, examples, manual
node scripts/build-runtime.mjs    # trimmed Java runtime for this platform
pnpm dev                          # run from source
pnpm test && pnpm test:e2e        # unit tests and UI tests (the UI tests run off screen)
pnpm dist:mac | dist:win | dist:linux
```

Cross-builds download the Java runtime of the target platform first, for example `node scripts/build-runtime.mjs windows-x64`.
The GitHub workflow [`.github/workflows/digital-next.yml`](.github/workflows/digital-next.yml) builds and tests all three platforms natively; a tag `next-v*` creates a draft release.

## How it works

```
Electron (React, TypeScript)  <-- JSON lines -->  Java sidecar  -->  Digital's core (unchanged)
canvas, palette, panels                           next/ package      simulation, tests, analysis,
                                                                     HDL, export, file format
```

The interface lives in [`next/`](next). The sidecar is the package `de.neemann.digital.next` in the Maven project. See [next/README.md](next/README.md) for the code layout.

## License and credits

Digital Next is licensed under the [GNU General Public License v3.0](LICENSE), like Digital.
The simulation core, the components, the examples and the documentation are the work of Helmut Neemann and the Digital contributors.
Digital's original README is in [README-Digital.md](README-Digital.md).
