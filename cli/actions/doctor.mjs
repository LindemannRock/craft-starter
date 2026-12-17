import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {parse} from 'yaml';
import {DDEV_CLI_DIR, ROOT} from '../paths.mjs';
import {resolveCraftProfile} from '../config/craft-profiles.mjs';
import {readConfig, CONFIG_FILE} from '../config/project.mjs';
import {readSetupManifest} from './setupManifest.mjs';
import {getDdevDescription, isDdevDescriptionReady} from '../utils/ddev.mjs';
import {syncChecks, liveSyncChecks, modeChecks} from './sync.mjs';

function probe(profile, root, run) {
	const dirs = [...profile.paths.runtimeDirectories, profile.paths.public + (profile.major === 6 ? '/vendor' : '/cpresources')];
	const internalUrl = fs.readFileSync(path.join(root, '.env'), 'utf8').match(/^VITE_DEV_SERVER_INTERNAL=["']?https?:\/\/[^:/]+:(\d+)/m);
	const args = ['exec', 'php', DDEV_CLI_DIR + '/scripts/doctor.php', String(profile.major), internalUrl?.[1] || '3000', ...dirs];
	const result = run('ddev', args, {cwd: root, encoding: 'utf8', timeout: 30000});
	if (result.status !== 0) return null;
	const line = result.stdout.split(/\r?\n/).find(line => line.startsWith('CRAFT_DOCTOR='));
	try {
		return JSON.parse(line.slice('CRAFT_DOCTOR='.length));
	} catch {
		return null;
	}
}

export function craftChecks(description, {root = ROOT, run = spawnSync} = {}) {
	const checks = [];
	const add = (level, message, repair) => checks.push({level, message, repair});
	const exists = file => fs.existsSync(path.join(root, file));
	const read = file => fs.readFileSync(path.join(root, file), 'utf8');
	const skipped = () => {
		add('warn', 'Skipped remaining Craft, runtime and Vite checks. Resolve the issues above and rerun make doctor.');
		return checks;
	};
	const metadata = {};
	for (const file of ['composer.json', 'package.json', 'package-lock.json', 'node_modules/@lindemannrock/craft-cli/package.json', 'craft-cloud.yaml', CONFIG_FILE]) {
		if (!exists(file)) continue;
		try {
			const value = file === CONFIG_FILE ? readConfig(root) : file.endsWith('.yaml') ? parse(read(file)) : JSON.parse(read(file));
			if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
			metadata[file] = value;
		} catch {
			add('error', 'Invalid ' + file + '. Restore a valid file before repairing the project.');
		}
	}
	if (checks.length) return skipped();
	let manifest;
	try {
		manifest = readSetupManifest({root});
	} catch {
		add('error', 'Unsupported Craft profile. Check .craft-starter.json and the CLI version.');
		return skipped();
	}
	if (!manifest && exists('.craft-starter.json')) {
		add('error', 'Invalid setup manifest. Restore .craft-starter.json before running repairs.');
		return skipped();
	}
	const profile = resolveCraftProfile(manifest?.craft ?? (exists('bootstrap/app.php') ? 'craft6' : 'craft5'));
	if (!exists('.env')) {
		add('error', 'Missing .env. Restore local settings or use make install with the project manifest.');
		return skipped();
	}
	const missing = ['vendor/autoload.php', 'node_modules/.bin/vite'].filter(file => !exists(file));
	if (missing.length) add('error', 'Missing ' + missing.join(', ') + '. Run make install.', 'install');
	else add('ok', 'Composer and Vite installed');
	if (!isDdevDescriptionReady(description)) return skipped();

	if (exists('composer.json')) {
		const platform = metadata['composer.json'].config?.platform?.php;
		const cloud = exists('craft-cloud.yaml') ? metadata['craft-cloud.yaml']?.['php-version'] : null;
		for (const [source, version] of [['Composer', platform], ['Cloud', cloud], ['original setup', manifest?.project?.phpVersion]]) {
			if (version && description.raw.php_version && String(version).split('.').slice(0, 2).join('.') !== description.raw.php_version) {
				add('warn', source + ' PHP ' + version + ' differs from configured PHP ' + description.raw.php_version + '.');
			}
		}
	}
	const supported = version => profile.php.options.some(option => option.value === version);
	const configured = description.raw.php_version;
	if (configured && !supported(configured)) {
		add('error', 'PHP ' + configured + ' is outside the ' + profile.label + ' profile. Review make php-version.', 'php-version');
		return skipped();
	}
	if (!exists('vendor/autoload.php') || (!exists('node_modules/.bin/vite') && !exists(DDEV_CLI_DIR + '/scripts/doctor.php'))) return skipped();
	if (exists('package.json')) {
		const wanted = metadata['package.json'].devDependencies?.['@lindemannrock/craft-cli'];
		const cli = 'node_modules/@lindemannrock/craft-cli/package.json';
		if (wanted && !exists(cli)) {
			add('error', 'Missing CLI dependency. Run make install.', 'install');
			return skipped();
		}
		if (wanted && exists('package-lock.json')) {
			const installed = metadata[cli].version;
			const lock = metadata['package-lock.json'].packages;
			if (installed !== lock?.['node_modules/@lindemannrock/craft-cli']?.version || wanted !== lock?.['']?.devDependencies?.['@lindemannrock/craft-cli']) {
				add('error', 'CLI package, dependency specification and lock disagree. Review the upgrade before continuing.');
			}
		}
	}
	if (!missing.length && exists('package.json')) {
		const native = run('ddev', ['exec', '--raw', '--', 'node', '--input-type=module', '-e',
			"await import('vite');await import('sharp');"], {cwd: root, encoding: 'utf8', timeout: 15000});
		if (native.status !== 0) add('error', 'Vite or Sharp failed to load in DDEV. Review the dependency repair option.');
		else add('ok', 'Vite and Sharp load inside DDEV');
	}
	const result = probe(profile, root, run);
	if (!result) {
		add('error', 'Craft probe failed or timed out. Check ddev logs and CLI availability inside the container.');
		return skipped();
	}
	const running = result.php?.split('.').slice(0, 2).join('.');
	if (configured && configured !== running) add('error', 'Running PHP differs from DDEV configuration. Check local overrides and restart DDEV.');
	else if (supported(running)) add('ok', profile.label + ' profile supports PHP ' + result.php);
	else add('error', 'Unexpected PHP runtime. Check the DDEV PHP version and restart status.');
	const blocked = Object.entries(result.writable ?? {}).filter(([, ok]) => !ok).map(([dir]) => dir);
	if (blocked.length) add('error', 'Check owner and write access inside DDEV for ' + blocked.join(', '));
	else if (result.writable) add('ok', 'Runtime and control panel directories writable or creatable');
	if (result.database) {
		const server = result.dbVersion ? ' · ' + result.engine + ' ' + result.dbVersion : '';
		add('ok', 'Craft database connection verified' + server);
	}
	if (result.stage !== 'complete') {
		add('error', ({
			bootstrap: 'Craft could not boot. Review ddev logs and local environment settings.',
			database: 'Database query failed. Review DDEV database status and .env settings.',
			config: 'Craft could not read project config. Review the database and project YAML.',
		})[result.stage] ?? 'Incomplete Craft probe.');
	} else if (!result.schema) {
		add('error', 'No installed Craft schema detected. Check the selected database before running make install.');
	} else {
		const file = profile.paths.projectConfig + '/project.yaml';
		if (!exists(file)) add('warn', 'Missing ' + file + '. Check the project checkout.');
		else {
			try {
				const schema = parse(read(file))?.system?.schemaVersion;
				if (!schema) add('warn', 'No system.schemaVersion in ' + file);
				else if (String(schema) !== String(result.schema) || result.different) {
					add('warn', 'Project config differs. Review YAML and migrations before running make up.', 'up');
				} else add('ok', result.different === false ? 'Project config matches Craft' : 'Project schema versions match');
			} catch {
				add('error', 'Unable to read project YAML at ' + file);
			}
		}
	}

	const build = profile.paths.build + '/manifest.json';
	if (result.vite === 'ready') add('ok', 'Vite client responding on port ' + (result.port || 3000));
	else if (result.vite === 'unexpected') add('warn', 'The configured port did not return the expected Vite client. Check the running process.');
	else if (exists(profile.paths.public + '/hot')) add('warn', 'Vite hot file present but dev server offline. Review the hot file and make start.');
	else if (exists(build)) {
		let valid = false;
		try {
			const entries = Object.values(JSON.parse(read(build))).filter(entry => entry.isEntry);
			valid = entries.length > 0 && entries.every(entry => {
				const target = path.join(root, profile.paths.build, entry.file);
				return fs.statSync(target).isFile() && fs.statSync(target).size > 0;
			});
		} catch { /* Missing output or malformed manifest. */ }
		if (valid) add('ok', 'Vite offline with built entry points available');
		else add('warn', 'Invalid build manifest or missing entry point. Run make build.', 'build');
	}
	else if (!missing.length) add('warn', 'Vite offline and no build manifest. Run make build or make start.', 'build');
	return checks;
}

export function diagnose(scope = 'all') {
	const description = getDdevDescription();
	let config;
	try {
		config = parse(fs.readFileSync('.ddev/config.yaml', 'utf8')) ?? {};
	} catch {
		return {description, checks: [{level: 'error', message: 'Unable to read .ddev/config.yaml. Check the file and YAML syntax.'}]};
	}
	const checks = syncChecks(description, config);
	try {
		checks.push(...modeChecks(description, config));
	} catch {
		checks.push({level: 'error', message: 'Review local DDEV overrides and Mutagen YAML. Cannot confirm the sync mode.'});
	}
	if (description?.raw?.mutagen_enabled && !description.raw.docroot) {
		checks.push({level: 'error', message: 'DDEV docroot unavailable. Cannot verify live mounts.'});
	}
	if (isDdevDescriptionReady(description) && description.raw.mutagen_enabled && description.raw.docroot) {
		checks.push(...liveSyncChecks(description.raw.docroot, {dirs: Array.isArray(config.upload_dirs) && config.upload_dirs.length ? config.upload_dirs : undefined}));
	}
	if (scope === 'all') checks.push(...craftChecks(description));
	return {description, checks};
}

const repairs = {
	install: 'Install dependencies, apply project config and migrations, and build frontend assets',
	up: 'Apply project config and migrations to the local database',
	build: 'Rebuild frontend assets',
	'php-version': 'Choose a PHP version and update DDEV and Composer settings',
};

export function recommendedRepairs(checks) {
	// Avoid applying changes from an out-of-date working tree.
	if (checks.some(check => check.blocksRepair || (check.level === 'error' && !check.repair))) return [];
	const targets = new Set(checks.map(check => check.repair));
	if (targets.has('install')) {
		targets.delete('up');
		targets.delete('build');
	}
	if (targets.has('php-version')) return [{value: 'php-version', label: repairs['php-version']}];
	return Object.entries(repairs).filter(([value]) => targets.has(value)).map(([value, label]) => ({value, label}));
}
