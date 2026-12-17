#!/usr/bin/env node

/** Interactive repair picker for recoverable local-development problems. */

import fs from 'fs';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import path from 'path';
import {fileURLToPath} from 'url';
import {spawn} from 'child_process';
import * as p from '@clack/prompts';
import pc from 'picocolors';
import {diagnose, recommendedRepairs} from '../actions/doctor.mjs';
import {nukeRuntime} from '../actions/lifecycle.mjs';
import {readSetupManifest} from '../actions/setupManifest.mjs';
import {projectPin} from '../actions/cliPin.mjs';
import {ROOT} from '../paths.mjs';
import {getDdevDescription, isDdevDescriptionReady} from '../utils/ddev.mjs';
import {cancel} from '../utils/cancel.mjs';

export const REPAIR_ACTIONS = Object.freeze([
	{value: 'sync', label: 'Filesystem sync', hint: 'diagnose, flush, change local mode, or reset Mutagen'},
	{
		value: 'dependencies',
		label: 'Reinstall dependencies',
		hint: 'check sync and lockfiles, restore Composer packages and rebuild node_modules',
	},
	{value: 'logs', label: 'Clear logs', hint: 'delete local Craft log files'},
	{value: 'vite', label: 'Stop stuck Vite process', hint: 'kill the Vite process inside DDEV'},
	{
		value: 'runtime',
		label: 'Rebuild local runtime',
		hint: 'recreate DDEV/database, dependencies, build output, and runtime caches',
	},
]);

const MAKE_TARGETS = Object.freeze({
	dependencies: 'repair-dependencies',
	logs: 'repair-logs',
	vite: 'repair-vite',
});

function runShell(command, args) {
	return new Promise((resolve) => {
		const child = spawn(command, args, {cwd: ROOT, stdio: 'inherit'});
		child.on('error', () => resolve(1));
		child.on('exit', (code) => resolve(code ?? 1));
	});
}

async function repairSync(run) {
	const description = getDdevDescription();
	const enabled = isDdevDescriptionReady(description) && description.raw.mutagen_enabled;
	const action = await p.select({
		message: enabled ? 'Mutagen — ' + description.raw.mutagen_status : 'Mutagen inactive or DDEV unavailable',
		options: [
			{value: 'doctor-sync', label: 'Run diagnostics'},
			{value: 'settings', label: 'Change local sync preference'},
			...(enabled ? [
				{value: 'sync', label: 'Flush pending changes'},
				{value: 'reset', label: 'Reset Mutagen', hint: 'stops the project and removes the sync volume'},
			] : []),
			{value: 'cancel', label: 'Cancel'},
		],
	});
	if (p.isCancel(action) || action === 'cancel') cancel('Cancelled.');
	if (action === 'reset') {
		const confirmed = await p.confirm({
			message: 'Reset Mutagen and restart DDEV? Unsynced container changes will be lost. Confirm you have backed them up.',
			initialValue: false,
		});
		if (p.isCancel(confirmed) || !confirmed) cancel('Cancelled.');
		const code = await run('ddev', ['mutagen', 'reset']);
		return code || run('ddev', ['start']);
	}
	if (action === 'sync') return run('ddev', ['mutagen', 'sync']);
	return run('make', [action]);
}

async function checkRuntime() {
	await import('./check-repair.mjs');
	const {spec} = projectPin();
	const packageName = spec.startsWith('file:') ? 'file:' + path.resolve(spec.slice(5)) : '@lindemannrock/craft-cli@' + spec;
	const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'starter-bootstrap-'));
	try {
		execFileSync('npm', ['exec', '--yes', '--package=' + packageName, '--', 'craft-cli', '--version'], {cwd: temp, stdio: 'pipe'});
	} finally {
		fs.rmSync(temp, {recursive: true, force: true});
	}
}

export async function executeRepair(action, {run = runShell, nuke = nukeRuntime, preflight = checkRuntime, craftProfile} = {}) {
	if (action === 'sync') return repairSync(run);
	if (action === 'runtime') {
		await preflight();
		nuke({craftProfile});
		return run('make', ['install']);
	}

	const target = MAKE_TARGETS[action];
	if (!target) throw new Error(`Unknown repair action: ${action}`);
	return run('make', [target]);
}

async function reviewRecommendations() {
	const {checks} = diagnose();
	for (const check of checks) {
		if (check.level === 'error') p.log.error(check.message);
		if (check.level === 'warn') p.log.warn(check.message);
	}
	const choices = recommendedRepairs(checks);
	if (!choices.length) {
		p.outro('No guided change available. Review any findings above.');
		return;
	}
	const target = await p.select({
		message: 'Choose a change to review',
		options: [...choices, {value: 'cancel', label: 'Cancel'}],
	});
	if (p.isCancel(target) || target === 'cancel') cancel('Cancelled.');
	const confirmed = await p.confirm({
		message: 'Run make ' + target + '? ' + choices.find(choice => choice.value === target).label + '.',
		initialValue: false,
	});
	if (p.isCancel(confirmed) || !confirmed) cancel('Cancelled.');
	const code = await runShell('make', [target]);
	process.exitCode = code;
	p.outro(code ? 'Command failed. Check the output above.' : 'Command finished. Run make doctor to check again.');
}

async function main() {
	p.intro(pc.bgYellow(pc.black(' Repair ')));

	if (!fs.existsSync(path.join(ROOT, '.env'))) {
		p.outro(pc.red('Missing .env. Restore local settings or use make install.'));
		process.exit(1);
	}

	const action = await p.select({
		message: 'What would you like to repair?',
		options: [
			{value: 'review', label: 'Review recommendations', hint: 'run diagnostics before choosing a change'},
			...REPAIR_ACTIONS,
			{value: 'cancel', label: pc.red('Cancel')},
		],
	});
	if (p.isCancel(action) || action === 'cancel') cancel();

	if (action === 'review') return reviewRecommendations();
	if (action === 'logs') {
		const confirmed = await p.confirm({message: 'Delete local storage/logs/*.log files?', initialValue: false});
		if (p.isCancel(confirmed) || !confirmed) cancel('Cancelled.');
	}
	if (action === 'dependencies') {
		const confirmed = await p.confirm({message: 'Restore Composer packages and replace node_modules from lockfiles?', initialValue: false});
		if (p.isCancel(confirmed) || !confirmed) cancel('Cancelled.');
	}
	if (action === 'runtime') {
		const confirmed = await p.confirm({
			message:
				'Have you backed up the local database and unsynced changes? Rebuilding deletes the DDEV database, dependencies, build output, and runtime caches. Project source, .env, Project Config, and lockfiles are preserved.',
			initialValue: false,
		});
		if (p.isCancel(confirmed) || !confirmed) cancel('Cancelled.');
	}

	const craftProfile = readSetupManifest()?.craft;
	const code = await executeRepair(action, {craftProfile});
	if (code !== 0) {
		p.outro(pc.red('Repair failed — see output above.'));
		process.exit(1);
	}

	p.outro(pc.green(action === 'sync' ? 'Filesystem operation finished.' : 'Repair complete.'));
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) {
	main().catch((error) => {
		console.error(error);
		process.exit(1);
	});
}
