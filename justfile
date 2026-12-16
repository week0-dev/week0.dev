set shell := ["bash", "-euo", "pipefail", "-c"]

# Full bootstrap: deps → codegen → teavm artifacts → ristretto cores
# → local miniflare R2 seed. After this, `just dev` runs the full
# stack with no network for the browser side.
#
# Requires R2 creds in web/.dev.vars (R2_ACCESS_KEY_ID /
# R2_SECRET_ACCESS_KEY) — both the teavm compile artifacts and the
# ristretto runtime cores live on R2 and are pulled fresh each
# bootstrap. If you're actively editing crates/runtime/, run
# `just build` instead of `just stage-ristretto` to use your local
# build rather than the committed pin from R2.
default: install codegen stage-teavm stage-ristretto
    @printf '\n\033[32m✓ bootstrap complete.\033[0m'
    @printf '\n\033[32m✓ Remember to seed local dependencies.\033[0m'
    @printf '\n\033[32m✓ bootstrap complete.\033[0m'

# --- Logging helper -----------------------------------------------------
# Section banner. Called at the top of each recipe body.
_section MSG:
    @printf '\n\033[36m━━ %s\033[0m\n' "{{MSG}}"

install:
    @just _section "Installing JS deps"
    @pnpm install

# Regenerate derived content/* sources (lesson id union, etc). Cheap;
# re-run whenever a lesson folder is added or renamed.
codegen:
    @just _section "Codegen (lesson ids)"
    @pnpm --filter @week0/metadata codegen

# Integration tests. Today just cargo (`runtime`'s component glue can't
# be instantiated by the default test harness — its WIT `host::log`
# import is unsatisfied — so tests live in `tests/` and run on the
# host, where the component module is cfg'd out and only pure helpers
# compile; `profile` is a host-only tool and is excluded). Future
# Java integration tests exercising teavm → JDK → ristretto together
# land here too.
#
# NOT run by the deploy-gating `ci.yml` — this is site-independent
# correctness, not a deploy signal. CI runs it from the
# `integration-tests` job in `.github/workflows/bundles.yml` after
# the publish matrix has pushed fresh bundles to R2.
test:
    @just _section "Integration tests"
    cargo test --workspace --exclude profile

# End-to-end playground pipeline test (teavm → JDK → ristretto) running in
# Node via vitest's browser resolve conditions. First run downloads the real
# JDK tarball to web/.cache/bundles/; warm runs reuse it.
#
# Defaults to the preview deploy's /api/bundles proxy; override with
# JDK_BUNDLE_URL=<direct url> when the deploy is stale or unreachable.
test-pipeline:
    @just _section "Pipeline tests (teavm → JDK → ristretto)"
    pnpm --filter week0-web test:pipeline

# Full compile-and-run bench across workloads (hello / loops / classloader),
# cold + warm, prints a markdown timing table. Runs in the same browser mode
# as test-pipeline so numbers match what the production worker sees.
# To get a wasm sampling profile, run headful and attach Firefox DevTools:
#   pnpm --filter week0-web test:bench --browser.headless=false
bench-pipeline:
    @just _section "Pipeline bench"
    pnpm --filter week0-web test:bench

# Standalone Vite dev app at packages/execution/dev — plain textarea +
# Run button + per-phase timings. For wasm profiling in Firefox: open
# http://localhost:5174, DevTools → Performance → record → click Run.
# Requires web/.cache/bundles/jdk-*.tar.gz (seed via `just test-pipeline`).
profile:
    @just _section "Execution profiler (:5174)"
    pnpm --filter @week0/execution-dev dev

# All bundle pipeline steps are subcommands of the `bundling` CLI
# (packages/bundling). Pins live in packages/bundling/src/pins.ts;
# local + CI invoke the same code. R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY
# from env or web/.dev.vars.

