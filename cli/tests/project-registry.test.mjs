import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CONFIG_FILE, projectPlugins, saveProjectPlugins } from '../config/project.mjs';
import { HOSTING_OPTIONS } from '../config/plugins.mjs';
import { catalogForCraftProfile } from '../config/craft-profiles.mjs';

describe('project registry', () => {
	let root;
	const plugin = { value: 'vendor/calendar', handle: 'calendar', label: 'Calendar', version: '^1.0' };

	beforeEach(() => {
		root = fs.mkdtempSync(path.join(os.tmpdir(), 'starter-catalog-'));
	});

	afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

	it('keeps local overrides and adopts updated package defaults', () => {
		saveProjectPlugins({ [plugin.value]: { version: '^2.0' } }, root);
		saveProjectPlugins({ 'agency/forms': { handle: 'forms', version: '^1', label: 'Forms' } }, root);
		saveProjectPlugins({ 'agency/forms': { version: '^2' } }, root);
		const updated = { ...plugin, hint: 'Updated description' };
		expect(projectPlugins([updated], root)).toEqual([
			{ ...updated, version: '^2.0' },
			{ value: 'agency/forms', handle: 'forms', version: '^2', label: 'Forms' },
		]);
		expect(updated.version).toBe('^1.0');
		saveProjectPlugins({ [plugin.value]: false }, root);
		expect(projectPlugins([updated], root).map(item => item.handle)).toEqual(['forms']);
	});

	it('updates the active profile and leaves sibling constraints intact', () => {
		saveProjectPlugins({[plugin.value]: {...plugin, craft: {5: {version: '^2', hint: 'Five'}, 6: {version: '^3'}}}}, root);
		saveProjectPlugins({[plugin.value]: {version: '^2.1'}}, root, 5);
		const entries = projectPlugins([plugin], root);
		expect(catalogForCraftProfile(entries, 5)[0]).toMatchObject({version: '^2.1', hint: 'Five'});
		expect(catalogForCraftProfile(entries, 6)[0].version).toBe('^3');
	});
	it('preserves malformed config instead of overwriting it', () => {
		const file = path.join(root, CONFIG_FILE);
		fs.writeFileSync(file, '{');
		expect(() => saveProjectPlugins({ [plugin.value]: false }, root)).toThrow();
		expect(fs.readFileSync(file, 'utf8')).toBe('{');
	});

	it('offers self-hosting to both Craft versions', () => {
		for (const major of [5, 6]) {
			expect(catalogForCraftProfile(HOSTING_OPTIONS, major).map(item => item.value)).toContain('none');
		}
	});
});
