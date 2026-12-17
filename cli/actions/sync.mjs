import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {parseDocument, isMap, parse} from 'yaml';
import {ROOT} from '../paths.mjs';
import {DDEV_UPLOAD_DIRS, resolveCraftProfile} from '../config/craft-profiles.mjs';
import {isDdevDescriptionReady} from '../utils/ddev.mjs';

export function localSyncSettings(root = ROOT) {
	const dir = path.join(root, '.ddev');
	const files = ['config.local.yaml', 'config.local.yml'].map(name => path.join(dir, name));
	const existing = files.filter(file => fs.existsSync(file));
	if (existing.length > 1) throw new Error('Resolve duplicate DDEV local config files first.');
	const file = existing[0] || files[0];
	const source = existing.length ? fs.readFileSync(file, 'utf8') : '';
	const doc = parseDocument(source);
	if (doc.errors.length || (doc.contents && !isMap(doc.contents))) {
		throw new Error('Review invalid YAML in ' + file);
	}
	return {
		mode: doc.get('performance_mode') ?? 'inherit',
		save(mode) {
			if (!['inherit', 'mutagen', 'none'].includes(mode)) throw new Error('Unsupported performance mode');
			if (mode === 'inherit') {
				if (!doc.has('performance_mode')) return;
				doc.delete('performance_mode');
			} else doc.set('performance_mode', mode);
			fs.writeFileSync(file, doc.toString({lineWidth: 0}), {mode: 0o600});
		},
	};
}

export function syncChecks(description, config) {
	const checks = [];
	const add = (level, message) => checks.push({level, message});
	const raw = description?.raw;
	if (!raw?.status) add('error', 'DDEV unavailable. Check Docker and run ddev describe.');
	else if (!isDdevDescriptionReady(description)) add('error', 'DDEV ' + raw.status + '. Check ddev start.');
	else {
		add('ok', 'DDEV running · ' + raw.type + ' · ' + raw.docroot);
		if (raw.mutagen_enabled === false) {
			add('ok', 'Mutagen disabled. Using direct filesystem access.');
		} else if (raw.mutagen_enabled === true) {
			const status = raw.mutagen_status;
			if (status === 'ok') add('ok', 'Mutagen healthy');
			else if (!status) add('error', 'Mutagen status unavailable. Run ddev mutagen status -l.');
			else add('error', 'Mutagen ' + status + '. Run make doctor-sync before attempting repair.');
		} else add('error', 'Could not determine Mutagen mode.');
	}
	const dirs = Array.isArray(config.upload_dirs) ? config.upload_dirs.map(d => String(d).replace(/\/+$/, '')) : [];
	const docroot = raw?.docroot || config.docroot;
	for (const dir of dirs) {
		if (dir.startsWith(docroot + '/') || dir === 'storage') {
			add('warn', 'Check shared upload_dirs entry ' + dir + ' — resolves to ' + docroot + '/' + dir);
		}
	}
	if (dirs[0] && /(^|\/)(vendor|node_modules|backups|logs|cpresources)$/.test(dirs[0])) {
		add('warn', 'The default import destination is ' + dirs[0] + '. Select the actual upload directory first. Imports can replace existing contents.');
	}
	if (!raw?.mutagen_enabled) return checks;
	const defaults = docroot === 'public' ? resolveCraftProfile('craft6').ddev.uploadDirs : DDEV_UPLOAD_DIRS;
	const missing = defaults.slice(1).filter(dir => !dirs.some(d => d === dir || dir.startsWith(d + '/')));
	if (missing.length) add('warn', 'Review shared mount defaults for ' + missing.join(', ') + '. Check local overrides and custom asset paths.');
	return checks;
}

