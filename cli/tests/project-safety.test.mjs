import {afterEach, describe, expect, it, vi} from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {assertFreshScaffold, scaffoldInputs, scaffoldFile, prepareLocalEnv} from '../actions/onboarding.mjs';
import {readSetupManifest, writeSetupManifest} from '../actions/setupManifest.mjs';
import {supportsCraftMajor, templateSource} from '../config/releases.mjs';
import {projectPlugins, saveProjectPlugins} from '../config/project.mjs';
import {setPhpVersion} from '../actions/php.mjs';
import {applyPlatformScaffold} from '../actions/platform.mjs';
import {reconcileCraftCloudConfig} from '../actions/cloud.mjs';

const roots = [];
function fixture() {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), 'starter-guard-'));
	roots.push(root);
	function write(name, text = '') {
		fs.mkdirSync(path.dirname(path.join(root, name)), {recursive: true});
		fs.writeFileSync(path.join(root, name), text);
	}
	const read = name => fs.readFileSync(path.join(root, name), 'utf8');
	write('composer.json', '{}');
	write('web/index.php', 'untouched');
	write(scaffoldFile, JSON.stringify(scaffoldInputs(root)));
	return {root, write, read};
}
afterEach(() => {
	vi.restoreAllMocks();
	for (const root of roots.splice(0)) fs.rmSync(root, {recursive: true, force: true});
});

describe('project ownership', () => {
	it.each(['.env', '.craft-starter.json', 'composer.lock', 'package-lock.json', 'config/project/project.yaml',
		'config/craft/project/project.yaml', 'web/index.php', 'storage/rebrand/icon.svg', 'craft-cloud.yaml', '.ddev/docker-compose.redis.yaml'])('refuses to replace %s', file => {
		const {root, read, write} = fixture();
		assertFreshScaffold(root);
		write(file, 'mine');
		expect(() => assertFreshScaffold(root)).toThrow();
		expect(read(file)).toBe('mine');
	});
	it.each(['broken', '{"schemaVersion":3}', '{"schemaVersion":1,"status":"unknown"}'])('rejects invalid manifest %s', data => {
		const {root, write} = fixture();
		write('.craft-starter.json', data);
		expect(() => readSetupManifest({root})).toThrow();
	});
	it.each(['craft5', 'craft6'])('initializes only local settings on %s', craftProfile => {
		const {root, write, read} = fixture();
		writeSetupManifest({
			craftProfile, project: {name: 'test', systemEmail: 'test@example.test', adminEmail: 'admin@example.test', language: 'en', timezone: 'UTC'},
			database: {value: 'mysql'}, sites: [{name: 'Demo', handle: 'en', language: 'en', urlPrefix: ''}],
		}, {root, status: 'complete'});
		write('composer.lock', 'mine');
		expect(prepareLocalEnv(root)).toBe(true);
		expect(read('.env')).toContain('https://test.ddev.site');
		expect(prepareLocalEnv(root)).toBe(false);
		expect(read('composer.lock')).toBe('mine');
		const result = spawnSync(process.execPath, [path.resolve('scripts/install-plugins.mjs')], {cwd: root, encoding: 'utf8'});
		expect(result.status).toBe(0);
		expect(result.stdout).toContain('Project Config');
	});
	it('leaves the original tree intact on missing Craft 6 inputs', () => {
		const {root, read} = fixture();
		expect(() => applyPlatformScaffold({craftProfile: 'craft6', root, scaffoldRoot: fixture().root})).toThrow(/missing/);
		expect(read('web/index.php')).toBe('untouched');
	});
	it('retains edited Cloud files including those with managed headers', () => {
		const {root, read, write} = fixture();
		write('craft-cloud.yaml', '# Managed by Craft Starter\ncustom: true\n');
		reconcileCraftCloudConfig({root, enabled: false});
		expect(read('craft-cloud.yaml')).toContain('custom');
	});
	it('updates PHP for unquoted YAML and preserves unrelated settings', () => {
		const {root, write, read} = fixture();
		write('.ddev/config.yaml', 'php_version: 8.3\nextra: yes # keep\n');
		setPhpVersion('8.4', {root});
		expect(read('.ddev/config.yaml')).toContain('php_version: "8.4"');
		expect(read('.ddev/config.yaml')).toContain('# keep');
		expect(JSON.parse(read('composer.json')).config.platform.php).toBe('8.4');
	});
});

describe('registry upgrades', () => {
	it('keeps orphaned overrides intact and can restore disabled custom entries', () => {
		const {root, read} = fixture();
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		saveProjectPlugins({'demo/test': {version: '^1'}}, root);
		expect(projectPlugins([], root)).toEqual([]);
		expect(warn).toHaveBeenCalledOnce();
		expect(read('craft-starter.config.json')).toContain('^1');
		saveProjectPlugins({'demo/test': {handle: 'test', label: 'Test'}}, root);
		saveProjectPlugins({'demo/test': false}, root);
		expect(projectPlugins([], root)).toEqual([]);
		saveProjectPlugins({'demo/test': {disabled: false}}, root);
		expect(projectPlugins([], root)[0].version).toBe('^1');
	});
	it('filters the wrong Craft major and uses the installed source reference', () => {
		const {root, write} = fixture();
		expect(supportsCraftMajor('^6.0', 5)).toBe(false);
		expect(supportsCraftMajor('^5.0 || ^6.0', 5)).toBe(true);
		expect(supportsCraftMajor('>=4', 5)).toBe(false);
		write('composer.lock', JSON.stringify({packages: [{name: 'vendor/test', source: {reference: 'pinned'}}]}));
		expect(templateSource({value: 'vendor/test'}, root).reference).toBe('pinned');
	});
});

