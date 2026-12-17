/**
 * Updates .ddev/config.yaml with the project name and timezone.
 * Also toggles the Chromium apt packages (and config.m1.yaml sidecar) based on
 * whether critical CSS is enabled — idempotent in both directions so re-running
 * `make create` with a different choice cleanly adds or removes them.
 *
 * @copyright 2026 LindemannRock
 * @license MIT
 */

import fs from 'fs';
import {parseDocument, isMap, isSeq} from 'yaml';
import path from 'path';
import {ROOT, CLI_DIR} from '../paths.mjs';
import {DDEV_UPLOAD_DIRS, resolveCraftProfile} from '../config/craft-profiles.mjs';

// Packages needed by headless Chromium (via rollup-plugin-critical → puppeteer).
// Order-preserving list so the committed config.yaml's order is respected.
const CHROMIUM_PACKAGES = [
	'libasound2',
	'libatk1.0-0',
	'libcairo2',
	'libgdk-pixbuf-xlib-2.0-0',
	'libgtk-3-0',
	'libnspr4',
	'libpango-1.0-0',
	'libpangocairo-1.0-0',
	'libx11-xcb1',
	'libxcomposite1',
	'libxcursor1',
	'libxdamage1',
	'libxfixes3',
	'libxi6',
	'libxrandr2',
	'libxrender1',
	'libxss1',
	'libxtst6',
	'fonts-liberation',
	'libappindicator3-1',
	'libnss3',
	'xdg-utils',
];
const CHROMIUM_SET = new Set(CHROMIUM_PACKAGES);

export function updateDdevConfig(
	{name, timezone},
	{useCritical = true, database = null, root = ROOT, cliDir = CLI_DIR, craftProfile} = {},
) {
	const profile = resolveCraftProfile(craftProfile);
	const ddevPath = path.join(root, '.ddev', 'config.yaml');
	const doc = ddevDocument(fs.readFileSync(ddevPath, 'utf8'));
	for (const [key, value] of Object.entries({name, timezone, type: profile.ddev.projectType, docroot: profile.ddev.docroot})) {
		doc.set(key, value);
	}
	const dirs = doc.get('upload_dirs');
	if (dirs && !isSeq(dirs)) throw new Error('Expected upload_dirs to be a list.');
	const old = dirs?.toJSON();
	if (!dirs || JSON.stringify(old) === JSON.stringify(DDEV_UPLOAD_DIRS) || (old.length === 2 && ['web/assets', 'public/assets'].includes(old[0]) && old[1] === 'storage')) {
		doc.set('upload_dirs', [...profile.ddev.uploadDirs]);
	}
	if (database) setDatabase(doc, database);
	const section = doc.get('database');
	if (isMap(section) && (!section.commentBefore || /^\s*Craft [56] |^\s*old comment/.test(section.commentBefore))) {
		section.commentBefore = profile.ddev.databaseComments.map(line => ' ' + line).join('\n');
	}
	const packages = doc.get('webimage_extra_packages');
	if (packages && !isSeq(packages)) throw new Error('Expected webimage_extra_packages to be a list.');
	const base = (packages?.toJSON() || []).filter(pkg => !CHROMIUM_SET.has(pkg));
	doc.set('webimage_extra_packages', useCritical ? [...base, ...CHROMIUM_PACKAGES] : base);
	doc.get('webimage_extra_packages').flow = true;
	fs.writeFileSync(ddevPath, serializeDdev(doc));

	// The Chromium sidecar applies to all platforms — delete when declined,
	// restore from template when re-enabled (works round-trip regardless of
	// what's committed to git HEAD).
	const file = fs.existsSync(path.join(root, '.ddev/config.m1.yaml')) ? 'config.m1.yaml' : 'config.chromium.yaml';
	const m1Path = path.join(root, '.ddev', file);
	const m1Template = path.join(cliDir, 'templates', 'critical', 'config.m1.yaml');
	if (useCritical) {
		if (!fs.existsSync(m1Path) && fs.existsSync(m1Template)) {
			fs.copyFileSync(m1Template, m1Path);
		}
	} else if (fs.existsSync(m1Path)) {
		const current = fs.readFileSync(m1Path, 'utf-8');
		const template = fs.existsSync(m1Template) ? fs.readFileSync(m1Template, 'utf-8') : null;
		if (template !== null && current === template) {
			fs.rmSync(m1Path);
		} else {
			return '.ddev/' + file;
		}
	}

	return null;
}

export function updateDatabaseComments(ddevConfig, comments) {
	const rendered = comments.map((comment) => `    # ${comment}`).join('\n');
	return ddevConfig.replace(/(^database:\n)(?:    #.*\n)*/m, `$1${rendered}\n`);
}

export function ddevDocument(source) {
	const doc = parseDocument(source);
	if (doc.errors.length || !isMap(doc.contents)) throw new Error('Invalid DDEV YAML. No changes made.');
	return doc;
}

export function serializeDdev(doc) {
	return doc.toString({indent: 4, flowCollectionPadding: false, lineWidth: 0, defaultStringType: 'PLAIN'});
}

function setDatabase(doc, database) {
	doc.setIn(['database', 'type'], database.ddevType);
	doc.setIn(['database', 'version'], String(database.ddevVersion));
	doc.getIn(['database', 'version'], true).type = 'QUOTE_DOUBLE';
}

export function updateDatabaseConfig(ddevConfig, database) {
	const doc = ddevDocument(ddevConfig);
	setDatabase(doc, database);
	return serializeDdev(doc);
}
