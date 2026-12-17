import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {parse} from 'yaml';
import {DDEV_UPLOAD_DIRS} from '../config/craft-profiles.mjs';
import {localSyncSettings, syncChecks, liveSyncChecks} from '../actions/sync.mjs';
import {updateDdevConfig} from '../actions/ddev.mjs';

const roots = [];
afterEach(() => {
	for (const root of roots.splice(0)) fs.rmSync(root, {recursive: true});
});
function fixture() {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-sync-'));
	roots.push(root);
	fs.mkdirSync(path.join(root, '.ddev'));
	return {root, file: path.join(root, '.ddev/config.local.yaml')};
}

describe('DDEV filesystem settings', () => {
	it('inherits DDEV mode and keeps assets as the default file import target', () => {
		const config = parse(fs.readFileSync(new URL('../../.ddev/config.yaml', import.meta.url), 'utf8'));
		expect(config.performance_mode).toBeUndefined();
		expect(config.upload_dirs).toEqual(DDEV_UPLOAD_DIRS);
		expect(config.upload_dirs[0]).toBe('assets');
	});
	it('leaves custom project directories and explicit mode alone', () => {
		const {root} = fixture();
		const file = path.join(root, '.ddev/config.yaml');
		const custom = 'performance_mode: none\nupload_dirs:\n    - uploads\n    - ../private\n';
		fs.writeFileSync(file, custom);
		updateDdevConfig({name: 'demo', timezone: 'UTC'}, {root, useCritical: false});
		expect(parse(fs.readFileSync(file, 'utf8'))).toMatchObject(parse(custom));
	});
	it('only writes a local file on opt-in', () => {
		const {root, file} = fixture();
		localSyncSettings(root).save('inherit');
		expect(fs.existsSync(file)).toBe(false);
		localSyncSettings(root).save('none');
		expect(localSyncSettings(root).mode).toBe('none');
	});
	it('preserves local comments and other preferences when switching back to automatic', () => {
		const {root, file} = fixture();
		fs.writeFileSync(file, '# My choice\nxdebug_enabled: true\n');
		localSyncSettings(root).save('mutagen');
		localSyncSettings(root).save('inherit');
		expect(fs.readFileSync(file, 'utf8')).toBe('# My choice\nxdebug_enabled: true\n');
	});
	it('refuses to rewrite invalid local YAML', () => {
		const {root, file} = fixture();
		fs.writeFileSync(file, 'test: [');
		expect(() => localSyncSettings(root)).toThrow(/invalid YAML/);
	});
});

describe('sync diagnostics', () => {
	const raw = {status: 'running', services: {web: {status: 'running'}}, docroot: 'web', type: 'craftcms'};
	it('accepts direct mounts without Mutagen', () => {
		expect(syncChecks({raw: {...raw, mutagen_enabled: false}}, {}).every(c => c.level === 'ok')).toBe(true);
	});
	it('flags conflicts independently from mount suggestions', () => {
		const checks = syncChecks({raw: {...raw, mutagen_enabled: true, mutagen_status: 'problems'}}, {upload_dirs: ['web/assets', 'storage']});
		expect(checks.some(c => c.level === 'error')).toBe(true);
		expect(checks.some(c => c.message.includes('web/web/assets'))).toBe(true);
	});
	it('accepts a healthy session and directory trailing slashes', () => {
		const checks = syncChecks({raw: {...raw, mutagen_enabled: true, mutagen_status: 'ok'}}, {upload_dirs: DDEV_UPLOAD_DIRS.map(dir => dir + '/')});
		expect(checks.every(c => c.level === 'ok')).toBe(true);
	});
	it('reports unavailable DDEV', () => {
		expect(syncChecks(null, {})[0].level).toBe('error');
	});
});

describe('live filesystem checks', () => {
	it('detects stale lockfiles and missing mounts even with a healthy session', () => {
		const {root} = fixture();
		fs.writeFileSync(path.join(root, 'composer.lock'), 'changed');
		const run = () => ({status: 0, stdout: '/var/www\n/var/www/html/vendor\n'});
		const checks = liveSyncChecks('public', {root, run});
		expect(checks[0].message).toContain('../node_modules');
		expect(checks[0].message).not.toContain('../vendor');
		expect(checks[1].message).toContain('composer.lock');
		expect(checks[1].level).toBe('warn');
	});
	it('reports probe failures separately from missing mounts', () => {
		const checks = liveSyncChecks('web', {run: () => ({status: 1})});
		expect(checks).toHaveLength(1);
		expect(checks[0].message).toContain('Could not inspect');
		expect(checks[0].blocksRepair).toBe(true);
	});
});
