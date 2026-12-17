/**
 * Preflight checks — make sure the machine can actually run the installer.
 *
 * Runs before any prompts so users with missing prerequisites get a clean,
 * actionable error instead of a cryptic shell failure halfway through the
 * install pipeline.
 *
 * Checks (in order):
 *   1. Node version (we already ran, so we just compare)
 *   2. Docker installed
 *   3. Docker daemon running
 *   4. DDEV installed
 *
 * @copyright 2026 LindemannRock
 * @license MIT
 */

import fs from 'fs';
import { execSync } from 'child_process';
import * as p from '@clack/prompts';
import pc from 'picocolors';
import { ROOT } from '../paths.mjs';
import { isDdevProjectReady } from './ddev.mjs';

const MIN_NODE_MAJOR = 22;

export function checkPrerequisites({ retryCommand = 'make create', requireComposer = false } = {}) {
	const problems = [];

	// -- Node version --------------------------------------------------------
	const [nodeMajor, nodeMinor] = process.versions.node.split('.').map(Number);
	if (nodeMajor < MIN_NODE_MAJOR || (nodeMajor === 22 && nodeMinor < 13) || nodeMajor === 23) {
		problems.push({
			name: `Node.js 22.13+ or 24+ required`,
			detail: `You're running Node ${process.versions.node}`,
			fix: 'Install from https://nodejs.org/ or use nvm: `nvm install 22 && nvm use 22`',
		});
	}

	// -- Docker --------------------------------------------------------------
	if (!commandExists('docker')) {
		problems.push({
			name: 'Docker is not installed',
			detail: 'DDEV needs Docker to run the project containers',
			fix: 'macOS / Windows: https://www.docker.com/products/docker-desktop\nLinux: https://docs.docker.com/engine/install/',
		});
	} else if (!dockerDaemonRunning()) {
		problems.push({
			name: 'Docker is installed but not running',
			detail: "The Docker daemon isn't responding",
			fix: 'Start Docker Desktop (macOS/Windows) or run `sudo systemctl start docker` (Linux)',
		});
	}

	// -- DDEV ----------------------------------------------------------------
	if (!commandExists('ddev')) {
		problems.push({
			name: 'DDEV is not installed',
			detail: 'The starter uses DDEV for local development',
			fix: 'Install: https://ddev.com/quickstart/\nmacOS: `brew install ddev/ddev/ddev`',
		});
	}

	if (requireComposer && !commandExists('composer')) {
		problems.push({
			name: 'Composer is not installed on the host',
			detail: 'The experimental Craft profile uses Composer to download its official application scaffold',
			fix: 'Install Composer: https://getcomposer.org/download/',
		});
	}

	if (problems.length === 0) return;

	// -- Report and exit -----------------------------------------------------
	console.log('');
	p.log.error(pc.bold('Prerequisites missing — cannot continue:'));

	for (const problem of problems) {
		console.log('');
		console.log(`  ${pc.red('✗')} ${pc.bold(problem.name)}`);
		console.log(`    ${pc.dim(problem.detail)}`);
		for (const line of problem.fix.split('\n')) {
			console.log(`    ${pc.cyan(line)}`);
		}
	}

	console.log('');
	p.outro(pc.red(`Install the missing prerequisites and run \`${retryCommand}\` again.`));
	process.exit(1);
}

/**
 * Check if a command exists on the user's PATH.
 * Uses `command -v` which is POSIX-compliant (works on macOS and Linux).
 *
 */
function commandExists(cmd) {
	try {
		execSync(`command -v ${cmd}`, { stdio: 'ignore', shell: '/bin/sh' });
		return true;
	} catch {
		return false;
	}
}

/**
 * Check if the Docker daemon is actually running (not just installed).
 * `docker info` fails silently if the daemon is down, even when the CLI exists.
 *
 */
function dockerDaemonRunning() {
	try {
		execSync('docker info', { stdio: 'ignore' });
		return true;
	} catch {
		return false;
	}
}

/**
 * Light check for interactive picker scripts (update.mjs, db.mjs, etc.)
 * that need a running DDEV project. Prints a helpful message and exits
 * if the project isn't ready — avoids cryptic Docker/DDEV errors.
 *
 * Call at the top of any picker that runs `ddev exec` commands.
 */
export function requireProject() {
	if (!fs.existsSync(`${ROOT}/.env`)) {
		p.log.error('No .env file found. Run ' + pc.bold('make install') + ' first.');
		process.exit(1);
	}

	if (!isDdevProjectReady({ cwd: ROOT })) {
		p.log.error('DDEV is not running. Run ' + pc.bold('make start') + ' or ' + pc.bold('ddev start') + ' first.');
		process.exit(1);
	}
}
