STARTER_RULES := $(or $(CRAFT_CLI_RULES),$(lastword $(MAKEFILE_LIST)))
unexport CRAFT_CLI_RULES
CLI_DIR := $(subst /commands.mk,,$(STARTER_RULES))
.PHONY: help create init-env install start redis build build-critical favicons repair doctor doctor-sync doctor-ddev settings \
	repair-dependencies repair-logs repair-vite update update-craft update-composer update-npm update-cli \
	registry registry-plugins-check registry-plugins-update registry-plugins-add registry-plugins-remove registry-plugins-fetch \
	up npm-install \
	db db-pull db-export db-import verify php-version reindex-search \
	launch tableplus mailpit keys format share funnel \
	l tp mp fmt

# `make` with no args shows help
.DEFAULT_GOAL := help

NPM_INSTALL_FLAGS ?= --include=optional --legacy-peer-deps

# -----------------------------------------------------------------------------
# Help — parses `## description` comments on each target line. Targets with a
# short alias use `## @<alias> description`, which the parser renders inline
# as `command (alias)`. Section headers use `##@ Section Name`.
# -----------------------------------------------------------------------------
help: ## Show this help
	@awk -v source="$(if $(filter cli,$(CLI_DIR)),1,0)" 'BEGIN {FS = ":.*?## "} \
		!source && (/^##@ Starter maintenance/ || /^(test|reset):/) { next } \
		/^##@ / { printf "\n\033[1m%s\033[0m\n", substr($$0, 5); next } \
		/^[a-zA-Z_-]+:.*?## / { \
			cmd = $$1; desc = $$2; alias = ""; \
			if (substr(desc, 1, 1) == "@") { \
				sp = index(desc, " "); \
				alias = substr(desc, 2, sp - 2); \
				desc = substr(desc, sp + 1); \
			} \
			if (alias != "") { \
				visible = sprintf("%s (%s)", cmd, alias); \
				label = sprintf("\033[36m%s\033[0m \033[2m(%s)\033[0m", cmd, alias); \
			} else { \
				visible = cmd; \
				label = sprintf("\033[36m%s\033[0m", cmd); \
			} \
			pad = 26 - length(visible); \
			if (pad < 0) pad = 0; \
			printf "  %s%*s %s\n", label, pad, "", desc; \
		}' \
		"$(STARTER_RULES)" $(if $(filter cli,$(CLI_DIR)),Makefile)
	@echo ""

# -----------------------------------------------------------------------------
# alias_hint — prints "tip: shortcut is 'make <alias>'" after an aliased
# target's recipe, but only when the long-form target was invoked directly.
# The alias is parsed from the target's own `## @<alias>` help comment, so
# adding a new alias requires no changes here — just add `$(call alias_hint)`
# to the recipe.
# -----------------------------------------------------------------------------
# require_project — wraps a command with .env + DDEV checks.
# Usage: @$(call require_project, node "$(CLI_DIR)/scripts/run-profile-command.mjs" up)
define require_project
if [ ! -f .env ]; then \
  echo "Missing .env. Use make install for an existing project."; \
  exit 1; \
elif ! node "$(CLI_DIR)/scripts/check-ddev-ready.mjs" >/dev/null 2>&1; then \
  echo "DDEV is not running. Run 'make start' or 'ddev start' first."; \
  exit 1; \
else \
  $(1); \
fi
endef

define alias_hint
@if echo " $(MAKECMDGOALS) " | grep -q " $@ "; then \
  alias=$$(grep -E "^$@[[:space:]]*:.*## @[a-zA-Z0-9_-]+" "$(STARTER_RULES)" | sed -nE 's/.*## @([a-zA-Z0-9_-]+).*/\1/p' | head -1); \
  [ -n "$$alias" ] && printf '  \033[2mtip: shortcut is\033[0m \033[36mmake %s\033[0m\n' "$$alias"; \
fi
endef

##@ Setup & install

create: ## Create a new site from a pristine export
ifeq ($(CLI_DIR),cli)
	@echo "Run make export DEST=../my-site and then make create inside the export."
	@exit 1
else
	@node "$(CLI_DIR)/setup.mjs"
endif

init-env: ## Generate missing local settings from the committed setup manifest
	@node "$(CLI_DIR)/scripts/prepare-install.mjs" --env-only

install: ## Prepare a local environment and install or resume the project
	@node "$(CLI_DIR)/scripts/prepare-install.mjs"
	ddev start
	ddev composer install
	@if [ -f package-lock.json ]; then \
		ddev exec -- npm ci $(NPM_INSTALL_FLAGS); \
	else \
		ddev exec -- npm install $(NPM_INSTALL_FLAGS); \
	fi
	@CRAFT_CLI_RULES= $(MAKE) --no-print-directory -f "$(if $(filter cli,$(CLI_DIR)),cli/commands.mk,node_modules/@lindemannrock/craft-cli/commands.mk)" _finish-install