// Read the running container, since config sidecars and a pending restart can
// make its mounts differ from those declared in the shared YAML.
export function liveSyncChecks(docroot, {root = ROOT, run = spawnSync, dirs = DDEV_UPLOAD_DIRS} = {}) {
	const files = ['package.json', 'composer.json', 'package-lock.json', 'composer.lock'];
	const command = 'cut -d " " -f 5 /proc/self/mountinfo && (sha256sum ' + files.join(' ') + ' 2>/dev/null || true)';
	const result = run('ddev', ['exec', command], {cwd: root, encoding: 'utf8', timeout: 15000});
	if (result.status !== 0 || !result.stdout.includes('/var/www')) {
		return [{level: 'warn', blocksRepair: true, message: 'Could not inspect running mounts and dependency files.'}];
	}
	const lines = result.stdout.split(/\r?\n/);
	const mounts = new Set(lines.filter(line => line.startsWith('/var/www/html/')));
	const synced = dirs.filter(dir => {
		const full = path.posix.join('/var/www/html', docroot, String(dir)).replace(/\/$/, '');
		return ![...mounts].some(mount => full === mount || full.startsWith(mount + '/'));
	});
	const checks = [{
		level: synced.length ? 'warn' : 'ok',
		message: synced.length ? 'No dedicated mount detected for ' + synced.join(', ') + '. Review active DDEV settings.' :
			'Configured mount destinations present',
	}];
	const mismatches = [];
	for (const file of files) {
		const remote = lines.find(line => line.endsWith('  ' + file))?.split(' ')[0];
		const local = path.join(root, file);
		const digest = fs.existsSync(local) ? createHash('sha256').update(fs.readFileSync(local)).digest('hex') : undefined;
		if (remote !== digest) mismatches.push(file);
	}
	checks.push({
		level: mismatches.length ? 'warn' : 'ok',
		blocksRepair: mismatches.length > 0,
		message: mismatches.length ? 'Host and container differ for ' + mismatches.join(', ') + '. Recheck after sync finishes.' :
			'Dependency manifests and lockfiles agree across host and container',
	});
	return checks;
}

export function modeChecks(description, config, root = ROOT) {
	const local = localSyncSettings(root).mode;
	const shared = config.performance_mode || 'global';
	const active = description?.raw?.performance_mode || (description?.raw?.mutagen_enabled ? 'mutagen' : 'unknown');
	const chosen = local === 'inherit' ? shared : local;
	const mismatch = ['mutagen', 'none'].includes(chosen) && active !== chosen;
	const checks = [{
		level: mismatch ? 'warn' : 'ok',
		message: 'Sync preference ' + local + ' · shared ' + shared + ' · running ' + active +
			(mismatch ? '. Check other overrides and pending restart.' : ''),
	}];
	const file = path.join(root, '.ddev/mutagen/mutagen.yml');
	if (description?.raw?.mutagen_enabled && fs.existsSync(file)) {
		const text = fs.readFileSync(file, 'utf8');
		if (!text.includes('#ddev-generated')) checks.push({level: 'warn', message: 'Custom Mutagen file. Review ignores against effective mounts.'});
		else {
			const ignores = parse(text)?.sync?.defaults?.ignore?.paths || [];
			if (ignores.some(dir => /^\/(web|public)\/\1\//.test(dir))) {
				checks.push({level: 'warn', message: 'Generated Mutagen paths repeat the document root. Check outstanding changes before resetting sync.', blocksRepair: true});
			}
		}
	}
	return checks;
}

// npm writes package.json and the lock inside DDEV. Wait for the exact bytes
// to reach the host without forcing a flush or resetting the sync session.
export async function waitForPackageFiles({root = ROOT, run = spawnSync, timeout = 20000, beforeUpdate = false} = {}) {
	const files = ['package.json', 'package-lock.json'];
	const result = run('ddev', ['exec', '--raw', '--', 'sha256sum', ...files],
		{cwd: root, encoding: 'utf8', timeout: 15000});
	const expected = new Map();
	for (const line of (result.stdout || '').split(/\r?\n/)) {
		const match = line.match(/^([a-f0-9]{64})\s+(package(?:-lock)?\.json)$/);
		if (match) expected.set(match[2], match[1]);
	}
	if (result.status !== 0 || expected.size !== files.length) throw new Error('Could not verify npm output in DDEV. Run make doctor-sync.');
	const deadline = Date.now() + timeout;
	while (true) {
		if (files.every(file => {
			const local = path.join(root, file);
			return fs.existsSync(local) && createHash('sha256').update(fs.readFileSync(local)).digest('hex') === expected.get(file);
		})) return;
		if (beforeUpdate) throw new Error('Host and DDEV package files differ. Run make doctor-sync before updating.');
		if (Date.now() >= deadline) throw new Error('npm finished but local files differ. Run make doctor-sync before committing.');
		await new Promise(resolve => setTimeout(resolve, 300));
	}
}
