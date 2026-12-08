# FileTree

- **Source:** packages/ui/src/FileTree/FileTree.tsx (also `FileTreeRow.tsx`,
  `ContextMenu.tsx`, `fileIcons.ts`, `icons.css`)
- **Story:** packages/ui/src/FileTree/FileTree.stories.tsx
- **Public export:** `FileTree`, `collectAllDirectoryKeys`
- **Variant axis (if any):** `state` with values `collapsed-root` |
  `all-expanded` | `with-selection` | `with-context-menu-open` | `long-names` |
  `icon-showcase`

> Container is 320 × 500 (from story decorator) with 1px semi-transparent
> border, `app.background` fill. Rows are 24px tall (`h-6`), indented 14px per
> depth level with an extra 4px gutter. Text is `text-sm`, color
> `app.foregroundMuted`. Chevron is a 14px Material Design "chevron_right"
> (rotated 90° when expanded). File icons are 16×16 raster SVGs (vscode-icons
> set, served from `/vscode-icons/*.svg`).

## Variants

### collapsed-root

- **Figma frame label:** `state=collapsed-root`
- **Approximate pixel size:** 320 × 500
- **Copy / text:** top-level entries only (from the sample FRC fixture
  `directoryListing`):
  - folder: `src`
  - folder: `vendordeps`
  - file: `README.md`
  - file: `build.gradle`
  - file: `gradlew`
  - file: `gradlew.bat`
  - file: `settings.gradle` (Directories sort first, then alphabetical.)
- **Colors:**
  - container background: `app.background`
  - row text (idle): `app.foregroundMuted`
  - row hover background: `app.backgroundOffset`
  - chevron: inherits `app.foregroundMuted`
- **Icons / vectors:** chevron right (Material `MdOutlineChevron_right`, 14px).
  File-type icons 16×16 — see `icon-showcase` variant for the full set.
- **Notes:** chevron only renders on directory rows. Rows have `rounded-sm`
  corners (2px). Tree has `outline: none`, `overflow: auto`, `py-1` (4px
  vertical padding).

### all-expanded

- **Figma frame label:** `state=all-expanded`
- **Approximate pixel size:** 320 × 500 (scrollable; content overflows)
- **Copy / text:** full FRC sample tree with every directory expanded. Nested
  structure:
  - `src/`
    - `main/`
      - `deploy/pathplanner/autos/CenterAuto.auto`
      - `java/frc/robot/`
        - `commands/` → `ArcadeDrive.java`, `AutoDrive.java`, `IntakeNote.java`,
          `ShootNote.java`
        - `subsystems/` → `DriveSubsystem.java`, `IntakeSubsystem.java`,
          `ShooterSubsystem.java`
        - `Constants.java`, `Main.java`, `Robot.java`, `RobotContainer.java`
    - `test/java/frc/robot/` → `DriveSubsystemTest.java`,
      `ShooterSubsystemTest.java`
  - `vendordeps/` → `REVLib.json`, `WPILibNewCommands.json`
  - top-level files: `README.md`, `build.gradle`, `gradlew`, `gradlew.bat`,
    `settings.gradle`
- **Colors:** same as collapsed-root.
- **Icons / vectors:** chevrons rotated 90° on expanded directories; open-folder
  icons on expanded directories.
- **Notes:** expanded rows receive class `expanded`, which swaps the folder
  background-image from `default_folder.svg` → `default_folder_opened.svg`.

### with-selection

- **Figma frame label:** `state=with-selection`
- **Approximate pixel size:** 320 × 500
- **Copy / text:** FRC sample with all directories expanded; `README.md` row is
  pre-selected.
- **Colors:**
  - selected row background: `interactive.activeBackground` (class
    `bg-interactive-active`)
  - selected row text: `app.foreground` (class `text-primary`)
  - focused ring: `interactive.focusBorder` (class `ring-interactive-focus`,
    1px)
  - all other rows: same idle styling as above
- **Icons / vectors:** same as all-expanded.
- **Notes:** selection changes both background and text color. The
  `WithSelection` story does not set focus, so render without a focus ring
  unless combining with keyboard focus.

### with-context-menu-open

- **Figma frame label:** `state=with-context-menu-open`
- **Approximate pixel size:** 320 × 500 tree, plus a floating ~180 × 170 menu
- **Copy / text:** FRC sample expanded. Right-click on `src` folder opens the
  menu. Menu items (from `WithContextMenu` story, directory case):
  - "New File"
  - "New Folder"
  - (separator)
  - "Rename"
  - "Delete"
- **Colors:**
  - tree: same as above
  - selected row (the right-clicked node) gets `interactive.activeBackground` +
    `app.foreground`
  - menu background: `app.background`
  - menu border: `app.border` (class `border-app-border`)
  - menu item text: `app.foregroundMuted` (inherits from tree root; menu uses
    default foreground otherwise)
  - menu item hover background: `app.backgroundOffset`
  - separator: 1px bar, `app.border` (class `bg-app-border`), with `my-1` (4px
    vertical spacing)
  - menu drop shadow: literal shadow (`shadow-lg`) — preserve as literal black
    rgba