# Stage pinned teavm-javac artifacts from R2 → packages/webassembly/teavm-compiler/dist.
# Also merges the Corretto compile-classlib fragment from R2 if present —
# that's what gives teavm-javac Scanner and the rest of Corretto's java.base
# at compile time. Fresh clones get both in one step.
stage-teavm:
    @just _section "Staging teavm compiler + Corretto classlib"
    @pnpm tsx packages/bundling/bin/cli.ts stage-teavm

# Build teavm-javac from vendor/teavm-javac submodule using JDK 25.
# Produces compiler.wasm + classlib bins into packages/bundling/dist/teavm/<pin>/
# AND stages them into packages/webassembly/teavm-compiler/dist/ for local use.
# First run downloads OpenJDK 25 langtools from GitHub (~100 MB) — cached by
# Gradle afterwards. Subsequent runs are ~1 minute.
build-teavm-wasm:
    @just _section "Building teavm-javac (vendor/teavm-javac → wasm)"
    @pnpm tsx packages/bundling/bin/cli.ts build-teavm

# Back-compat alias — same as build-teavm-wasm. Kept because muscle memory
# still says `just build-teavm`.
build-teavm: build-teavm-wasm

# Push locally-built teavm artifacts to R2 under teavm/<pin>/.
upload-teavm:
    @just _section "Uploading teavm artifacts → R2"
    @pnpm tsx packages/bundling/bin/cli.ts upload-teavm

# Build the Corretto-derived JDK runtime bundle into
# packages/bundling/dist/jdk/<pin>/bundle.tar.gz.
build-jdk-bundle:
    @just _section "Building Corretto JDK runtime bundle"
    @pnpm tsx packages/bundling/bin/cli.ts build-jdk

# Build the WPILib runtime bundle from the vendored allwpilib submodule
# via Gradle. Produces packages/bundling/dist/wpilib/<pin>/bundle.tar.gz
# with wpilibj / wpimath / wpiutil / hal jars (JNI artifacts filtered).
# Upstream Gradle needs network access to frcmaven + Maven Central the
# first time; after that Gradle's own cache keeps it offline.
build-wpilib-bundle:
    @just _section "Building WPILib runtime bundle (Gradle in vendor/allwpilib)"
    @pnpm tsx packages/bundling/bin/cli.ts build-wpilib

# Build the first-party practice-field runtime bundle. Gradle project at
# packages/practice-field/java/ whose native methods are implemented as
# ristretto intrinsics in crates/runtime/src/component/intrinsics/.
# Produces packages/bundling/dist/practice-field/<pin>/bundle.tar.gz.
build-practice-field-bundle:
    @just _section "Building practice-field runtime bundle (Gradle in packages/practice-field/java)"
    @pnpm tsx packages/bundling/bin/cli.ts build-practice-field

# Build the Corretto-derived compile classlib fragment
# (packages/bundling/dist/jdk/<pin>/classlib.bin.gz) and upload to R2.
# Downstream `stage-teavm` picks it up automatically.
# Requires `build-jdk-bundle` to have extracted work/jdk/<pin>/ first.
upload-compile-classlib:
    @just _section "Uploading Corretto compile classlib → R2"
    @pnpm tsx packages/bundling/bin/cli.ts upload-compile-classlib

# Local-only: build the Corretto compile classlib fragment and merge
# it into the staged compile-classlib-teavm.bin without touching R2.
# Use when iterating on the stripper and you want the dev server to
# see the change without an upload round-trip.
#
# SKIP_CORRETTO_APPEND=1 keeps stage-teavm from pulling the stale R2
# Corretto blob while we're about to replace it locally.
stage-classlib-local: build-jdk-bundle
    @just _section "Building + staging Corretto classlib (local)"
    @SKIP_CORRETTO_APPEND=1 pnpm tsx packages/bundling/bin/cli.ts stage-teavm
    @pnpm tsx packages/bundling/bin/cli.ts build-classlib-jdk
    @pnpm tsx packages/bundling/bin/cli.ts stage-classlib

