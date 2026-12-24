<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./packages/logos/week0.dev-dark.svg" />
    <img src="./packages/logos/week0.dev-light.svg" alt="week0.dev" width="400" />
  </picture>
</p>

<p align="center">
  <a href="https://week0.dev">week0.dev</a> · preview at <a href="https://preview.week0.dev">preview.week0.dev</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/license-MIT--0-blue?style=for-the-badge" alt="License: MIT-0" />
  <img src="https://img.shields.io/badge/rust-%23000000.svg?style=for-the-badge&logo=rust&logoColor=white" alt="Rust" />
  <img src="https://img.shields.io/badge/WebAssembly-654FF0?style=for-the-badge&logo=webassembly&logoColor=white" alt="WebAssembly" />
  <img src="https://img.shields.io/badge/SolidJS-2C4F7C?style=for-the-badge&logo=solid&logoColor=white" alt="SolidJS" />
  <img src="https://img.shields.io/badge/PRs-welcome-brightgreen?style=for-the-badge" alt="PRs welcome" />
</p>

This is a in development project for teaching FIRST programming

<p align="center">
  <a href="https://kennan.dev/lrd-discord">
    <img src="https://img.shields.io/badge/Join-Discord-5865F2?style=for-the-badge&logo=discord&logoColor=white" alt="Join our Discord" />
  </a>
</p>

# Development

## Requirements

- [Rust](https://www.rust-lang.org/tools/install) (with the `wasm32-wasip2`
  target: `rustup target add wasm32-wasip2`)
- [Node.js](https://nodejs.org/) (LTS)
- [pnpm](https://pnpm.io/installation)
- [just](https://github.com/casey/just#installation)
- [Git](https://git-scm.com/downloads) (with submodule support)
- [ImageMagick](https://imagemagick.org/download/) (for logo generation)
- [JDK 25](https://adoptium.net/temurin/releases/?version=25): We use JDK 25
  because it matches WPILib's pinned Java version and is also what the Gradle
  uses for all of our java projects. JDK file is probed at
  `/usr/lib/jvm/java-25-openjdk`; override with `WPILIB_JDK_HOME` or
  `TEAVM_JDK_HOME`.
- [FreeCAD](https://www.freecad.org/downloads.php) 1.0+ (only needed if you're
  regenerating the 3D models under `models/` — the `freecadcmd` binary must be
  on `$PATH`).
- [uv](https://docs.astral.sh/uv/getting-started/installation/) (same caveat —
  only needed for `models/generate.py`).

## Cloning

```sh
git clone git@github.com:week0-dev/week0.dev.git
```

If you clone without recursive, run

```sh
git submodule init
```

### Runtime bundles: pure local vs seed from R2

The JDK, WPILib, and practice-field libraries are shipped to the browser as
`bundle.tar.gz` artifacts, pulled at session start from the Cloudflare R2 bucket
backing `preview.week0.dev`. Two ways to wire them up for `just dev`:

```sh
# The build-bundles-local command builds every bundle from the sources
# inside the repo repo and stages them into the local miniflare R2 bucket.
just build-bundles-local

# Seed from R2: pulls the pre-built bundles from preview.week0.dev
# into the local miniflare R2 bucket.
just seed-local-r2
```

Both land the same tarballs into `web/.wrangler/state/v3/r2/` which get pulled
by the local worker's r2 config. Re-run after bumping a pin in
`packages/bundling/src/pins.ts`.

### 3D models

Hand-authored FreeCAD sources live under `packages/models/*.FCStd`. To
regenerate the glTF (`.glb`) files consumed by the web runtime:

```sh
pnpm --filter @week0/models build                  # writes packages/models/generated/*.glb
uv run packages/models/generate.py --clean         # wipe generated/ first
```

Meshes are deliberately coarse — tune with `--linear-deflection` /
`--angular-deflection` if you need finer output.

Models ship on the same KV-channeled R2 bundler as every other binary
dependency. `just bundle-local` picks up local `packages/models/generated/`
output, hashes it, and seeds miniflare R2 + KV under the `models` bundle kind.
The browser pulls `.glb` bytes from `/api/bundles/models/<sha>/<filename>`.

## Building

```sh
just # builds all our dependencies
just dev # runs a dev server on localhost:5173
```

# Readings

I've tried to design this with a research background

read
[influences](./content/units/99-behind-week0/02-project-philosophy/01-influences/body.en.mdx)

# Contributing

Contributions welcome! Approved changes will need to sign a CLA. Make an issue
and describe what you're working before you put in too much work.

## Translation

The biggest need we have is translations, particularly for languages often used
in FIRST such as: Spanish, Portuguese, Turkish, Simplified Chinese, and
Romanian. Please don't use machine translation.

## AI

All content, including lesson prose, sample code, starter code, and final
projects are hand written. AI is used for development. AI is used for scoped
"widgets" throughout the lessons, but not as a substitution for author voice.

This codebase is total slop right now as I push towards getting a feel for
exactly what actual content needs. When I'm confident I know the real
requirements of the system I intend to unslop module by module, particularly
editor, compiler, and runtime parts, as those are already clearly abstracted out
in ways to support the migration.

# Licensing

week0.dev is open source. The platform code is MIT-0 you can fork it, host it,
embed it, sell it, no strings attached. Lesson content is CC BY-NC-SA 4.0, which
keeps the curriculum free to share and adapt noncommercially with credit.

- **No license needed:** using the site with students (camps, teams, classes),
  or linking to any lesson.
- **Free with credit (lesson content, noncommercial):** copying or adapting
  lessons for things like team training docs or class handouts. Credit us and
  share your version under the same license:
  > Adapted from [week0.dev](https://week0.dev), licensed
  > [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)
- **Commercial license needed (lesson content only):** using our lesson content
  in a paid product (book, paid course, etc.). The platform itself has no such
  restriction.

Doing something we'd probably get behind, like a nonprofit program, community
event, or FIRST outreach? Reach out to `licensing@kennan.dev` and we'll work
something out, most likely for free.

## Your code is yours

You own the code you write on week0.dev. Use it on your robot, share it,
open-source it, whatever you want. Starter code we provide is MIT-0, so mixing
it into your project is no problem.

_Summaries below; the files in [LICENSES](./LICENSES) are what actually count._

## Content: [CC BY-NC-SA 4.0](./LICENSES/CC-BY-NC-SA-4.0.txt)

Lesson text, audio, and video. Share, translate, and remix freely as long as you
give credit, don't use it commercially, and share your version under the same
license. Embedded third-party videos belong to their owners.

## Code examples and platform: [MIT-0](./LICENSES/MIT-0.txt)

Starter code, examples, and the platform itself. Use any of it however you like
— no credit needed.

<!--Some starter code is adapted from the WPILib examples and stays under WPILib's [BSD-3-Clause](./LICENSES/BSD-3-Clause.txt) license. Those files are marked.-->