- **Icons / vectors:** no icons on menu items.
- **Notes:** menu is portaled at `position: fixed`, `z-index: 50`,
  `min-width: 180px`, `rounded` (4px), `py-1`. Items use
  `px-3 py-1.5 text-left`. Disabled items get `disabled:opacity-50`.

### long-names

- **Figma frame label:** `state=long-names`
- **Approximate pixel size:** 320 × 500
- **Copy / text (from `LongNames` story):**
  - file at root:
    `extraordinarily-long-filename-that-should-definitely-overflow-and-get-ellipsized-at-the-row-boundary.txt`
  - folder: `folder-with-an-equally-long-name-for-stress-testing/`
    - same long filename as a child
- **Colors:** same as collapsed-root. All directories expanded.
- **Icons / vectors:** generic folder icon + `file_type_text` icon.
- **Notes:** labels use `truncate`
  (`overflow: hidden; text-overflow: ellipsis; white-space: nowrap`). Render
  with ellipsis at the row boundary — tooltip (native `title` attribute) holds
  the full path.

### icon-showcase

- **Figma frame label:** `state=icon-showcase`
- **Approximate pixel size:** 320 × 500 (list view)
- **Copy / text (from `IconShowcase` story, all directories expanded,
  directories sorted first then files, alphabetical within):**
  - special folders: `css/` (css folder icon), `img/` (images folder icon),
    `js/` (js folder icon), `public/` (public folder icon), `models/`, `views/`,
    `controllers/`, `templates/` (typed folders)
    - each with one leaf inside: `css/theme.css`, `img/banner.png`, `js/app.js`,
      `public/favicon.ico`, `models/user.js`, `views/home.html`,
      `controllers/api.js`, `templates/mail.html`
  - top-level files showcasing file-type icons:
    - `animation.gif` → image icon
    - `app.js` → JS icon
    - `config.json` → JSON icon
    - `favicon.ico` → favicon icon
    - `index.html` → HTML icon
    - `license.txt` → license icon
    - `logo.png` → image icon
    - `notes.txt` → text icon
    - `package.json` → npm icon
    - `readme.md` → markdown icon
    - `snap.jpg` → image icon
    - `styles.css` → CSS icon
- **Colors:** same as collapsed-root. Icon chips are full-color raster SVGs —
  not palette-tracking. Treat them as literal artwork from the vscode-icons set.
- **Icons / vectors:** 16×16 SVGs served from `/vscode-icons/<name>.svg`. For
  Figma, stand in with 16×16 rounded squares with a letter/glyph:
  - markdown (`.md`) → "M" chip
  - json (`.json`, generic) → "J" chip
  - npm (`package.json`) → "npm" red chip
  - js (`.js`) → yellow "JS" chip
  - css (`.css`) → blue "CSS" chip
  - html (`.html`/`.htm`) → orange "H" chip
  - image (`.png`/`.gif`/`.jpg`/`.jpeg`) → green landscape chip
  - favicon (`favicon.ico`) → blue globe chip
  - java (`.java`) → coffee cup chip
  - license (`license`, `license.txt`) → gold key chip
  - text (default) → gray "T" chip
  - folder closed (default) → gray folder glyph
  - folder open (expanded) → gray folder glyph with flap lifted Each chip is
    16×16 inside a 22×22 flex container (per `.file-tree-icon` CSS).
- **Notes:** icon class is driven by `getFileIconClass(fileName, isDirectory)` —
  special-cases `favicon.ico`, `package.json`, `license[.txt]`; otherwise maps
  extension → class name. Expanded directories swap to the `_opened` variant via
  the `.expanded` row class.

## Public shape

Props (name — type — description):

- `root` — `TreeNode` — the tree root. Only children of `root` render; `root`
  itself is not drawn.
- `selectedKey` — `string | null | undefined` — controlled selection. Omit for
  internal state.
- `expandedKeys` — `ReadonlySet<string> | undefined` — controlled expanded set.
- `defaultExpandedKeys` — `ReadonlySet<string> | undefined` — initial expanded
  keys when uncontrolled.
- `onSelect` — `(node: TreeNode) => void` — fired on click, arrow-key
  navigation, etc.
- `onOpen` — `(node: TreeNode) => void` — fired on double-click of a file, or
  Enter on a file.
- `onMove` — `(source: TreeNode, target: TreeNode) => void` — fires after a
  valid drop (target must be a directory, not self, not a descendant).
- `onRename` — `(node: TreeNode, newName: string) => void` — fires when rename
  is committed.
- `getActions` — `(node: TreeNode) => FileTreeAction[]` — supplies right-click
  menu actions.
- `dndDisabled` — `boolean | undefined` — disables drag-and-drop.
- `renameDisabled` — `boolean | undefined` — suppresses F2 rename flow.
- `autoFocus` — `boolean | undefined` — focus the tree root on mount.
- `class` — `string | undefined` — extra classes appended to the root.
