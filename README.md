# Craft CMS Starter by LindemannRock

[![Craft CMS](https://img.shields.io/badge/Craft%20CMS-5.11%2B-orange.svg)](https://craftcms.com/)
[![PHP](https://img.shields.io/badge/PHP-8.2--8.5-blue.svg)](https://php.net/)
[![Node](https://img.shields.io/badge/Node-22%2B-green.svg)](https://nodejs.org/)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE.md)

An opinionated, interactive Craft CMS starter. Craft 5 is the production-ready default; an explicitly warned Craft 6 beta profile is also available for early scaffolding tests. Run `make create`, answer a few questions, and end up with a configured DDEV project — Tailwind CSS 4, TypeScript, Alpine.js, and the compatible integrations you selected.

> Use Craft 5 for new projects. The pinned Craft 6 beta.4 currently fails Composer advisory checks for its required GraphQL dependency. The experimental preflight stops before scaffolding. Keep the checks enabled until a compatible release is available.

## Contents

- [Features](#features)
- [Requirements](#requirements)
- [Quick Start](#quick-start)
- [Make commands](#make-commands)
- [After `make create`](#after-make-create)
- [Project structure](#project-structure)
- [Stack](#stack)
- [Plugins](#plugins)
- [Template hierarchy](#template-hierarchy)
- [Environment variables](#environment-variables)
- [What `make create` does differently based on your choices](#what-make-create-does-differently-based-on-your-choices)
- [Testing](#testing)
- [Device testing (Tailscale)](#device-testing-tailscale)
- [Versioning & releases (release-please)](#versioning--releases-release-please)
- [Support](#support)
- [License](#license)

## Features

- **Interactive installer** — `make create` walks you through project name, timezone, language, admin credentials, plugin selection, hosting, and feature toggles with a modern TUI (review loop + per-section editing if you change your mind)
- **Versioned application scaffolds** — choose stable Craft 5 or the experimental Craft 6 beta/Laravel scaffold before project-specific questions
- **Auto-generated credentials** — Craft security key, app ID, and LR plugin IP salts generated locally, never committed
- **Safe local analytics defaults** — optional country → city fallback uses only locations supported by every selected LR analytics manager
- **Multi-hosting ready** — Servd, Craft Cloud, or self-hosted with plugin-level conditionals
- **Email transport configured automatically** — Postmark, SMTP (Servd SMTP, Mailgun, etc.), or Mailpit as a safe dev default; written to project config so the CP shows the right value and Servd's sendmail alert never fires
- **Database choice** — MySQL 8.4 by default, with MySQL 8.0 or PostgreSQL 18, 17 or 16 available during `make create`
- **Redis opt-in** — cache + optional sessions. Adds `ddev/ddev-redis` addon + `yii2-redis` package, env-var-gated components in `app.php` (DB 0 for cache, DB 1 for sessions). Each Redis feature prompted separately
- **Critical CSS opt-in** — slow builds (Chromium-based) are off by default; `make build` is fast, `make build-critical` generates above-the-fold CSS when you need it. Declining removes `rollup-plugin-critical` + ~20 Chromium apt packages from DDEV
- **Build artifact choice** — choose whether `web/dist/` is committed for hosts without a build step, or ignored when CI/hosting builds assets
- **Multi-site support** — 1 to N sites with per-site language, URL prefix, name, and RTL detection. Sites created via Craft's project-config API, translation files scaffolded per locale, favicon generation with per-site web manifests
- **Vite 8 build pipeline** — Rolldown-powered (10-30× faster), single `web/dist/` output, Subresource Integrity (SRI), gzip compression, page-specific asset splitting. For per-environment runtime config (Algolia keys, Mapbox tokens, etc.) inject from Twig into `window.__APP_CONFIG__` — do **not** rely on `import.meta.env.VITE_*` baking values into the bundle.
- **TypeScript-first frontend** — Alpine.js session/UTM store, lazy-loaded Swiper + mmenu, conditional `svgo` (with Icon Manager)
- **Tailwind CSS 4 (CSS-first)** — no `tailwind.config.*` file, theme in `src/css/global.css` via `@theme`
- **Template hierarchy** — `_boilerplate → base-web → base-html → base → header/footer` with an entry router pattern (`_routerEntries.twig`)
- **release-please** automated versioning via conventional commits
- **Prettier + Twig formatting** with the same config used across LR client projects
- **Consolidated Makefile** — `make help` shows the essential commands; heavy tooling (`make update`, `make registry`, `make db`) opens interactive pickers instead of polluting the help with N sub-targets

## Requirements

- [Docker](https://www.docker.com)
- [DDEV](https://ddev.com) 1.25+
- Node 22.13+ on the 22 line or Node 24+, and npm 10+ (for running the CLI outside DDEV — DDEV provides Node internally for the project itself)
- Composer 2 (only required on the host when selecting the experimental Craft 6 profile, so the pinned official scaffold can be materialized)

### Optional

- [Tailscale](https://tailscale.com) — only if you want `make share` / `make funnel` for device testing. Free for personal use. See the [Device testing (Tailscale)](#device-testing-tailscale) section below for install details (app cask vs. CLI).

> The `make create` installer checks that Docker, DDEV, and Node are present before running, and also checks for host Composer when Craft 6 is selected. If anything is missing you'll get a clean error with install links.

## Quick Start

```bash
git clone https://github.com/LindemannRock/craft-starter.git
cd craft-starter
make export DEST=../my-project
cd ../my-project
make create
```

`make create` will:

1. Prompt for the Craft profile, then project details, sites, database, and the features/integrations compatible with that profile
2. Let you review the full configuration and jump back to edit any section
3. Write `composer.json`, `package.json`, `.ddev/config.yaml`, `.env`, `.craft-starter.json`, plugin configs, and translation scaffolding; make generated Project Config and lockfiles trackable
4. Strip or keep conditional code based on your choices (critical CSS deps, hosting-specific env sections, unused plugin env vars)
5. Start DDEV (plus the Redis add-on if enabled)
6. Run Composer + NPM installs
7. Install Craft CMS with your credentials (non-interactive, idempotent)
8. Verify each plugin's real edition list and activate the explicitly selected editions
9. Apply and write Project Config, including plugin installation state, sites, and your email transport choice
10. Build the frontend and mark the resumable setup manifest complete

When it finishes you'll see the site URL, CP URL, login, and a hint about which commands to run next (`make start`, `make build`, `make build-critical` if enabled).

### Using the packaged CLI

Run `make export` in the starter source checkout. Choose a new destination directory. The export copies the project files and gives the site its own Makefile and `craft-starter.config.json`. The `@lindemannrock/craft-cli` package supplies the standard Make targets, registry and setup templates. Add custom targets to the project Makefile.

The starter pins the CLI release in its Makefile. Use `make export DEST=../my-project CLI_VERSION=1.0.0` to select an exact published version. For pre-release work, clone [Craft CLI](https://github.com/LindemannRock/craft-cli) alongside this repository, run `npm ci --prefix ../craft-cli/cli`, then `make export DEST=../my-project CLI_SOURCE=../craft-cli/cli`. Commit the resulting archive under `.craft-starter/` while the project uses a local file dependency.

Run `make update-cli` in a running DDEV project to select a compatible published release within the installed major. Use `make update-cli CLI_VERSION=1.0.1` for a specific release (add `ALLOW_MAJOR=1` after reviewing a major migration) or `make update-cli CLI_VERSION=file:.craft-starter/next.tgz` for a local package archive. Review and commit `package.json` and `package-lock.json`. An update supplies the new commands and defaults. The project owns its generated Twig templates, installed Composer dependencies and Craft configuration.

In the separate Craft CLI checkout, `make registry` edits the shared defaults. In an exported project it edits the local plugin catalog. Each entry in `craft-starter.config.json` is keyed by Composer package name. Supply just the fields you want to override, set a package to `false` to hide it, or provide a handle, label and version to add a plugin.

```json
{
  "plugins": {
    "verbb/formie": { "version": "^4.5.0" },
    "studioespresso/craft-scout": false,
    "agency/craft-bookings": { "handle": "bookings", "label": "Bookings", "version": "^2.0" }
  }
}
```

Project plugin templates in `.craft-starter/plugins/` take precedence over the bundled defaults. Commit project overrides and the generated `.craft-starter.json` setup manifest alongside the lockfiles.

## Make commands

Run `make` (or `make help`) with no arguments to see a grouped, color-coded list of every available command — `help` is the default target.

### Setup & install

| Command            | Description                                                                                           |
| ------------------ | ----------------------------------------------------------------------------------------------------- |
| `make create`      | Interactive setup (end-to-end: prompts → install → ready)                                             |
| `make install`     | Rebuild or re-sync an existing project from `.env`, lockfiles, Project Config, and the setup manifest |
| `make start`       | `ddev start` + Vite dev server                                                                        |
| `make keys`        | Generate application security keys for the active Craft profile                                       |
| `make npm-install` | Run `npm install` inside DDEV                                                                         |
| `make redis`       | Enable, configure, repair, or remove Redis                                                            |

### Development

| Command               | Alias | Description                                                                                                                            |
| --------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `make test`           |       | Run CLI tests in the source checkout                                                                                           |
| `make build`          |       | Production build (fast — skips critical CSS)                                                                                           |
| `make build-critical` |       | Production build + critical CSS (slow — spawns Chromium per page). Only available if you opted in to critical CSS during `make create` |
| `make favicons`       |       | Generate favicons from `src/img/favicon.svg`                                                                                           |
| `make format`         | `fmt` | Format everything with Prettier                                                                                                        |
| `make launch`         | `l`   | Launch the site in your browser                                                                                                        |
| `make tableplus`      | `tp`  | Launch TablePlus                                                                                                                       |
| `make mailpit`        | `mp`  | Launch Mailpit                                                                                                                         |

### Device testing (Tailscale)

| Command       | Description                                                                |
| ------------- | -------------------------------------------------------------------------- |
| `make share`  | Share the site over your Tailnet (test device needs Tailscale)             |
| `make funnel` | Share the site publicly via Tailscale Funnel (no Tailscale on test device) |

### Maintenance

Three commands open interactive pickers so you don't have to remember sub-target names. Direct sub-targets are still callable (documented under each picker below).

| Command               | Description                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------------- |
| `make up`             | Apply project config + run pending migrations                                                         |
| `make update`         | Interactive picker — Craft / Composer / Frontend / CLI / All                                          |
| `make registry`       | Maintain the plugin list offered by `make create` (check / update / add / remove / fetch)             |
| `make db`             | Database picker — pull from Servd / export / import                                                   |
| `make verify`         | Check required environment keys and unresolved TODO placeholders                                   |
| `make php-version`    | Set PHP version across `.ddev/config.yaml` + `composer.json` (8.2–8.5; interactive, or `VERSION=8.5`) |
| `make reindex-search` | Rebuild the search index                                                                              |

#### `make update` sub-targets (hidden from help, still callable)

| Command                | Description                                                    |
| ---------------------- | -------------------------------------------------------------- |
| `make update-craft`    | `craft update all` — Craft CMS + plugins via Craft's updater   |
| `make update-composer` | `composer update` — latest matching versions                   |
| `make update-npm`      | Frontend packages in project `node_modules/` (via `npm-check-updates`) |
| `make update-cli`      | Update the project CLI (source checkout updates CLI tooling)                |

Tip: pick "Craft CMS + plugins" in the picker to see a checklist of available updates (Craft + each plugin) — uncheck anything you want to skip. Selecting all runs `craft update all`; partial selections run `craft update <handle>` for each chosen package.

#### `make registry` sub-targets (hidden)

| Command                        | Description                                                               |
| ------------------------------ | ------------------------------------------------------------------------- |
| `make registry-plugins-check`  | Compare registry versions against Packagist                               |
| `make registry-plugins-update` | Apply version bumps (confirms major bumps)                                |
| `make registry-plugins-add`    | Search Packagist, detect Craft editions, and add a plugin to the registry |
| `make registry-plugins-remove` | Remove a plugin from the registry (optionally deletes config template)    |
| `make registry-plugins-fetch`  | Pull default `config.php` from each plugin's GitHub repo                  |

#### `make db` sub-targets (hidden)

| Command                      | Description                                                                  |
| ---------------------------- | ---------------------------------------------------------------------------- |
| `make db-pull`               | Pull from Servd (Servd hosting only — hidden from picker when not installed) |
| `make db-export [file=path]` | Export local DB (default: `db.sql.gz`)                                       |
| `make db-import [file=path]` | Import a SQL dump (default: `db.sql.gz`)                                     |

The `db-export` picker asks whether it's a disposable working dump (`.sql.gz`, git-ignored) or a seed DB (`.sql.gzip`, committed) and sets the extension accordingly.

### DDEV filesystem settings

New sites inherit the developer’s DDEV performance mode. Keep the default during setup or run `make settings` to choose Mutagen or direct mounts on this machine. Automatic removes the local override and respects shared project settings. The CLI stores personal choices in the gitignored `.ddev/config.local.yaml`. Check for pending changes before restarting DDEV after a switch.

DDEV resolves `upload_dirs` from `web/` on Craft 5 and `public/` on Craft 6. The starter puts `assets` first as the default target for `ddev import-files`. Under Mutagen, DDEV mounts these directories directly.

| Path relative to the document root | Purpose |
| --- | --- |
| `assets` | Uploaded files. Adjust to match the project’s asset filesystem. |
| `cpresources` on Craft 5 or `vendor` on Craft 6 | Published control panel resources |
| `../vendor` and `../node_modules` | Dependencies installed inside DDEV |
| `../storage/logs` and `../storage/backups` | Logs and database backups |

File imports can replace the contents of the selected directory. Never target dependencies, control panel resources, logs or backups. Run Composer and npm installs inside DDEV so native dependencies match the container. Keep custom paths when reviewing an existing site. Updating the CLI leaves existing DDEV settings alone. After changing `upload_dirs` on a Mutagen project, check both sides for outstanding changes and back them up before resetting the sync volume. See [DDEV performance guidance](https://docs.ddev.com/en/stable/users/install/performance/).

### Repair and troubleshooting

| Command | Checks |
| --- | --- |
| `make doctor` | DDEV, sync, dependencies, PHP compatibility, Craft database access, project config, runtime permissions and Vite |
| `make doctor-ddev` | DDEV and sync status, active starter mounts and host–container dependency file checksums |
| `make doctor-sync` | Detailed session status and DDEV Mutagen diagnostics when active |
| `make settings` | Change the local filesystem preference |

The full check reports the running PHP and database patch versions. It boots Craft in the web container and runs a read-only database query. It compares loaded and external Project Config when available. Application boot can write caches and logs. It checks the starter’s Vite client on port 3000 and accepts an offline server when a production manifest is available. Use `make doctor-ddev` to skip the Craft bootstrap.

Doctor commands report errors with a nonzero exit code. Recommendations alone do not fail checks. Review local overrides before changing shared paths. Keep using `make verify` to check environment placeholders before deployment.

`make repair` opens a picker with focused recovery operations.

| Option                  | Description                                                                                                           |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Review recommendations | Run the checks, choose one suggested command and confirm before making changes. Review project YAML and back up the local database before applying migrations. |
| Filesystem sync | Diagnose, change preferences, flush changes, or confirm a Mutagen volume reset and restart. A reset can discard unsynced container changes. |
| Reinstall dependencies  | Check sync and lockfiles before Composer install and npm ci. npm replaces node_modules                                |
| Clear logs              | Delete local Craft log files                                                                                          |
| Stop stuck Vite process | Stop the Vite process inside DDEV                                                                                     |
| Rebuild local runtime   | Recreate DDEV/database, dependencies, build output, and runtime caches while preserving project source and definition |

Run `make create` only on a fresh export before editing application files or installing packages. Use `make init-env` on a clone missing local settings and restore team secrets before `make install`. This also resumes a pending installation after scaffolding. If scaffolding itself failed, preserve the directory and retry in a new export. See [migration and rollback steps](https://github.com/LindemannRock/craft-cli/blob/main/cli/README.md#migrating-a-copied-cli).

### Starter maintenance

`make reset` is a **starter-maintainer command**, not a normal project recovery command. It restores the starter-owned tracked files from the current `HEAD` commit, deletes the local DDEV database and generated application state, then returns the working tree to the committed scaffold so `make create` can be tested again.

Before running it, commit any starter/CLI work you want to keep. The confirmation is intentionally destructive: generated Craft/Laravel files, `.env`, Project Config, dependency directories, lockfiles, build output, and runtime caches are removed. Normal client projects should use **Reinstall existing project** or **Full reset and create again** from `make create`, or a focused option from `make repair`.

The official `LindemannRock/craft-starter` clone is enabled automatically. A maintained fork must opt in once per local clone:

```bash
git config --local craft-starter.maintenance true
```

This flag is stored only in that clone's `.git/config`; it is never committed, pushed, or inherited by projects generated from the fork. Consequently, normal client repositories remain blocked even when they share starter history.

#### Using a downloaded ZIP

Use a Git checkout of this repository for `make export`. It uses the tracked files as the scaffold. A ZIP of an already exported starter can run `make create` if it includes all hidden files and its original archive.

## After `make create`

Most project configuration is handled automatically. A few things are still manual because they depend on assets you provide:

- [ ] Replace brand colors in `src/css/global.css`
- [ ] Add project fonts to `src/fonts/` and update `global.css`
- [ ] Update font preloads in `templates/_layouts/base-fonts.twig`
- [ ] Add your favicon to `src/img/favicon.svg` and run `make favicons`
- [ ] Optionally set `FAVICON_THEME_COLOR` and `FAVICON_BG_COLOR` in `.env` before running
- [ ] Create `main` / `footer` navigation handles in the CP (Navigation plugin)
- [ ] Update email template branding in `templates/_emails/system.twig`
- [ ] If critical CSS is enabled, configure which pages to generate it for in `vite.config.mjs` (default: home + about)

## Project structure

```
craft-starter/
├── craft-starter.config.json  Project plugin overrides
├── .craft-starter.json        Generated setup manifest
├── package.json               Frontend dependencies and CLI version
├── config/                Craft config (app.php, app.web.php, general.php, vite.php, routes.php)
├── src/                   Frontend: css, js, brand, cp, fonts, icons, img
├── storage/               Craft runtime (own .gitignore — only rebrand/ committed)
├── templates/             Twig templates (_boilerplate → base → pages)
├── translations/          Per-locale site translations (scaffolded per site)
├── web/                   Public web root
├── .ddev/                 DDEV config + custom commands
├── Makefile               DX entry point (run make help)
└── DEPLOYMENT.md          Per-environment config reference
```

## Stack

- **[Craft CMS 5.11+](https://craftcms.com)** — Content management system
- **[DDEV](https://ddev.com)** — Local development environment (nginx-fpm, PHP 8.5 by default with 8.2–8.5 available for Craft 5, MySQL 8.4 or 8.0, PostgreSQL 18/17/16)
- **[Vite 8](https://vitejs.dev)** — Rolldown-powered frontend build tool with HMR
- **[Tailwind CSS 4](https://tailwindcss.com)** — Utility-first CSS (CSS-first, no config file)
- **[Alpine.js 3](https://alpinejs.dev)** — Reactive UI
- **[TypeScript](https://www.typescriptlang.org)** — Type-safe JavaScript
- **[@clack/prompts](https://github.com/bombshell-dev/clack)** + **[@inquirer/search](https://github.com/SBoudrias/Inquirer.js)** — CLI UI

## Plugins

### LindemannRock (opt-in during `make create`)

| Plugin                                                                            | Purpose                                                                                   |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| [Code Highlighter](https://github.com/LindemannRock/craft-code-highlighter)       | Syntax highlighting (Prism.js)                                                            |
| [Component Manager](https://github.com/LindemannRock/craft-component-manager)     | Advanced component management                                                             |
| [Formie Paragraph](https://github.com/LindemannRock/craft-formie-paragraph-field) | Multi-line paragraph field for Formie                                                     |
| [Formie Rating](https://github.com/LindemannRock/craft-formie-rating-field)       | Star/emoji/numeric rating for Formie                                                      |
| [Formie REST API](https://github.com/LindemannRock/craft-formie-rest-api)         | REST + GraphQL API for Formie                                                             |
| [Formie SMS](https://github.com/LindemannRock/craft-formie-sms)                   | SMS notifications for Formie (auto-adds SMS Manager)                                      |
| [Icon Manager](https://github.com/LindemannRock/craft-icon-manager)               | SVG + icon font management (auto-adds `svgo` devDependency for advanced SVG optimization) |
| [Logging Library](https://github.com/LindemannRock/craft-logging-library)         | Centralized logging                                                                       |
| [Redirect Manager](https://github.com/LindemannRock/craft-redirect-manager)       | Auto-redirects + privacy-preserving analytics                                             |
| [Report Manager](https://github.com/LindemannRock/craft-report-manager)           | Report generation + analytics                                                             |
| [Search Manager](https://github.com/LindemannRock/craft-search-manager)           | Search analytics + synonyms                                                               |
| [Shortlink Manager](https://github.com/LindemannRock/craft-shortlink-manager)     | Short links with QR codes + analytics                                                     |
| [Smartlink Manager](https://github.com/LindemannRock/craft-smartlink-manager)     | Device-aware smart links                                                                  |
| [SMS Manager](https://github.com/LindemannRock/craft-sms-manager)                 | SMS gateway (multi-provider)                                                              |
| [Translation Manager](https://github.com/LindemannRock/craft-translation-manager) | Translation management (prompts for category name, default `messages`)                    |

### Third-party (opt-in during `make create`)

| Plugin                                                        | Purpose                                                     |
| ------------------------------------------------------------- | ----------------------------------------------------------- |
| [Cloudflare](https://putyourlightson.com/plugins/cloudflare)  | Purge Cloudflare cache from Craft                           |
| [Commerce](https://craftcms.com/commerce)                     | E-commerce platform                                         |
| [CP Clear Cache](https://plugins.craftcms.com/cp-clearcache)  | Clear cache from CP toolbar                                 |
| [Expanded Singles](https://github.com/verbb/expanded-singles) | Singles as direct sidebar links                             |
| [Formie](https://verbb.io/craft-plugins/formie)               | Form builder (auto-added when any Formie addon is selected) |
| [Freeform](https://solspace.com/craft/freeform)               | Form builder                                                |
| [Imager X](https://plugins.craftcms.com/imager-x)             | Image transforms                                            |
| [Navigation](https://verbb.io/craft-plugins/navigation)       | Navigation management                                       |
| [Postmark](https://github.com/craftcms/postmark)              | Email transport                                             |
| [Scout](https://plugins.craftcms.com/scout)                   | Search indexing (Algolia, Elasticsearch, etc.)              |
| [SEOmatic](https://nystudio107.com/plugins/seomatic)          | SEO management                                              |
| [Sprig](https://putyourlightson.com/plugins/sprig)            | Reactive Twig components                                    |

> Updating the list: run `make registry` → _Update versions_ to pull latest from Packagist (major bumps prompt for confirmation). Add new plugins with `make registry` → _Add a plugin_.

### Hosting

| Provider               | What gets installed                                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Servd**              | `servd/craft-asset-storage` + credentials prompt + optional custom asset domains + email transport fallback                       |
| **Craft Cloud**        | `craftcms/cloud` + `craft-cloud.yaml` using the selected PHP version, Node 22, and `npm run build`; Postmark/SMTP prompt included |
| **None / self-hosted** | No hosting plugin added                                                                                                           |

### Always included (core)

- `craftcms/cms` · `craftcms/ckeditor` · `nystudio107/craft-vite` · `vlucas/phpdotenv`
- Dev: `craftcms/generator` · `yiisoft/yii2-shell`

## Template hierarchy

```
global-variables.twig          → Site-wide variables
  └─ base-web-layout.twig      → HTML document shell
      └─ base-html-layout.twig → Head/body structure with blocks
          └─ base.twig          → Header + content + footer
              └─ entry/*/...    → Page-specific templates
```

Entry routing is handled by `_routerEntries.twig`, which resolves the most specific template first:

1. `entry/{sectionHandle}/{typeHandle}.twig` — specific
2. `entry/{sectionHandle}/default.twig` — fallback

## Environment variables

The CLI generates `.env` from the selected Craft profile’s environment template during setup. For local changes, edit `.env` directly. For staging/production deployment, see [DEPLOYMENT.md](DEPLOYMENT.md).

On Craft 5, built-in settings use `CRAFT_*` env vars (`CRAFT_DEV_MODE`, `CRAFT_TIMEZONE`, `CRAFT_CP_TRIGGER`, `CRAFT_IS_SYSTEM_LIVE`, etc.) which Craft auto-reads into `GeneralConfig`. Project config values use `SYSTEM_*` env vars (`SYSTEM_NAME`, `SYSTEM_EMAIL`, etc.) referenced as `$VAR` in YAML. We don't re-read `CRAFT_*` vars in `general.php` — **one source of truth per setting**.

On Craft 6, Laravel reads application and mail settings such as `APP_DEBUG` and `MAIL_FROM_ADDRESS`. The starter’s `config/craft/general.php` reads `CP_TRIGGER` and the other Craft configuration values from the beta profile’s environment template. Define custom routes in `routes/web.php`.

The starter repository temporarily ignores its Craft 5 `config/project/` because it does not ship a fixed baseline. During `make create`, the CLI removes that starter-only rule before Craft generates the downstream project's configuration. Commit the generated project-config directory (`config/project/` on Craft 5, `config/craft/project/` on Craft 6) so schema changes are reproducible across environments.

Generated projects also commit `.craft-starter.json`. It contains only non-secret generator choices (Craft profile and release channel, hosting, PHP/database selection, sites, Redis, plugin packages and editions, translation category, and the optional local analytics fallback). Credentials remain exclusively in the ignored `.env`. The manifest makes interrupted installation resumable and lets a later full reset distinguish generator-owned integrations from project-owned files.

Treat `.craft-starter.json` as generator-managed operational metadata, not as the primary place to configure the site. Several `make` commands use it to select framework-specific commands and paths, restore interrupted setup, activate the recorded plugin/hosting plan, and determine which generated files they own. Manual edits can therefore change later install, repair, update, or `make reset` behavior; an incorrect Craft profile is especially risky. Use `.env` for environment values, Craft Project Config for CMS configuration, and the starter prompts or maintenance commands for supported workflow changes. If an experienced maintainer intentionally edits the manifest, review and commit the change like `composer.json`. Git already records the exact file content and history, so the starter does not maintain a separate checksum or byte-size marker.

### Versioned Craft profiles

Framework-specific assumptions live in `cli/config/craft-profiles.mjs`: Composer requirements, PHP compatibility, DDEV type/docroot, project paths, database/application environment keys, installer flags, core plugin handles, and command adapters. `make create` currently offers stable Craft 5 and an experimental Craft 6 beta profile, with Craft 5 remaining the default.

Project architecture and release stability are deliberately separate. The Craft 6 profile materializes the pinned official Laravel scaffold, then applies the starter's frontend/templates through a small profile overlay. Release channels select Composer constraints without duplicating that architecture. Legacy plugin and hosting registry entries are treated as Craft 5-only; entries must opt into another major through a `craft` map.

Craft 6 is intentionally labelled **experimental** and requires a second confirmation. Its database menu is unverified on the pinned beta. Recheck PHP 8.5, both MySQL choices, PostgreSQL 16–18, Project Config, the production Vite build, and HTTP and control panel access after the Composer block clears. Plugins, Redis automation, critical CSS, rebrand automation, Servd, and Craft Cloud are disabled for this profile until each integration explicitly declares and passes Craft 6 compatibility. Do not use the beta profile for production projects.

## What `make create` does differently based on your choices

The installer tailors the project to your selections so you don't end up with dead dependencies or unused config. Noteworthy conditional behaviors:

### Critical CSS

Off by default. The optional Chromium build dependencies currently produce npm advisories. Review them before enabling this feature.

- **Opted in** → `rollup-plugin-critical` added to `package.json`, ~20 Chromium apt packages added to `.ddev/config.yaml`, `.ddev/config.chromium.yaml` present (applies on every architecture), full `critical-css.twig` partial with Nginx SSI + cookie logic, `GENERATE_CRITICAL_CSS=true` in `.env`, `make build-critical` works
- **Declined** → all of the above stripped. `make build` is the fast path; `make build-critical` refuses with a clear re-enable message
- **Craft Cloud** → automatically disabled because its edge does not execute the Nginx SSI directives used by this implementation

### Sites (multi-site)

- Prompts for how many sites, then per-site: handle, language, URL prefix, display name, label
- Sites are created via Craft's project-config API (`projectConfig->set()`) — not via YAML patching — with env-var references for `name` and `baseUrl`
- Translation files are scaffolded per locale under `translations/{lang}/` from `cli/templates/translations/`
- Language switcher markup renders as a toggle button for 2 sites, Alpine.js dropdown for 3+
- RTL detection is language-based (`ar`, `he`, `fa`, `ur`) — no hardcoded `isArabic` checks

### Translation Manager (LR plugin)

- Prompts for a **translation category** (default `messages`) and writes it to `PRIMARY_TRANSLATION_CATEGORY`
- The Translation Manager config and Twig globals read that env value; `PRIMARY_SITE_LANGUAGE` supplies the exact primary language ID
- AI providers and their environment-variable references are configured in Translation Manager after installation

### LR analytics location fallback

- Redirect Manager, Search Manager, ShortLink Manager, and SmartLink Manager receive unique 64-character IP salts automatically
- When any of those plugins is selected, one optional prompt can assign private/local IP analytics to a known country and city
- The country list is selection-aware: only locations implemented by every selected manager are offered; Search Manager's additional Netherlands, Sweden, Denmark, and Norway options appear when Search is the only selected manager
- Declining leaves both location variables empty. Public visitor geolocation is unaffected

### Formie REST API

- API credentials are scoped, database-backed records—not static `.env` keys
- Create one key per consumer after installation under **Formie REST API → API Keys**; run `ddev craft formie-rest-api/help api-keys/create` for headless provisioning options
- The plaintext key and signing secret are shown once; the starter does not create or print an unscoped credential during installation

### Redis

- **Cache enabled** → `ddev/ddev-redis` addon installed before `ddev start`, `yiisoft/yii2-redis` added to composer, Redis env vars kept in `.env`, cache component uses Redis DB 0
- **Sessions enabled** (sub-prompt, only shown when cache is on) → `REDIS_SESSION_DB=1` added to `.env`, session component switches to `yii\redis\Session` with its own Redis DB
- **Disabled** → Craft's default file-based cache + DB-backed sessions, Redis env vars stripped from `.env`
- **Post-install changes** → run `make redis` to enable Redis, toggle Redis sessions, finish a partial setup, or fully remove the package + DDEV add-on
- **Managed-host note:** Servd and Craft Cloud override cache and session components. The Redis prompt configures DDEV and self-hosted environments
- **DB allocation:** DB 0 = cache, DB 1 = sessions. Plugins (e.g. Search Manager) manage their own DB indices

### Hosting

- **Servd** → `servd/craft-asset-storage` installed, credentials + base URL prompted (or scaffolded as `# TODO:` placeholders if you don't have them yet — run `make verify` before deploy), optional custom CDN/image-transform domains, `SERVD_BASE_URL` auto-derived from project slug. Servd sub-prompt also offers Postmark/SMTP as email fallback
- **Craft Cloud** → `craftcms/cloud` installed, `craft-cloud.yaml` generated with the selected PHP version (Node 22, `npm run build`), `web/dist` ignored, and critical SSI disabled. `CRAFT_RUN_QUEUE_AUTOMATICALLY` remains `true` like every other generated project; the Cloud extension manages the runtime queue. Production email is prompted because Cloud has no built-in mail service
- **None / self-hosted** → no hosting plugin, Servd section removed from `.env`

### Email transport

Configured in project config at install time via `cli/scripts/configure-project.php`, picked in this order:

1. **Postmark** if `POSTMARK_TOKEN` set + plugin installed
2. **Generic SMTP** if `SMTP_HOSTNAME` set; authentication and TLS/SSL/none follow the setup choices
3. **Mailpit** (DDEV local) as dev default
4. **Sendmail** as Craft's fallback

No `mailer` component override in `config/app.php` — single source of truth in project config means the CP shows the right value and Servd's sendmail alert never fires.

Servd and Craft Cloud both prompt for Postmark or generic SMTP when Postmark was not already selected. SMTP asks separately about authentication and TLS, SSL, or no encryption; credentials are requested only when authentication is enabled. Copy the matching variables into the hosting dashboard. If setup is explicitly skipped, configure the mailer locally and commit the resulting Project Config before deployment.

### Auto-added plugin dependencies

- Any **Formie addon** (e.g. Formie SMS) → Formie itself is auto-added
- **Formie SMS** → SMS Manager is auto-added
- Auto-added plugins are labelled `(req. by X)` in the confirmation summary

## Testing

Run the following in the separate Craft CLI repository with this starter checked out as its sibling `../starter`.

The CLI ships with fast fixture tests for utilities, setup state, plugin editions, translation scaffolding, dependency reconciliation, and project teardown — no DDEV or Craft install needed.

```bash
make test              # fast unit + lifecycle fixture suite
cd cli && npx vitest   # watch mode (re-runs on save)
```

Release/manual validation additionally exercises the full DDEV lifecycle: create, install, every `make repair` action, starter reset, and creation again with changed hosting/Redis/plugin choices.

When contributing changes to `cli/utils/` or `cli/actions/`, run `make test` before pushing.

## Device testing (Tailscale)

Test your dev site on real phones and tablets via [Tailscale](https://tailscale.com) — optional, only needed if you use `make share` / `make funnel`.

### Install Tailscale

Two options on macOS. Pick one:

**1. App cask (recommended — GUI + auto-start)**

```bash
brew install --cask tailscale-app
```

Launch Tailscale from Applications, sign in via the menubar icon. Daemon runs automatically on login, reconnects after sleep.

**2. CLI only (headless / servers / if you prefer)**

```bash
brew install tailscale                  # CLI + daemon
sudo brew services start tailscale      # daemon doesn't auto-start with this install
sudo tailscale up                       # sign in (follow the URL it prints)
```

### Two modes

- **`make share`** — serves the site over your private Tailnet. The test device also needs Tailscale installed and signed into the same account. Fastest + most private.
- **`make funnel`** — serves the site publicly via [Tailscale Funnel](https://tailscale.com/kb/1223/funnel). Any device can hit the URL without Tailscale. Requires Funnel enabled for your tailnet (see Tailscale admin console).

### First-run gotchas

- **"Serve is not enabled on your tailnet"** — Tailscale prints a URL the first time you run `make share`. Visit it to enable Serve for your tailnet, then re-run the command. One-time setup.
- **Funnel needs explicit enabling** too, per-machine, in the [Tailscale admin console](https://login.tailscale.com/admin/acls) under ACLs.

Both commands register a temporary `.ddev/config.tailscale.yaml` (gitignored), expose the Vite dev server on port 8443 so HMR works on the test device, and clean up when you hit Ctrl+C.

Run the command in one terminal and `make start` in another.

## Versioning & releases (release-please)

The starter ships with a [release-please](https://github.com/googleapis/release-please) GitHub Action at `.github/workflows/release-please.yml`. On every push to `main` it:

1. Reads your [conventional commits](https://www.conventionalcommits.org) since the last tag (`feat:` → minor bump, `fix:` → patch, `feat!:` or `BREAKING CHANGE:` → major)
2. Opens or updates a PR titled `chore(main): release X.Y.Z` with the computed version + changelog
3. Merging that PR tags the commit (`vX.Y.Z`), publishes a GitHub Release, and writes/updates `CHANGELOG.md`

### Setup after forking

1. **Enable Actions on the fork.** When you fork a repo with workflow files, GitHub disables them by default. Go to the Actions tab → click _"I understand my workflows, go ahead and enable them"_.

2. **Check workflow permissions.** Settings → Actions → General → Workflow permissions:
   - Select **"Read and write permissions"**
   - Check **"Allow GitHub Actions to create and approve pull requests"**

   These two settings let release-please open PRs and write tags/releases using the built-in `GITHUB_TOKEN` — **no personal access token needed**.

3. **Bootstrap your initial version** by committing with the `Release-As:` trailer:
   ```bash
   git commit --allow-empty -m "chore: bootstrap release-please" -m "Release-As: 1.0.0"
   git push
   ```
   This forces the next release PR to the version you specify, regardless of what the commit types would have produced. Use whenever you want to jump versions (e.g. `5.0.0` for a Craft-5-aligned starter).

### Writing commits that produce good changelogs

| Commit prefix                              | Bump  | Example                                                       |
| ------------------------------------------ | ----- | ------------------------------------------------------------- |
| `feat:`                                    | minor | `feat(cli): add critical CSS opt-in prompt`                   |
| `fix:`                                     | patch | `fix(Makefile): tailscale targets don't propagate exit codes` |
| `feat!:` / `BREAKING CHANGE:` in body      | major | `feat!: drop PHP 8.2 support`                                 |
| `chore:` / `docs:` / `refactor:` / `test:` | none  | (no release, shows in changelog under "Other" if scoped)      |

Scopes (`feat(cli):`, `fix(Makefile):`) group related changes in the generated CHANGELOG and make release notes easier to scan. The starter's own history is a live example — see [commit log](https://github.com/LindemannRock/craft-starter/commits/main).

### Advanced: chaining workflows off releases

GitHub intentionally blocks workflows triggered by `GITHUB_TOKEN` from firing other workflows (prevents infinite loops). If you have a `deploy.yml` that runs on `on: release: published` and you want it to fire when release-please publishes a release, use a personal access token:

1. Create a fine-grained PAT with `contents: write` + `pull-requests: write` on your repo
2. Save it as a repo secret named `RELEASE_TOKEN`
3. Add `token: ${{ secrets.RELEASE_TOKEN }}` back to the release-please step

Without a PAT, releases are still tagged and published — they just won't trigger other workflows.

## Support

- **Issues**: [GitHub Issues](https://github.com/LindemannRock/craft-starter/issues)
- **Email**: [support@lindemannrock.com](mailto:support@lindemannrock.com)

## License

MIT © [LindemannRock](https://lindemannrock.com). See [LICENSE.md](LICENSE.md) for the full text — use it, fork it, ship it.

---

Developed by [LindemannRock](https://lindemannrock.com)
