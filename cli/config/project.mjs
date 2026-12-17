import fs from 'node:fs';
import path from 'node:path';
import { ROOT, pluginTemplate } from '../paths.mjs';

export const CONFIG_FILE = 'craft-starter.config.json';

export function readConfig(root) {
	const file = path.join(root, CONFIG_FILE);
	const config = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
	if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error(`Invalid ${CONFIG_FILE}`);
	config.plugins ??= {};
	if (typeof config.plugins !== 'object' || Array.isArray(config.plugins)) {
		throw new Error(`Expected a plugins object in ${CONFIG_FILE}`);
	}
	for (const [name, settings] of Object.entries(config.plugins)) {
		if (!/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/.test(name) || (settings !== false && (!settings || typeof settings !== 'object' || Array.isArray(settings)))) {
			throw new Error(`Invalid plugin entry for ${name} in ${CONFIG_FILE}`);
		}
		if (settings?.config) pluginTemplate(settings.config);
	}
	return config;
}

// Each key is a Composer name. Store only the fields a project wants to override.
export function projectPlugins(defaults, root = ROOT) {
	const plugins = new Map(defaults.map(plugin => [plugin.value, plugin]));
	for (const [name, settings] of Object.entries(readConfig(root).plugins)) {
		if (settings === false || settings?.disabled === true) {
			plugins.delete(name);
			continue;
		}
		const plugin = { ...plugins.get(name), ...settings, value: name };
		// Keep a project pin ahead of inherited per-major defaults.
		if (settings.version && !settings.craft && plugin.craft) {
			plugin.craft = Object.fromEntries(Object.entries(plugin.craft).map(([major, fields]) =>
				[major, fields ? {...fields, version: settings.version} : fields]));
		}
		if (!plugin.handle || !plugin.label || !plugin.version) {
			console.warn(`Skipping incomplete plugin ${name} in ${CONFIG_FILE}. Supply a handle, label and version or remove this override.`);
			plugins.delete(name);
			continue;
		}
		if (plugin.config) pluginTemplate(plugin.config);
		plugins.set(name, plugin);
	}
	return [...plugins.values()].sort((a, b) => a.label.localeCompare(b.label));
}

export function saveProjectPlugins(changes, root = ROOT, major) {
	const config = readConfig(root);
	for (const [name, fields] of Object.entries(changes)) {
		const previous = config.plugins[name];
		if (fields === false) config.plugins[name] = previous ? {...previous, disabled: true} : false;
		else {
			const merged = {...previous, ...fields};
			if (major && fields.version && previous?.craft?.[major]) {
				merged.craft = {...previous.craft, [major]: {...previous.craft[major], version: fields.version}};
				if (previous.version) merged.version = previous.version;
				else delete merged.version;
			}
			if (fields.label && fields.handle && fields.version) delete merged.disabled;
			config.plugins[name] = merged;
		}
	}
	const file = path.join(root, CONFIG_FILE);
	const temporary = `${file}.${process.pid}.tmp`;
	fs.writeFileSync(temporary, JSON.stringify(config, null, '\t') + '\n');
	fs.renameSync(temporary, file);
}
