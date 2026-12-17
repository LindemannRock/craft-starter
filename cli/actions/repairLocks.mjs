import {execFileSync} from 'node:child_process';

// Exercise the actual container tools before deleting any database or dependencies.
// Use a temporary npm working directory even on npm releases that clean node_modules during ci.
export function validateRepairLocks(run = execFileSync) {
	const options = {stdio: 'inherit'};
	run('ddev', ['composer', 'validate', '--no-check-publish', '--check-lock', '--no-plugins'], options);
	run('ddev', ['composer', 'install', '--dry-run', '--no-interaction', '--no-scripts', '--no-plugins'], options);
	run('ddev', ['exec', '--raw', '--', 'sh', '-ec', `
		tmp=$(mktemp -d)
		trap 'rm -rf "$tmp"' EXIT
		cp package.json package-lock.json "$tmp/"
		if [ -f .npmrc ]; then cp .npmrc "$tmp/"; fi
		if [ -d .craft-starter ]; then ln -s "$PWD/.craft-starter" "$tmp/.craft-starter"; fi
		cd "$tmp"
		npm ci --dry-run --ignore-scripts --no-audit --no-fund --include=optional --legacy-peer-deps >/dev/null
	`], options);
}
