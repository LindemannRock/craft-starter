import fs from 'node:fs';
import path from 'node:path';

export const CLI_DIR = import.meta.dirname;
export const ROOT = process.cwd() === CLI_DIR ? path.dirname(CLI_DIR) : process.cwd();
export const SOURCE_CHECKOUT = CLI_DIR === path.join(ROOT, 'cli') && fs.existsSync(path.join(CLI_DIR, 'export.mjs'));

// DDEV runs PHP from the project root after installing the project's npm dependencies.
export const DDEV_CLI_DIR = SOURCE_CHECKOUT ? 'cli' : 'node_modules/@lindemannrock/craft-cli';
export const TEMPLATE_DIR = SOURCE_CHECKOUT ? path.join(CLI_DIR, 'templates/plugins') : path.join(ROOT, '.craft-starter/plugins');

export function pluginTemplate(filename) {
	if (!/^[\w.-]+\.php$/.test(filename)) throw new Error(`Invalid plugin template filename: ${filename}`);
	const custom = path.join(TEMPLATE_DIR, filename);
	return fs.existsSync(custom) ? custom : path.join(CLI_DIR, 'templates/plugins', filename);
}