.PHONY: _finish-install
_finish-install:
	@node "$(CLI_DIR)/scripts/install-craft.mjs"
	@node "$(CLI_DIR)/scripts/install-plugins.mjs"
	@node "$(CLI_DIR)/scripts/run-profile-command.mjs" up
	@node "$(CLI_DIR)/scripts/configure-project.mjs"
	@node "$(CLI_DIR)/scripts/sync-static-assets.mjs"
	ddev exec env GENERATE_CRITICAL_CSS=false npm run build
	@node "$(CLI_DIR)/scripts/complete-setup.mjs"
	@echo "Install/sync complete"

start: ## ddev start + Vite dev server
	@if [ ! -f .env ]; then echo "Missing .env. Use make install for an existing project."; \
	else ddev start && ddev exec npm run dev; fi

keys: ## Generate application security keys for the active Craft profile
	@$(call require_project, node "$(CLI_DIR)/scripts/run-profile-command.mjs" setup-keys)

npm-install: ## Run `npm install` inside DDEV
	@if [ ! -f .env ]; then echo "Missing .env. Use make install for an existing project."; \
	else ddev start && ddev exec -- npm install $(NPM_INSTALL_FLAGS); fi

redis: ## Manage Redis cache and sessions (enable, change, or remove)
	@node "$(CLI_DIR)/scripts/redis.mjs"

##@ Development

ifeq ($(CLI_DIR),cli)
.PHONY: test
test: ## Run CLI unit tests (vitest)
	@cd cli && npx vitest run
endif

build: ## Production frontend build (fast — skips critical CSS)
	@$(call require_project, ddev exec env GENERATE_CRITICAL_CSS=false npm run build)
	@# Hint: if the project opted into critical CSS but files aren't built yet, suggest `make build-critical`
	@if grep -q '^GENERATE_CRITICAL_CSS=true' .env 2>/dev/null && ! node "$(CLI_DIR)/scripts/check-critical-output.mjs"; then \
	  printf '\n  \033[2mtip: this project uses critical CSS — run\033[0m \033[36mmake build-critical\033[0m \033[2mbefore shipping\033[0m\n'; \
	fi

build-critical: ## Production frontend build with critical CSS (slow)
	@if ! node "$(CLI_DIR)/scripts/check-profile-feature.mjs" criticalCss; then \
		:; \
	elif ! grep -q '"rollup-plugin-critical"' package.json 2>/dev/null; then \
	  echo "Critical CSS was not selected during 'make create' — rollup-plugin-critical is not installed."; \
	  echo "To enable:"; \
	  echo "  1. Add to package.json devDependencies:  \"rollup-plugin-critical\": \"^1.0.15\""; \
	  echo "  2. Add to .env:                          GENERATE_CRITICAL_CSS=true"; \
	  echo "  3. Run:                                  make npm-install"; \
	elif ! grep -q '^GENERATE_CRITICAL_CSS=' .env 2>/dev/null; then \
	  echo "GENERATE_CRITICAL_CSS is not set in .env. Add 'GENERATE_CRITICAL_CSS=true' and re-run."; \
	elif grep -qE '^GENERATE_CRITICAL_CSS=(false|0|no)$$' .env 2>/dev/null; then \
	  echo "GENERATE_CRITICAL_CSS is disabled in .env. Set it to 'true' and re-run."; \
	else \
	  $(call require_project, ddev exec env GENERATE_CRITICAL_CSS=true npm run build) \
	fi

favicons: ## Generate site favicons from src/img/favicon.svg
	@if [ ! -f .env ]; then echo "Missing .env. Use make install for an existing project."; \
	elif [ "$(CLI_DIR)" = cli ]; then node cli/scripts/generate-favicons.mjs; \
	else ddev exec node node_modules/@lindemannrock/craft-cli/scripts/generate-favicons.mjs; fi

format: ## @fmt Format everything with Prettier
	@$(call require_project, ddev exec npx prettier -w .)
	$(call alias_hint)

launch: ## @l Launch the site in your browser
	@$(call require_project, ddev launch)
	$(call alias_hint)

tableplus: ## @tp Launch TablePlus
	@$(call require_project, ddev tableplus)
	$(call alias_hint)

mailpit: ## @mp Launch Mailpit
	@$(call require_project, ddev mailpit)
	$(call alias_hint)

# Short aliases — parsed into the alias column of `make help` via the
# `## @<alias>` annotation on each canonical target above. Keep them here
# as plain prerequisite-only targets so `make l` runs `launch`, etc.
l: launch
tp: tableplus
mp: mailpit
fmt: format

