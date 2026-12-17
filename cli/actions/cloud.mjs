/**
 * Craft Cloud-specific generator helpers.
 *
 * @copyright 2026 LindemannRock
 * @license MIT
 */

import fs from 'fs';
import path from 'path';
import { ROOT } from '../paths.mjs';
import { resolveCraftProfile } from '../config/craft-profiles.mjs';

/**
 * Cloud builds the frontend and publishes webroot files to its artifact CDN.
 * Normalize choices that rely on a traditional persistent web server.
 */
export function applyCraftCloudDefaults(state) {
	if (state.selectedHosting?.value !== 'craft-cloud') return [];
	const profile = resolveCraftProfile(state.craftProfile);

	const notices = [];
	if (state.useCritical) {
		state.useCritical = false;
		notices.push('Critical CSS disabled — its Nginx SSI delivery is not available on Craft Cloud.');
	}
	if (state.commitBuildFiles) {
		state.commitBuildFiles = false;
		notices.push(`${profile.paths.build} will be ignored — Craft Cloud builds and publishes it to the artifact CDN.`);
	}

	return notices;
}

export function craftCloudConfig(phpVersion = resolveCraftProfile().php.default) {
	return [
		'# Managed by Craft Starter',
		`php-version: '${phpVersion}'`,
		"node-version: '22'",
		'npm-script: build',
		'',
	].join('\n');
}

export function reconcileCraftCloudConfig({ enabled, phpVersion, root = ROOT }) {
	const configPath = path.join(root, 'craft-cloud.yaml');
	if (fs.existsSync(configPath)) {
		const current = fs.readFileSync(configPath, 'utf8');
		const version = current.match(/^php-version: '(\d+\.\d+)'$/m)?.[1];
		const generated = craftCloudConfig(version);
		if (!version || (current !== generated && current !== generated.slice(generated.indexOf('\n') + 1))) {
			return path.relative(root, configPath);
		}
	}
	if (enabled) fs.writeFileSync(configPath, craftCloudConfig(phpVersion));
	else fs.rmSync(configPath, {force: true});
	return null;
}