# Push locally-built runtime bundles to R2. Idempotent; skips existing pins.
upload-bundles:
    @just _section "Uploading runtime bundles → R2"
    @pnpm tsx packages/bundling/bin/cli.ts upload-runtime

# Build every runtime bundle from source and stage the resulting
# tarballs into the local miniflare R2 bucket. The "pure local" path —
# produces fresh JDK + WPILib + practice-field bundles from the trees
# in-repo, copies each into web/.cache/bundles/ (seed-local's expected
# cache layout), then puts them into miniflare. Use when iterating on
# a bundle's build, when offline, or when preview.week0.dev is behind
# your local sources (practice-field has no preview yet).
build-bundles-local: build-jdk-bundle build-wpilib-bundle build-practice-field-bundle
    @just _section "Staging locally built bundles into miniflare R2"
    @mkdir -p web/.cache/bundles
    @bash -c ' \
      for bundle in packages/bundling/dist/*/*/bundle.tar.gz; do \
        rel="$${bundle#packages/bundling/dist/}"; \
        kind="$${rel%%/*}"; \
        rest="$${rel#*/}"; \
        pin="$${rest%/bundle.tar.gz}"; \
        dest="web/.cache/bundles/$${kind}-$${pin}.tar.gz"; \
        echo "  $$bundle → $$dest"; \
        cp "$$bundle" "$$dest"; \
      done'
    @pnpm tsx packages/bundling/bin/cli.ts seed-local

# Seed the local miniflare R2 bucket (web/.wrangler/state/v3/r2/) from
# the pre-built bundles on preview.week0.dev. Use when you want the
# dev server to run the same bundles production ships — no local
# Gradle / JDK download required. The "pull from R2" path, counterpart
# to `build-bundles-local`.
#
# Downloads each pinned tarball once into web/.cache/bundles/ (skips
# anything already cached), then puts it into miniflare. Re-run after
# bumping a pin. Needs network to preview.week0.dev on first run.
seed-local-r2:
    @just _section "Seeding local miniflare R2 (from preview.week0.dev)"
    @pnpm tsx packages/bundling/bin/cli.ts seed-local

# Compile the runtime crate to wasm and transpile it into the JS package.
# Thin wrapper around `build-ristretto` in packages/bundling so the
# toolchain assumptions (rustflags, RUSTC_BOOTSTRAP, submodule check)
# live in one place.
build:
    @just _section "Building ristretto runtime (wasm → JS)"
    @pnpm tsx packages/bundling/bin/cli.ts build-ristretto

# Fetch ristretto cores + JS shim from R2 → packages/webassembly/runtime/dist.
# Counterpart of `stage-teavm`. Use on a fresh clone or when you want
# to run against the committed RUNTIME_PIN without rebuilding locally.
stage-ristretto:
    @just _section "Staging ristretto cores from R2"
    @pnpm tsx packages/bundling/bin/cli.ts stage-ristretto

# Push locally-built ristretto cores to R2 under runtime/<pin>/.
# Idempotent; fails if the committed RUNTIME_PIN doesn't match the
# current build output (bump it via `compute-ristretto-pin`).
upload-ristretto:
    @just _section "Uploading ristretto cores → R2"
    @pnpm tsx packages/bundling/bin/cli.ts upload-ristretto

# Rewrite RUNTIME_PIN in packages/bundling/src/pins.ts to the sha256
# of the current build output. Run after editing crates/runtime/ or
# crates/ristretto/ and rebuilding; commit pins.ts alongside the code
# change. Without `--write` just prints the diff.
compute-ristretto-pin:
    @just _section "Computing RUNTIME_PIN from build output"
    @pnpm tsx packages/bundling/bin/cli.ts compute-ristretto-pin --write

# One-shot: build, verify-pin, upload. Mirrors publish-teavm and
# friends. Called from the ristretto shard in bundles.yml.
publish-ristretto:
    @just _section "Publish ristretto (build → verify-pin → upload)"
    @pnpm tsx packages/bundling/bin/cli.ts publish-ristretto

