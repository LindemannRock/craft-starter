import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {craftChecks, recommendedRepairs} from '../actions/doctor.mjs';

const roots = [];
afterEach(() => {
	for (const root of roots.splice(0)) fs.rmSync(root, {recursive: true});
});

function project(major = 5) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-doctor-'));
	roots.push(root);
	function write(file, value = '') {
		fs.mkdirSync(path.dirname(path.join(root, file)), {recursive: true});
		fs.writeFileSync(path.join(root, file), value);
	}
	const yaml = major === 6 ? 'config/craft/project/project.yaml' : 'config/project/project.yaml';
	const php = major === 6 ? '8.5' : '8.3';
	write('.craft-starter.json', JSON.stringify({schemaVersion: 1, status: 'complete', craft: {profile: 'craft' + major}}));
	for (const file of ['.env', 'vendor/autoload.php', 'node_modules/.bin/vite']) write(file);
	write(yaml, 'system:\n  schemaVersion: 5.1.0\n');
	const raw = {status: 'running', services: {web: {status: 'running'}}, php_version: php};
	const response = {php, writable: {'storage/logs': true}, database: true, stage: 'complete', schema: '5.1.0', vite: 'ready'};
	const run = vi.fn(() => ({status: 0, stdout: 'notice\nCRAFT_DOCTOR=' + JSON.stringify(response) + '\n'}));
	const check = () => craftChecks({raw}, {root, run});
	return {response, raw, check, write, run, yaml, root};
}

describe('Craft diagnostics', () => {
	it.each([5, 6])('checks Craft %i in one bounded container call', major => {
		const {check, run, response} = project(major);
		response.different = false;
		const checks = check();
		expect(checks.every(c => c.level === 'ok')).toBe(true);
		expect(checks.some(c => c.message.includes('matches Craft'))).toBe(true);
		expect(run).toHaveBeenCalledTimes(1);
		expect(run.mock.calls[0][1]).toContain(major === 6 ? 'public/vendor' : 'web/cpresources');
		expect(run.mock.calls[0][2].timeout).toBe(30000);
	});
	it.each(['composer.json', 'package.json', 'package-lock.json', 'craft-cloud.yaml', 'craft-starter.config.json'])('reports invalid %s without trying repairs', file => {
		const {write, check, run} = project();
		write(file, '<<<<<<<');
		const checks = check();
		expect(checks.some(c => c.level === 'error' && c.message.includes(file))).toBe(true);
		expect(checks.some(c => c.message.includes('Skipped'))).toBe(true);
		expect(recommendedRepairs(checks)).toEqual([]);
		expect(run).not.toHaveBeenCalled();
	});
	it.each(['bad', 'example/plugin'])('keeps diagnostics available for invalid override %s', name => {
		const {write, check} = project();
		write('craft-starter.config.json', JSON.stringify({plugins: {[name]: {config: '../x.php'}}}));
		expect(check().some(c => c.message.includes('craft-starter.config.json'))).toBe(true);
	});
	it.each([['MySQL', '8.4.13'], ['PostgreSQL', '17.5']])('shows the live %s and PHP patch versions', (engine, dbVersion) => {
		const {response, check} = project();
		Object.assign(response, {php: '8.3.37', engine, dbVersion});
		const checks = check();
		expect(checks.every(c => c.level === 'ok')).toBe(true);
		expect(checks.some(c => c.message.includes('8.3.37'))).toBe(true);
		expect(checks.some(c => c.message.includes(engine + ' ' + dbVersion))).toBe(true);
	});
	it('does not boot Craft on a stopped project', () => {
		const {raw, run, check} = project();
		raw.status = 'stopped';
		check();
		expect(run).not.toHaveBeenCalled();
	});
	it('suggests a PHP change before booting an incompatible profile', () => {
		const {raw, run, check} = project(6);
		raw.php_version = '8.3';
		expect(recommendedRepairs(check())[0].value).toBe('php-version');
		expect(run).not.toHaveBeenCalled();
	});
	it('reports database errors without recommending a migration or exposing output', () => {
		const {response, check} = project();
		Object.assign(response, {stage: 'database', database: false, error: 'private details', vite: 'offline'});
		const checks = check();
		expect(checks.some(c => c.level === 'error' && c.message.includes('Database'))).toBe(true);
		expect(JSON.stringify(checks)).not.toContain('private details');
		expect(recommendedRepairs(checks)).toEqual([]);
	});
	it('does not recommend applying missing or invalid YAML', () => {
		const {root, yaml, write, check} = project();
		fs.unlinkSync(path.join(root, yaml));
		expect(check().some(c => c.message.includes('Missing ' + yaml))).toBe(true);
		expect(fs.existsSync(path.join(root, yaml))).toBe(false);
		write(yaml, 'system: [');
		expect(check().some(c => c.level === 'error')).toBe(true);
		expect(recommendedRepairs(check())).toEqual([]);
	});
	it('accepts an offline Vite server with a build and flags a stale hot file', () => {
		const {response, write, check} = project(6);
		response.vite = 'offline';
		expect(recommendedRepairs(check())[0].value).toBe('build');
		write('public/build/manifest.json', '{}');
		expect(recommendedRepairs(check())[0].value).toBe('build');
		write('public/build/manifest.json', '{"main":{"file":"assets/main.js","isEntry":true}}');
		write('public/build/assets/main.js', 'export default 1;');
		expect(check().every(c => c.level === 'ok')).toBe(true);
		write('public/hot');
		expect(check().some(c => c.message.includes('hot file'))).toBe(true);
	});
	it('blocks guided changes for stale mounts and permission failures', () => {
		const {response, check} = project();
		response.different = true;
		expect(recommendedRepairs(check())[0].value).toBe('up');
		expect(recommendedRepairs([...check(), {blocksRepair: true}])).toEqual([]);
		response.writable['storage/logs'] = false;
		expect(check().some(c => c.level === 'error' && c.message.includes('storage/logs'))).toBe(true);
		expect(recommendedRepairs(check())).toEqual([]);
	});
	it('handles an unavailable probe without echoing diagnostics from the framework', () => {
		const {run, check} = project();
		run.mockReturnValue({status: 1, stderr: 'private details'});
		const checks = check();
		expect(checks.some(c => c.level === 'error')).toBe(true);
		expect(JSON.stringify(checks)).not.toContain('private details');
	});
	it('offers a normal install when dependencies are absent', () => {
		const {root, run, check} = project();
		fs.unlinkSync(path.join(root, 'vendor/autoload.php'));
		expect(recommendedRepairs(check())[0].value).toBe('install');
		expect(run).not.toHaveBeenCalled();
	});
});
