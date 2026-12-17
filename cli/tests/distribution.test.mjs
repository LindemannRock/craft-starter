import {it, expect} from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync, spawnSync} from 'node:child_process';
import {CLI_DIR} from '../paths.mjs';
import {waitForPackageFiles} from '../actions/sync.mjs';
import {checkBetaDependencies} from '../actions/composer.mjs';
import {resolveCraftProfile} from '../config/craft-profiles.mjs';
import {registrySource} from '../config/releases.mjs';

it('exports a usable package with the consumer Makefile and no source checkout', () => {
	const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'starter-consumer-'));
	try {
		const cwd = path.join(temp, 'site');
		execFileSync(process.execPath, ['cli/export.mjs', cwd], {cwd: path.dirname(CLI_DIR)});
		expect(fs.existsSync(path.join(cwd, 'cli'))).toBe(false);
		const pkg = JSON.parse(fs.readFileSync(path.join(cwd, 'package.json'), 'utf8'));
		const archive = pkg.devDependencies['@lindemannrock/craft-cli'].slice(5);
		expect(execFileSync('make', ['-n', 'help'], {cwd, encoding: 'utf8'})).toContain(archive);
		const dir = path.join(cwd, 'node_modules/@lindemannrock/craft-cli');
		fs.mkdirSync(dir, {recursive: true});
		execFileSync('tar', ['-xzf', archive, '-C', dir, '--strip-components=1'], {cwd});
		for (const file of ['bin.mjs', 'commands.mk', 'templates/env.example', 'templates/platforms/craft6/overlay/vite.config.mjs',
			'scripts/doctor.php', 'README.md', 'LICENSE.md']) expect(fs.existsSync(path.join(dir, file)), file).toBe(true);
		for (const file of ['tests', 'export.mjs', '.internal']) expect(fs.existsSync(path.join(dir, file))).toBe(false);
		fs.symlinkSync(path.join(CLI_DIR, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
		expect(execFileSync('make', ['help'], {cwd, encoding: 'utf8'})).toContain('doctor');
		expect(execFileSync(process.execPath, [path.join(dir, 'bin.mjs'), '--version'], {cwd, encoding: 'utf8'}).trim())
			.toBe(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version);
		const make = target => spawnSync('make', [target], {cwd, encoding: 'utf8', env: {PATH: process.env.PATH}});
		expect(make('verify').status).toBeGreaterThan(0);
		const create = make('create');
		expect(create.stderr + create.stdout).toContain('Existing project state');
		fs.writeFileSync(path.join(cwd, '.craft-starter.json'), JSON.stringify({schemaVersion: 1, status: 'complete'}));
		fs.writeFileSync(path.join(cwd, '.craft-starter-sites.json'), 'preserve');
		for (const script of ['configure-project', 'complete-setup']) execFileSync(process.execPath, [path.join(dir, 'scripts', script + '.mjs')], {cwd});
		expect(fs.readFileSync(path.join(cwd, '.craft-starter-sites.json'), 'utf8')).toBe('preserve');
	} finally {
		fs.rmSync(temp, {recursive: true, force: true});
	}
}, 30000);

it('fails closed if the container cannot prove the updated files arrived', async () => {
	await expect(waitForPackageFiles({run: () => ({status: 1}), timeout: 0})).rejects.toThrow('doctor-sync');
});

it('checks the selected beta before setup and cleans up after a Composer rejection', () => {
	let scratch;
	const run = (cmd, args, options) => {
		scratch = options.cwd;
		expect(args).toContain('--dry-run');
		expect(JSON.parse(fs.readFileSync(path.join(scratch, 'composer.json'))).require['craftcms/cms']).toMatch(/^6/);
		throw new Error('policy conflict');
	};
	expect(() => checkBetaDependencies(resolveCraftProfile('craft6'), 'beta', run, path.dirname(CLI_DIR))).toThrow('policy conflict');
	expect(fs.existsSync(scratch)).toBe(false);
});

it('uses only the matching registry baseline in a maintainer checkout', async () => {
	const releases = async () => ['2.0.0', '1.0.0'].map(version => ({version, require: {'craftcms/cms': '^5'}, source: {reference: version}}));
	const plugin = {version: '^1.0.0'};
	expect(await registrySource(plugin, 5, releases)).toEqual({reference: '1.0.0'});
	expect(await registrySource(plugin, 6, releases)).toBeNull();
});

it('records the starter commit and rejects linked files or a configured source even from cli/', () => {
	const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'starter-release-'));
	try {
		const root = path.join(temp, 'checkout');
		fs.mkdirSync(path.join(root, 'src'), {recursive: true});
		fs.writeFileSync(path.join(root, 'package.json'), '{"devDependencies":{}}');
		const git = (...args) => execFileSync('git', args, {cwd: root, encoding: 'utf8'}).trim();
		const commit = () => {
			git('add', '.');
			git('-c', 'user.name=Test', '-c', 'user.email=test@example.test', '-c', 'commit.gpgSign=false', 'commit', '-qm', 'fixture');
		};
		git('init', '-q');
		commit();
		const run = (name, cwd = root) => spawnSync(process.execPath, [path.join(CLI_DIR, 'export.mjs'), path.join(temp, name), '1.0.0'], {cwd, encoding: 'utf8'});
		expect(run('clean').status).toBe(0);
		expect(JSON.parse(fs.readFileSync(path.join(temp, 'clean/.craft-starter/export.json'))).starterCommit).toBe(git('rev-parse', 'HEAD'));
		fs.symlinkSync('../package.json', path.join(root, 'src/linked'));
		commit();
		expect(run('linked').stderr).toContain('linked scaffold');
		fs.mkdirSync(path.join(root, 'cli'));
		fs.writeFileSync(path.join(root, '.env'), '');
		fs.writeFileSync(path.join(root, 'cli/export.mjs'), fs.readFileSync(path.join(CLI_DIR, 'export.mjs')));
		// The CLI resolves its own directory by import.meta.url.
		fs.copyFileSync(path.join(CLI_DIR, 'paths.mjs'), path.join(root, 'cli/paths.mjs'));
		fs.mkdirSync(path.join(root, 'cli/actions'));
		fs.writeFileSync(path.join(root, 'cli/actions/onboarding.mjs'), 'export const scaffoldInputs = () => ({}), scaffoldFile = "unused";');
		const configured = spawnSync(process.execPath, ['export.mjs', path.join(temp, 'configured')], {cwd: path.join(root, 'cli'), encoding: 'utf8'});
		expect(configured.stderr).toContain('clean starter checkout');
	} finally {
		fs.rmSync(temp, {recursive: true, force: true});
	}
}, 15000);
