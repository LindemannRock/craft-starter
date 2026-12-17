# LindemannRock Craft CLI

This project uses a pinned local installation of `@lindemannrock/craft-cli`. Install Node 22.13+ on the 22 line or Node 24+, npm 10+, GNU Make, Docker and DDEV 1.25+. On Windows use WSL2 and keep the checkout on the Linux filesystem. Craft 6 is experimental and also needs Composer on the host.

> Use Craft 5 for new projects. The pinned Craft 6 beta.4 currently fails Composer advisory checks for its required GraphQL dependency. The experimental preflight stops before scaffolding. Keep the checks enabled until a compatible release is available.

## PHP and database choices

New Craft 5 projects default to PHP 8.5 and MySQL 8.4. Match the hosting environment when it differs. Craft 5 offers PHP 8.2 through 8.5. Craft 6 requires PHP 8.5 and its database options remain unverified while Composer blocks setup. Both menus offer MySQL 8.4 or 8.0 and PostgreSQL 18, 17 or 16. DDEV selects the patch release within each series.

Run `make doctor` to see the connected database and PHP versions. Updating the CLI leaves existing projects on their configured versions. Use `make php-version` to change DDEV, Composer and starter-managed Craft Cloud settings. Review customized Cloud files manually. After restarting DDEV, run `ddev composer update --lock` and `ddev composer check-platform-reqs` and resolve incompatible dependencies. Back up the database and plan a separate migration for any database version change.

## Starting work

- **New export only** — Run `make create` before installing dependencies. Keep the original scaffold intact until setup completes. Local registry edits belong in `craft-starter.config.json`. A fresh checkout may need network access for the npm bootstrap. The Makefile runs the pinned CLI in isolation if the local installation is incomplete.
- **Existing site** — Restore local secrets from your team or run `make init-env` to create local settings from the saved manifest. Review .env before installing. Restore an existing security key if the development database contains encrypted data. Complete any missing service settings. Run `make install` to install dependencies, initialize an empty local database if necessary, apply migrations and build assets. Use only a local development database. If you need the team database, request a local copy first.
- **Interrupted setup** — Run `make install` for an installation marked pending after scaffolding. If scaffolding itself failed, preserve the original directory and retry with a new export. Do not reset a database to fix missing local settings.
- **Daily work** — Run `make start` for Vite or `make build` for a production build. DDEV owns Composer and npm dependencies. Keep the CLI in devDependencies and include dev dependencies in the frontend build stage.

## Diagnosis and recovery

`make doctor-ddev` checks infrastructure without booting Craft. `make doctor-sync` adds Mutagen diagnostics. `make doctor` also boots the application and queries the database. Third-party startup code can write caches or logs. Both profiles check for pending Project Config changes when external YAML is available. `make verify` reports missing required environment values and TODO placeholders. It cannot validate credentials or guarantee deployment readiness.

Successful `make redis` choices update project defaults in an existing setup manifest. Review that change with the team.

Use `make settings` for local filesystem preferences and `make repair` to review recovery options. Back up changes on both sides before resetting Mutagen. DDEV resolves upload directories relative to the document root. Set the first entry to your real asset directory. File imports can replace the target contents. Never target vendor, node_modules, logs or backups.

## Updates

Run `make update-cli` with DDEV running to select a compatible release. Pin a specific version with `CLI_VERSION=1.2.3`. Review the migration guide before passing `ALLOW_MAJOR=1` with an exact new major. Inspect and commit package.json and package-lock.json together. The Makefile belongs to the project. Compare it with the current starter when migrating from an earlier pilot. A file-based pilot needs its .tgz archive committed until the dependency and lock point to a published version. Test a clean checkout before retiring the archive.

Project-specific Make targets belong in the site Makefile. Use `make registry` to edit local catalog overrides. A disabled entry affects selection only. Installed packages and plugin state belong to Composer and Craft Project Config. A removed upstream default can leave a partial override. Supply its handle, label and version or remove the override. Preserve custom templates under `.craft-starter/plugins/`.

## Migrating a copied CLI

1. Use a clean branch and back up the development database. Inventory Make targets, registry changes, template edits, DDEV overrides and the old CLI version.
2. Compare with the original starter. Preserve custom templates, migrate registry changes to the root JSON and keep all application files in place.
3. Take the thin Makefile from the matching release, merge local targets and add the exact CLI dev dependency. Run npm inside DDEV and review the lockfile. Preserve .env and Project Config. For legacy projects without a setup manifest, restore .env manually and verify profile compatibility.
4. Test `make help`, `make doctor-ddev`, then `make doctor` and a clean install on a disposable copy. Check the site, CP, builds and Git diff. Keep the old cli directory until verification passes. Never run create to migrate.
5. To roll back, restore the previous Makefile, CLI, manifest, package files and locks from Git. Restore the database backup if migrations ran.

See DEPLOYMENT.md in the project for hosting-specific requirements.
