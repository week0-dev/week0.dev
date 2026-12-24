set shell := ["bash", "-euo", "pipefail", "-c"]

default: codegen bundle-local

codegen:
    @pnpm tsx scripts/codegen.ts

bundle-local:
    @pnpm tsx scripts/bundle-local.ts

dev:
    @pnpm tsx scripts/dev.ts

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
        echo "  rust: cargo fmt"; \
        cargo fmt; \
      fi; \
      printf "%s\n" $files | xargs -r pnpm exec prettier --write --ignore-unknown; \
      java_files=$(echo "$files" | grep "^content/completed-projects/.*\.java$" || true); \
      if [[ -n "$java_files" ]]; then \
        abs=$(printf "%s\n" $java_files | sed "s|^|$(pwd)/|" | paste -sd"|" -); \
        echo "  spotless: $(echo "$java_files" | wc -l) java file(s)"; \
        (cd content/completed-projects && ./gradlew --quiet spotlessApply "-PspotlessFiles=$abs"); \
      fi'

check-format:
    @just _section "Format check (Rust / JS)"
    @cargo fmt --check || { \
      printf '\n\033[31m✗ Rust formatting issues.\033[0m Run \033[36mjust format\033[0m to fix.\n'; exit 1; \
    }
    @pnpm exec prettier --check . || { \
      printf '\n\033[31m✗ Prettier formatting issues.\033[0m Run \033[36mjust format\033[0m to fix.\n'; exit 1; \
    }

# Logging helper (used by format / check-format)
_section MSG:
    @printf '\n\033[36m━━ %s\033[0m\n' "{{ MSG }}"

# Generate dependency graphs and open the interactive matrix in a browser.
dep-graph:
    @just _section "Generating dependency graphs"
    @pnpm --filter @week0/dep-graph graph
    @xdg-open packages/dep-graph/dist/module.html