##@ Device testing (Tailscale)

share: ## Share over your Tailnet (test device needs Tailscale)
	@$(call require_project, ddev tailscale-share || true)

funnel: ## Share publicly via Tailscale Funnel (no Tailscale on test device)
	@$(call require_project, ddev tailscale-funnel || true)

##@ Maintenance

up: ## Apply project config + run pending migrations
	@$(call require_project, node "$(CLI_DIR)/scripts/run-profile-command.mjs" up)

verify: ## Check required environment values and placeholders
	@node "$(CLI_DIR)/scripts/verify.mjs"

php-version: ## Set PHP version (interactive, or pass VERSION=8.5)
	@VERSION="$(VERSION)" node "$(CLI_DIR)/scripts/php-version.mjs"

update: ## Interactive update picker (Craft / Composer / NPM / CLI / All)
	@node "$(CLI_DIR)/scripts/update.mjs"

# Hidden (no `##` description) — still callable, invoked by the picker above.
update-craft:
	@$(call require_project, node "$(CLI_DIR)/scripts/run-profile-command.mjs" update all)

update-composer:
	@$(call require_project, ddev composer update)

update-npm:
	@$(call require_project, ddev exec npx npm-check --update --ignore @lindemannrock/craft-cli)

export CLI_VERSION ALLOW_MAJOR
update-cli:
ifeq ($(CLI_DIR),cli)
	@cd cli && npm run update
else
	@node "$(CLI_DIR)/scripts/update-cli.mjs"
endif

registry: ## Maintain the plugin list offered by make create (check / update / add / remove / fetch)
	@node "$(CLI_DIR)/scripts/registry.mjs"

# Hidden (no `##` description) — still callable, invoked by the picker above.
# Naming: registry-<resource>-<action>  e.g. registry-plugins-check, registry-themes-add (future)
registry-plugins-check:
	@node "$(CLI_DIR)/scripts/check-plugin-versions.mjs"

registry-plugins-update:
	@node "$(CLI_DIR)/scripts/check-plugin-versions.mjs" --update

registry-plugins-add:
	@node "$(CLI_DIR)/scripts/add-plugin.mjs"

registry-plugins-remove:
	@node "$(CLI_DIR)/scripts/remove-plugin.mjs"

registry-plugins-fetch:
	@node "$(CLI_DIR)/scripts/fetch-plugin-configs.mjs"

db: ## Interactive database picker (pull / export / import)
	@node "$(CLI_DIR)/scripts/db.mjs"

# Hidden (no `##` description) — still callable, invoked by the picker above.
# Override the default file with `make db-export file=path/to/dump.sql.gz`.
db-pull:
	@node "$(CLI_DIR)/scripts/database-file.mjs" pull

db-export:
	@node "$(CLI_DIR)/scripts/database-file.mjs" export

db-import:
	@node "$(CLI_DIR)/scripts/database-file.mjs" import

reindex-search: ## Rebuild the search index
	@$(call require_project, node "$(CLI_DIR)/scripts/run-profile-command.mjs" resave-entries --update-search-index)

##@ Repair & troubleshooting

doctor: ## Check Craft, DDEV, filesystem sync and Vite
	@node "$(CLI_DIR)/scripts/doctor.mjs"

doctor-ddev: ## Check DDEV and filesystem sync
	@node "$(CLI_DIR)/scripts/doctor.mjs" ddev

doctor-sync: ## Check filesystem sync and show Mutagen diagnostics
	@node "$(CLI_DIR)/scripts/doctor.mjs" sync

settings: ## Choose local DDEV filesystem settings
	@node "$(CLI_DIR)/scripts/settings.mjs"

repair: ## Repair filesystem sync, dependencies, logs, Vite, or the local runtime
	@node "$(CLI_DIR)/scripts/repair.mjs"

# Hidden (no `##` description) — invoked by the repair picker above.
repair-dependencies:
	@node "$(CLI_DIR)/scripts/check-repair.mjs"
	ddev composer install
	ddev exec -- npm ci $(NPM_INSTALL_FLAGS)

repair-logs:
	rm -rf storage/logs/*.log

repair-vite:
	@ddev exec --raw -- pkill -TERM -f '^([^ ]*/)?node +[^ ]*/(vite/bin/vite.js|.bin/vite)( |$$)'
	@echo "Sent a stop request to the Vite server"

ifeq ($(CLI_DIR),cli)
##@ Starter maintenance

.PHONY: reset
reset: ## Restore the committed starter scaffold (starter maintainers)
	@node "$(CLI_DIR)/scripts/lifecycle.mjs" reset
endif
