set shell := ["bash", "-euo", "pipefail", "-c"]

# Three core verbs for daily work:
#   codegen       → scripts/codegen.ts        (regen lesson-id union etc.)
#   bundle-local  → scripts/bundle-local.ts   (seed miniflare R2 + KV)
#   dev           → scripts/dev.ts            (pnpm --filter week0-web dev :5173)
#
# Everything else - publishing, staging, promoting channels - lives as
# a subcommand of `pnpm tsx packages/bundling/bin/cli.ts <sub>`. The
# justfile is deliberately thin so new workflows add a TS script, not
# another bash recipe.
#
# `format` / `check-format` stay exactly as they were - they're the
# husky pre-commit target and the local format command; both have
# baked-in muscle memory.

default: codegen bundle-local

codegen:
    @pnpm tsx scripts/codegen.ts

bundle-local:
    @pnpm tsx scripts/bundle-local.ts

dev:
    @pnpm tsx scripts/dev.ts

# Format Rust (cargo fmt), JS/TS/etc (prettier), and Java (spotless via gradle)
# - scoped to files changed vs HEAD plus untracked. Formatters are only invoked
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

# --- Logging helper (used by format / check-format) --------------------
_section MSG:
    @printf '\n\033[36m━━ %s\033[0m\n' "{{MSG}}"
