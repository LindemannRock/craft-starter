/**
 * Sync PHP version across `.ddev/config.yaml` (`php_version`) and
 * `composer.json` (`config.platform.php`). They must match — if DDEV runs
 * 8.3 but composer resolves for 8.2, you get inconsistent dependency
 * resolution.
 *
 * Used by `make create` (during scaffolding) and by `make php-version` for
 * targeted upgrades on existing projects.
 *
 * @copyright 2026 LindemannRock
 * @license MIT
 */

import fs from 'fs';
import {ddevDocument, serializeDdev} from './ddev.mjs';
import path from 'path';
import {reconcileCraftCloudConfig} from './cloud.mjs';
import { ROOT } from '../paths.mjs';
import { resolveCraftProfile } from '../config/craft-profiles.mjs';

export function setPhpVersion(version, { craftProfile, root = ROOT } = {}) {
	const profile = resolveCraftProfile(craftProfile);
	const supportedVersions = profile.php.options.map(({ value }) => value);
	if (!supportedVersions.includes(version)) {
		throw new Error(
			`Unsupported PHP version "${version}" for ${profile.label}. Supported: ${supportedVersions.join(', ')}`,
		);
	}

	const ddevPath = path.join(root, '.ddev', 'config.yaml');
	const composerPath = path.join(root, 'composer.json');

	// Parse both documents before writing either one.
	const originalComposer = fs.readFileSync(composerPath, 'utf8');
	const composer = JSON.parse(originalComposer);
	const cloudPath = path.join(root, 'craft-cloud.yaml');
	const cloud = fs.existsSync(cloudPath) ? fs.readFileSync(cloudPath, 'utf8') : null;
	const original = fs.readFileSync(ddevPath, 'utf8');
	const doc = ddevDocument(original);
	doc.set('php_version', version);
	doc.get('php_version', true).type = 'QUOTE_DOUBLE';
	const yaml = serializeDdev(doc);
	if (ddevDocument(yaml).get('php_version') !== version) throw new Error('Unable to set the DDEV PHP version.');
	composer.config ??= {};
	composer.config.platform ??= {};
	composer.config.platform.php = version;
	fs.writeFileSync(ddevPath, yaml);
	try {
		fs.writeFileSync(composerPath, JSON.stringify(composer, null, '\t') + '\n');
		if (cloud !== null) {
			const preserved = reconcileCraftCloudConfig({enabled: true, phpVersion: version, root});
			return preserved ? 'preserved' : 'updated';
		}
	} catch (error) {
		fs.writeFileSync(ddevPath, original);
		if (fs.readFileSync(composerPath, 'utf8') !== originalComposer) fs.writeFileSync(composerPath, originalComposer);
		if (cloud !== null && fs.readFileSync(cloudPath, 'utf8') !== cloud) fs.writeFileSync(cloudPath, cloud);
		throw error;
	}
}
