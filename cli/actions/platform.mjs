/** Materialize framework-owned files for profiles with a separate project architecture. */

import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { ROOT, CLI_DIR } from '../paths.mjs';
import { resolveCraftProfile } from '../config/craft-profiles.mjs';

export function applyPlatformScaffold({ craftProfile, root = ROOT, scaffoldRoot } = {}) {
	const profile = resolveCraftProfile(craftProfile);
	const scaffold = profile.scaffold;
	if (!scaffold) return false;

	// A pending setup can safely resume without replacing files that may have
	// been edited while diagnosing the failed installation.
	if (isScaffoldMaterialized(profile, root)) {
		return false;
	}

	let temporaryRoot = null;
	try {
		if (!scaffoldRoot) {
			temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), `${profile.id}-scaffold-`));
			execFileSync(
				'composer',
				[
					'create-project',
					`${scaffold.package}:${scaffold.version}`,
					temporaryRoot,
					'--no-install',
					'--no-scripts',
					'--no-interaction',
					'--ignore-platform-reqs',
				],
				{ cwd: root, stdio: 'pipe' },
			);
			scaffoldRoot = temporaryRoot;
		}

		const overlay = path.join(CLI_DIR, scaffold.overlay);
		if (!fs.existsSync(overlay)) throw new Error('Missing Craft overlay.');
		for (const input of scaffold.copy) {
			if (!fs.existsSync(path.join(scaffoldRoot, input))) throw new Error('Official scaffold is missing ' + input);
		}
		const names = new Set([...scaffold.moves.flat(), ...scaffold.remove, ...scaffold.copy,
			...fs.readdirSync(overlay)].map(file => file.split('/')[0]));
		stagePlatform(root, names, staged => materialize(staged, scaffold, scaffoldRoot, overlay));
		return true;
	} finally {
		if (temporaryRoot) fs.rmSync(temporaryRoot, { recursive: true, force: true });
	}
}

function isScaffoldMaterialized(profile, root) {
	const scaffold = profile.scaffold;
	return (
		!fs.existsSync(path.join(root, 'bootstrap.php')) &&
		scaffold.copy.every((relativePath) => fs.existsSync(path.join(root, relativePath))) &&
		fs.existsSync(path.join(root, profile.paths.generalConfig)) &&
		fs.existsSync(path.join(root, profile.paths.viteConfig)) &&
		fs.existsSync(path.join(root, profile.paths.templates))
	);
}

function mergeMove(source, destination) {
	if (!fs.existsSync(source)) return;
	copy(source, destination);
	fs.rmSync(source, { recursive: true, force: true });
}

function copy(source, destination) {
	fs.mkdirSync(path.dirname(destination), { recursive: true });
	fs.cpSync(source, destination, { recursive: true, force: true });
}

function patchLaravelAppConfig(filename) {
	let content = fs.readFileSync(filename, 'utf-8');
	if (!content.includes("'timezone' => 'UTC',")) throw new Error('Unsupported scaffold timezone configuration.');
	content = content.replace("'timezone' => 'UTC',", "'timezone' => env('CRAFT_TIMEZONE', 'UTC'),");
	fs.writeFileSync(filename, content);
}

function stagePlatform(root, names, apply) {
	const work = fs.mkdtempSync(path.join(root, '.craft-stage-'));
	const staged = path.join(work, 'next');
	const previous = path.join(work, 'previous');
	fs.mkdirSync(staged);
	fs.mkdirSync(previous);
	const moved = [];
	let cleanup = true;
	try {
		for (const name of names) {
			const source = path.join(root, name);
			if (fs.existsSync(source)) copy(source, path.join(staged, name));
		}
		apply(staged);
		for (const name of names) {
			const file = path.join(root, name);
			const saved = path.join(previous, name);
			const next = path.join(staged, name);
			if (fs.existsSync(file)) fs.renameSync(file, saved);
			moved.push({file, saved, next});
			if (fs.existsSync(next)) fs.renameSync(next, file);
		}
	} catch (error) {
		cleanup = false;
		for (const {file, saved, next} of moved.reverse()) {
			if (fs.existsSync(file)) fs.renameSync(file, next);
			if (fs.existsSync(saved)) fs.renameSync(saved, file);
		}
		cleanup = true;
		throw error;
	} finally {
		if (cleanup) fs.rmSync(work, {recursive: true, force: true});
	}
}

function materialize(root, scaffold, scaffoldRoot, overlay) {
	for (const [sourcePath, destinationPath] of scaffold.moves) {
		mergeMove(path.join(root, sourcePath), path.join(root, destinationPath));
	}
	for (const target of scaffold.remove) {
		fs.rmSync(path.join(root, target), { recursive: true, force: true });
	}
	for (const relativePath of scaffold.copy) {
		const source = path.join(scaffoldRoot, relativePath);
		if (!fs.existsSync(source)) throw new Error(`Official scaffold is missing ${relativePath}.`);
		copy(source, path.join(root, relativePath));
	}
	fs.cpSync(overlay, root, { recursive: true, force: true });
	patchLaravelAppConfig(path.join(root, 'config', 'app.php'));
	const mailConfig = path.join(root, 'config', 'mail.php');
	const mail = fs.readFileSync(mailConfig, 'utf-8');
	if (!mail.includes("    'from' => [")) throw new Error('Unsupported scaffold mail configuration.');
	const testRecipient = "    'to' => ['address' => env('MAIL_TEST_TO_ADDRESS')],";
	fs.writeFileSync(mailConfig, mail.replace("    'from' => [", `${testRecipient}\n\n    'from' => [`));
}
