#!/usr/bin/env node

/**
 * Interactive update picker — single entry point replacing the scattered
 * `make update-*` targets. Runs on the host (not inside DDEV) and shells out
 * to the right command per selection.
 *
 * For Craft + plugins we run `craft update` to fetch the list, parse it, and
 * present a multiselect so the user can pick exactly which packages to apply.
 *
 * @copyright 2026 LindemannRock
 * @license MIT
 */

import { SOURCE_CHECKOUT } from '../paths.mjs';
import * as p from '@clack/prompts';
import pc from 'picocolors';
import { spawn } from 'child_process';
import { cancel } from '../utils/cancel.mjs';
import { requireProject } from '../utils/preflight.mjs';
import { readSetupManifest } from '../actions/setupManifest.mjs';
import { resolveCraftProfile } from '../config/craft-profiles.mjs';

const craftProfile = resolveCraftProfile(readSetupManifest()?.craft);
const craftUpdateArgs = ['exec', ...craftProfile.commands.update];
const craftUpdateLabel = `ddev ${craftUpdateArgs.join(' ')}`;

const TARGETS = [
	{ value: 'craft', label: 'Craft CMS + plugins', hint: 'pick which packages to update' },
	{ value: 'composer', label: 'Composer packages', hint: 'updates all Composer deps' },
	{ value: 'npm', label: 'Frontend packages', hint: 'vite, tailwind, alpine, etc. (npm-check-updates)' },
	{ value: 'cli', label: 'CLI tooling', hint: SOURCE_CHECKOUT ? 'scaffolding packages in cli/ (npm-check-updates)' : 'update the project’s Craft Starter CLI' },
	{ value: 'all', label: 'Everything', hint: 'Craft + plugins + Composer + Frontend + CLI' },
	{ value: 'cancel', label: pc.red('Cancel') },
];

function runShell(command, args) {
	return new Promise((resolve) => {
		const child = spawn(command, args, { stdio: 'inherit' });
		child.on('error', () => resolve(1));
		child.on('exit', (code) => resolve(code ?? 1));
	});
}

function captureShell(command, args) {
	return new Promise((resolve) => {
		const child = spawn(command, args, { stdio: ['inherit', 'pipe', 'inherit'] });
		let out = '';
		child.stdout.on('data', (d) => {
			out += d.toString();
		});
		child.on('exit', (code) => resolve({ code: code ?? 1, stdout: out }));
	});
}

// eslint-disable-next-line no-control-regex
const ANSI_RE = /\x1B\[[0-?]*[ -/]*[@-~]/g;

function parseUpdates(output) {
	const clean = output.replace(ANSI_RE, '');
	const updates = [];
	// Lines look like:   "    - craft 5.9.20 => 5.9.22"
	const re = /^\s*-\s+(\S+)\s+(\S+)\s*=>\s*(\S+)\s*$/gm;
	let m;
	while ((m = re.exec(clean)) !== null) {
		updates.push({ handle: m[1], from: m[2], to: m[3] });
	}
	return updates;
}

async function runCraftInteractive() {
	p.log.step('Fetching available Craft + plugin updates…');
	const { code, stdout } = await captureShell('ddev', craftUpdateArgs);
	process.stdout.write(stdout);
	if (code !== 0) {
		p.log.warn('Failed to fetch update list.');
		return code;
	}

	if (craftProfile.major === 6) {
		p.log.info('Craft 6 reports updates in its native table. Review the output and run ddev exec php craft update <handle> to select one.');
		return 0;
	}
	const updates = parseUpdates(stdout);
	if (updates.length === 0) {
		return 0;
	}

	const picks = await p.multiselect({
		message: 'Which packages do you want to update?',
		options: updates.map((u) => ({
			value: u.handle,
			label: u.handle,
			hint: `${u.from} → ${u.to}`,
		})),
		initialValues: updates.map((u) => u.handle),
		required: false,
	});
	if (p.isCancel(picks)) cancel();
	if (!picks || picks.length === 0) {
		p.log.info('No packages selected — skipping.');
		return 0;
	}

	// If everything is selected, a single `update all` is faster than N invocations.
	if (picks.length === updates.length) {
		p.log.step(`${craftUpdateLabel} all`);
		return runShell('ddev', [...craftUpdateArgs, 'all']);
	}

	let runCode = 0;
	for (const handle of picks) {
		p.log.step(`${craftUpdateLabel} ${handle}`);
		const c = await runShell('ddev', [...craftUpdateArgs, handle]);
		if (c !== 0) {
			p.log.warn(`Update for ${handle} failed — continuing.`);
			runCode = c;
		}
	}
	return runCode;
}

async function runTarget(target, { interactive = true } = {}) {
	if (target === 'craft') {
		if (interactive) return runCraftInteractive();
		// "Everything" path — apply all without prompting
		p.log.step(`${craftUpdateLabel} all`);
		return runShell('ddev', [...craftUpdateArgs, 'all']);
	}
	p.log.step(`make update-${target}`);
	return runShell('make', [`update-${target}`]);
}

async function main() {
	p.intro(pc.bgCyan(pc.black(' Update ')));
	requireProject();

	const choice = await p.select({
		message: 'What would you like to update?',
		options: TARGETS,
	});
	if (p.isCancel(choice) || choice === 'cancel') cancel();

	const isAll = choice === 'all';
	const order = isAll ? ['craft', 'composer', 'npm', 'cli'] : [choice];
	let failed = false;
	for (const t of order) {
		const code = await runTarget(t, { interactive: !isAll });
		if (code !== 0) {
			failed = true;
			if (isAll) p.log.warn(`update-${t} failed. Remaining updates skipped.`);
			break;
		}
	}

	p.outro(failed ? pc.red('One or more updates failed — see output above.') : pc.green('Done.'));
	process.exit(failed ? 1 : 0);
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
