import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {ROOT} from '../paths.mjs';
import {readSetupManifest} from './setupManifest.mjs';
import {generateEnvFile} from './env.mjs';
import {LR_PLUGINS, THIRD_PARTY_PLUGINS} from '../config/plugins.mjs';
import {getDatabaseOption} from '../config/databases.mjs';

export const scaffoldFile = '.craft-starter/scaffold.json';

// Snapshot only application inputs. Registry overrides and local DDEV settings
// are intentionally editable before setup.
export function scaffoldInputs(root) {
	const result = {};
	function visit(name) {
		const file = path.join(root, name);
		if (!fs.existsSync(file)) return;
		const stat = fs.lstatSync(file);
		if (stat.isSymbolicLink()) throw new Error('Review linked scaffold path ' + name);
		if (stat.isDirectory()) {
			for (const child of fs.readdirSync(file).sort()) {
				if (child !== '.DS_Store') visit(name + '/' + child);
			}
		} else if (stat.isFile()) result[name] = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
	}
	for (const name of ['composer.json', 'package.json', '.ddev/config.yaml', '.ddev/config.m1.yaml', '.ddev/config.chromium.yaml',
		'.ddev/docker-compose.redis.yaml', '.ddev/redis', 'craft-cloud.yaml', 'config', 'storage/rebrand',
		'translations', 'templates', 'bootstrap.php', 'craft', 'web', 'vite.config.mjs', 'public', 'resources', 'lang']) visit(name);
	return result;
}

export function assertFreshScaffold(root = ROOT) {
	const evidence = ['.env', '.craft-starter.json', 'composer.lock', 'package-lock.json', 'vendor',
		'node_modules', 'config/project', 'config/craft/project', 'bootstrap/app.php', '.ddev/.ddev-docker-compose-full.yaml'];
	const found = evidence.find(name => fs.existsSync(path.join(root, name)));
	if (found) throw new Error('Existing project state (' + found + '). Use make install or restore a clean export. No files changed.');
	const file = path.join(root, scaffoldFile);
	if (!fs.existsSync(file)) throw new Error('Creation requires a fresh export. Run make export in the starter repository. For an existing project use make install.');
	const expected = JSON.parse(fs.readFileSync(file, 'utf8'));
	const actual = scaffoldInputs(root);
	const changed = [...new Set([...Object.keys(expected), ...Object.keys(actual)])].find(key => actual[key] !== expected[key]);
	if (changed) throw new Error('Starter input changed before setup: ' + changed + '. Preserve your edits and use a new export.');
}

export function prepareLocalEnv(root = ROOT) {
	const manifest = readSetupManifest({root});
	if (manifest?.stage === 'preparing') throw new Error('Scaffolding stopped before installation. Preserve your changes and retry in a clean export.');
	if (fs.existsSync(path.join(root, '.env'))) return false;
	if (!manifest?.project?.name || !manifest.project.systemEmail || !manifest.project.adminEmail || !manifest.sites?.length) {
		throw new Error('Restore a local .env from your team. Only a new export should run make create.');
	}
	const {project, sites, plugins: saved = [], redis = {}, hosting, craft} = manifest;
	const catalog = [...LR_PLUGINS, ...THIRD_PARTY_PLUGINS];
	const plugins = saved.map(plugin => ({
		...catalog.find(entry => entry.value === plugin.package),
		...plugin, value: plugin.package,
	}));
	const database = getDatabaseOption(project.database, craft);
	if (database.value !== project.database) throw new Error('Unknown database selection. Restore the project .env manually.');
	generateEnvFile({
		root, project, sites, database, craftProfile: craft, selectedHosting: {value: hosting},
		selectedLr: plugins.filter(p => p.source === 'lindemannrock'),
		selectedTp: plugins.filter(p => p.source !== 'lindemannrock'),
		useRedisCache: redis.cache, useRedisSession: redis.sessions, useCritical: manifest.criticalCss,
		translationCategory: manifest.translationCategory, geoFallback: manifest.geoFallback,
		servdCredentials: hosting === 'servd' ? {placeholder: true} : null,
		emailPlan: manifest.email,
		exclusive: true,
	});
	return true;
}
