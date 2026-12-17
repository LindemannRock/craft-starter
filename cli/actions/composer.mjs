/**
 * Writes composer.json from the selected plugins.
 *
 * Reconciles generator-owned dependencies while preserving packages the
 * project added manually.
 *
 * @copyright 2026 LindemannRock
 * @license MIT
 */

import fs from 'fs';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import path from 'path';
import { ROOT } from '../paths.mjs';
import {
	allManagedPlatformPackages,
	composerConfigForCraftProfile,
	resolveCraftProfile,
} from '../config/craft-profiles.mjs';

export function updateComposer(
	{ selectedLr, selectedTp, selectedHosting, useRedisCache, craftProfile, craftReleaseChannel },
	{ root = ROOT } = {},
) {
	const composerPath = path.join(root, 'composer.json');
	const composer = JSON.parse(fs.readFileSync(composerPath, 'utf-8'));
	const profile = resolveCraftProfile(craftProfile);
	const platform = composerConfigForCraftProfile(profile, craftReleaseChannel);
	// A separate framework scaffold owns its Composer application metadata.
	// The default Craft 5 profile keeps existing scripts/autoload additions
	// intact when a project is reset and created again.
	if (profile.scaffold) applyProjectComposer(composer, platform.project);

	composer.require ??= {};
	composer['require-dev'] ??= {};

	// Registry membership does not imply ownership of a project's dependencies.
	const managedPackages = allManagedPlatformPackages();
	for (const packageName of managedPackages) {
		delete composer.require[packageName];
		delete composer['require-dev'][packageName];
	}
	Object.assign(composer.require, platform.require);
	Object.assign(composer['require-dev'], platform.requireDev);

	// Optional infrastructure
	if (useRedisCache && platform.redis) {
		composer.require[platform.redis.name] = platform.redis.version;
	}

	// Add selections
	for (const pl of selectedLr) {
		composer.require[pl.value] = pl.version;
	}
	for (const pl of selectedTp) {
		composer.require[pl.value] = pl.version;
	}
	for (const pkg of selectedHosting.packages) {
		composer.require[pkg.name] = pkg.version;
	}

	fs.writeFileSync(composerPath, JSON.stringify(composer, null, '\t') + '\n');
}

function applyProjectComposer(composer, project) {
	setOrDelete(composer, 'autoload', normalizeAutoload(project.autoload));
	setOrDelete(composer, 'autoload-dev', normalizeAutoload(project.autoloadDev));
	setOrDelete(composer, 'scripts', project.scripts ? structuredClone(project.scripts) : null);
	setOrDelete(composer, 'extra', project.extra ? structuredClone(project.extra) : null);

	composer.config ??= {};
	composer.config['allow-plugins'] = { ...project.allowPlugins };
	composer.config['sort-packages'] = true;
	composer.config['optimize-autoloader'] = true;
}

function normalizeAutoload(value) {
	if (!value) return null;
	return { 'psr-4': { ...value.psr4 } };
}

function setOrDelete(target, key, value) {
	if (value === null) delete target[key];
	else target[key] = value;
}

// Check the pinned beta against Composer policy before changing the export.
// PHP extensions are supplied by DDEV, which checks them during installation.
export function checkBetaDependencies(craftProfile, craftReleaseChannel, run = execFileSync, root = ROOT) {
	const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-beta-'));
	try {
		const file = path.join(temp, 'composer.json');
		fs.copyFileSync(path.join(root, 'composer.json'), file);
		updateComposer({craftProfile, craftReleaseChannel, selectedLr: [], selectedTp: [], selectedHosting: {packages: []}}, {root: temp});
		const pkg = JSON.parse(fs.readFileSync(file, 'utf8'));
		pkg.config.platform ??= {};
		pkg.config.platform.php = craftProfile.php.default;
		fs.writeFileSync(file, JSON.stringify(pkg));
		run('composer', ['update', '--dry-run', '--no-plugins', '--no-scripts', '--no-interaction',
			'--no-progress', '--ignore-platform-req=ext-*'], {cwd: temp, stdio: 'pipe'});
	} catch (error) {
		throw new Error('Craft beta dependencies could not be resolved. The export is unchanged. Review Composer output or choose Craft 5.\n' + (error.stderr?.toString() || error.message));
	} finally {
		fs.rmSync(temp, {recursive: true, force: true});
	}
}