# Mirrors of the other bundle publish composites. Each one does
# `build + upload` for its bundle; bundles.yml's matrix calls the
# same subcommand per shard.
publish-teavm:
    @just _section "Publish teavm (build → upload)"
    @pnpm tsx packages/bundling/bin/cli.ts publish-teavm

publish-jdk:
    @just _section "Publish jdk (build → upload-compile-classlib → upload-runtime)"
    @pnpm tsx packages/bundling/bin/cli.ts publish-jdk

publish-wpilib:
    @just _section "Publish wpilib (build → upload-runtime)"
    @pnpm tsx packages/bundling/bin/cli.ts publish-wpilib

publish-practice-field:
    @just _section "Publish practice-field (build → upload-runtime)"
    @pnpm tsx packages/bundling/bin/cli.ts publish-practice-field

# Run the web dev server (SSR on workerd via vite). The `predev` script in
# web/package.json runs metadata codegen; no need to duplicate it here.
dev:
    @just _section "Starting web dev server (:5173)"
    @pnpm --filter week0-web dev

# Run Storybook for the web app.
storybook:
    @just _section "Starting Storybook (:6006)"
    @pnpm --filter week0-web storybook

# Apply D1 migrations to the local dev database.
migrate-local:
    @just _section "Applying D1 migrations (local)"
    @pnpm --filter week0-web db:migrate

# Format Rust (cargo fmt), JS/TS/etc (prettier), and Java (spotless via gradle)
# — scoped to files changed vs HEAD plus untracked. Formatters are only invoked
# when their file type is actually in the change set; the big win is skipping
# Gradle's 5-15s JVM startup entirely when no Java changed.
format:
    @just _section "Formatting changed files (Rust / JS / Java)"
    @bash -c ' \
      files=$({ git diff --name-only --diff-filter=ACMR HEAD; \
                git ls-files --others --exclude-standard; } | sort -u); \
      if [[ -z "$files" ]]; then \
        echo "  no changed files."; \
        exit 0; \
      fi; \
      if echo "$files" | grep -q "\.rs$"; then \
        echo "  rust: cargo fmt --all"; \
        cargo fmt --all; \
      fi; \
      printf "%s\n" $files | xargs -r pnpm exec prettier --write --ignore-unknown; \
      java_files=$(echo "$files" | grep "^content/completed-projects/.*\.java$" || true); \
      if [[ -n "$java_files" ]]; then \
        abs=$(printf "%s\n" $java_files | sed "s|^|$(pwd)/|" | paste -sd"|" -); \
        echo "  spotless: $(echo "$java_files" | wc -l) java file(s)"; \
        (cd content/completed-projects && ./gradlew --quiet spotlessApply "-PspotlessFiles=$abs"); \
      fi'

# Non-mutating counterpart of `just format`. Fails with a non-zero exit when
# Rust or JS/TS/MD files aren't formatted. Called by .husky/pre-commit.
#
# Deliberately does NOT run Gradle Spotless on content/completed-projects:
# Gradle JVM startup is ~5-15s per commit, which isn't worth imposing on
# every commit for the small amount of Java in the repo. `just format` still
# runs spotless; run it manually before touching Java code.
check-format:
    @just _section "Format check (Rust / JS)"
    @cargo fmt --all --check || { \
      printf '\n\033[31m✗ Rust formatting issues.\033[0m Run \033[36mjust format\033[0m to fix.\n'; exit 1; \
    }
    @pnpm exec prettier --check . || { \
      printf '\n\033[31m✗ Prettier formatting issues.\033[0m Run \033[36mjust format\033[0m to fix.\n'; exit 1; \
    }

clean:
    @just _section "Cleaning build artifacts"
    @cargo clean
    @pnpm --filter @week0/runtime clean
    @pnpm --filter @week0/teavm-compiler clean