it.each([true, false])('restores plugin environment names and generates a fresh local salt (legacy %s)', legacy => {
	const {root, read} = fixture();
	const plugin = {value: 'lindemannrock/craft-search-manager', handle: 'search-manager', version: '^5'};
	if (!legacy) Object.assign(plugin, {
		ipSaltEnv: 'SEARCH_MANAGER_IP_SALT',
		geoEnv: {country: 'SEARCH_MANAGER_DEFAULT_COUNTRY', city: 'SEARCH_MANAGER_DEFAULT_CITY'},
	});
	writeSetupManifest({
		project: {name: 'demo', adminEmail: 'admin@example.test', systemEmail: 'sys@example.test', language: 'en', timezone: 'UTC'},
		database: {value: 'mysql'}, sites: [{name: 'Demo', handle: 'en', language: 'en', urlPrefix: ''}],
		selectedLr: [plugin], geoFallback: {country: 'AE', city: 'Dubai'},
	}, {root, status: 'complete'});
	if (!legacy) expect(readSetupManifest({root}).plugins[0].ipSaltEnv).toBe(plugin.ipSaltEnv);
	prepareLocalEnv(root);
	const env = read('.env');
	expect(env).toMatch(/SEARCH_MANAGER_IP_SALT=["']?[a-f0-9]{64}/);
	expect(env).toContain('SEARCH_MANAGER_DEFAULT_COUNTRY=AE');
	expect(env).toMatch(/SEARCH_MANAGER_DEFAULT_CITY=["']?Dubai/);
});

it('requires the installed, pinned and locked CLI versions to agree before upgrades', async () => {
	const {projectPin} = await import('../actions/cliPin.mjs');
	const {root, write} = fixture();
	const name = '@lindemannrock/craft-cli';
	const pkg = {devDependencies: {[name]: '1.0.0'}};
	write('package.json', JSON.stringify(pkg));
	write('package-lock.json', JSON.stringify({packages: {'': pkg, ['node_modules/' + name]: {version: '1.0.0'}}}));
	expect(projectPin(root, '1.0.0').version).toBe('1.0.0');
	expect(() => projectPin(root, '2.0.0')).toThrow('CLI pin');
	write('node_modules/' + name + '/package.json', '{"version":"2.0.0"}');
	expect(() => projectPin(root, '1.0.0')).toThrow('CLI pin');
});

it('keeps branches and prereleases out of stable release comparisons', async () => {
	const {matchesChannel} = await import('../config/releases.mjs');
	expect(['dev-main', 'v1.0.0', '5.x-dev', '2.0.1', '3.0.0-rc1'].filter(v => matchesChannel(v))).toEqual(['v1.0.0', '2.0.1']);
	expect(matchesChannel('6.0.0-beta.4', 'beta')).toBe(true);
	expect(matchesChannel('dev-develop', 'beta')).toBe(false);
});

it('aligns generated Cloud PHP and preserves customized deployment files', async () => {
	const {root, read, write} = fixture();
	const {craftCloudConfig} = await import('../actions/cloud.mjs');
	write('.ddev/config.yaml', 'php_version: "8.3"\n');
	write('craft-cloud.yaml', craftCloudConfig('8.3'));
	expect(setPhpVersion('8.4', {root})).toBe('updated');
	expect(read('craft-cloud.yaml')).toBe(craftCloudConfig('8.4'));
	const custom = craftCloudConfig('8.4') + 'app-path: cms\n';
	write('craft-cloud.yaml', custom);
	expect(setPhpVersion('8.5', {root})).toBe('preserved');
	expect(read('craft-cloud.yaml')).toBe(custom);
});

it('preserves project pins over inherited per-major versions', async () => {
	const {root} = fixture();
	const {resolvePluginForCraftProfile} = await import('../config/craft-profiles.mjs');
	const entry = {value: 'company/example', label: 'Example', handle: 'example', version: '^1', craft: {5: {version: '^2'}}};
	saveProjectPlugins({[entry.value]: {version: '2.1.0'}}, root);
	const [plugin] = projectPlugins([entry], root);
	expect(resolvePluginForCraftProfile(plugin, 5).version).toBe('2.1.0');
	expect(resolvePluginForCraftProfile(plugin, 6)).toBeNull();
	expect(entry.craft[5].version).toBe('^2');
});

it('saves Redis defaults for new clones without inventing a legacy manifest', async () => {
	const {saveRedisDefaults} = await import('../actions/redis.mjs');
	const {root} = fixture();
	saveRedisDefaults(true, true, root);
	expect(readSetupManifest({root})).toBeNull();
	writeSetupManifest({schemaVersion: 1, status: 'complete', project: {name: 'test'}}, {root});
	saveRedisDefaults(true, true, root);
	expect(readSetupManifest({root})).toMatchObject({project: {name: 'test'}, redis: {cache: true, sessions: true}});
	saveRedisDefaults(false, false, root);
	expect(readSetupManifest({root}).redis).toEqual({cache: false, sessions: false});
});
