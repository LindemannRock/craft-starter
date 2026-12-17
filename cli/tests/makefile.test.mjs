import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {describe, expect, it} from 'vitest';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('Makefile setup', () => {
	it('directs maintainers to create a separate export', () => {
		const makefile = fs.readFileSync(path.join(root, 'cli/commands.mk'), 'utf8');
		const createTarget = makefile.slice(makefile.indexOf('create: ##'), makefile.indexOf('install: ##'));

		expect(createTarget).toContain('make export');
		expect(createTarget).not.toContain('cd cli && npm install');
	});

	it('declares and locks the YAML version required by Vite', () => {
		const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'cli/package.json'), 'utf8'));
		const lock = JSON.parse(fs.readFileSync(path.join(root, 'cli/package-lock.json'), 'utf8'));

		expect(packageJson.dependencies.yaml).toBe('^2.9.1');
		expect(lock.packages['node_modules/yaml']?.version).toBe('2.9.1');
	});

	it('does not infer plugin installation state from the human-readable Craft table', () => {
		const makefile = fs.readFileSync(path.join(root, 'cli/commands.mk'), 'utf8');
		expect(makefile).not.toContain('plugin/list --installed');
		expect(makefile).toContain('node "$(CLI_DIR)/scripts/install-plugins.mjs"');
	});

	it('exposes one unambiguous starter reset command', () => {
		const makefile = fs.readFileSync(path.join(root, 'cli/commands.mk'), 'utf8');
		expect(makefile).toContain('node "$(CLI_DIR)/scripts/lifecycle.mjs" reset');
		expect(makefile).not.toMatch(/^nuke:/m);
		expect(makefile).not.toMatch(/^starter-reset:/m);
		expect(makefile).not.toContain('git checkout');
	});

	it('uses the consolidated build and repair command surface', () => {
		const makefile = fs.readFileSync(path.join(root, 'cli/commands.mk'), 'utf8');
		expect(makefile).toMatch(/^build:.*##/m);
		expect(makefile).toMatch(/^build-critical:.*##/m);
		expect(makefile).toContain('node "$(CLI_DIR)/scripts/check-profile-feature.mjs" criticalCss');
		expect(makefile).toMatch(/^repair:.*##/m);
		expect(makefile).not.toMatch(/^(dev|prod|critical|clean|clean-logs|kill-vite):/m);
		expect(makefile).toContain('repair-dependencies:');
		expect(makefile).toContain('repair-logs:');
		expect(makefile).toContain('repair-vite:');
	});

	it('repairs dependencies reproducibly from lockfiles', () => {
		const makefile = fs.readFileSync(path.join(root, 'cli/commands.mk'), 'utf8');
		const target = makefile.match(/^repair-dependencies:.*\n(?:\t.*\n)+/m)?.[0];
		expect(target).not.toContain('rm -rf');
		expect(target).toContain('check-repair.mjs');
		expect(target).toContain('ddev composer install');
		expect(target).toContain('ddev exec -- npm ci $(NPM_INSTALL_FLAGS)');
		expect(target).not.toContain('cache clean');
	});

	it('delegates Craft commands and generated asset paths through the active profile', () => {
		const makefile = fs.readFileSync(path.join(root, 'cli/commands.mk'), 'utf8');
		expect(makefile).toContain('node "$(CLI_DIR)/scripts/install-craft.mjs"');
		expect(makefile).toContain('node "$(CLI_DIR)/scripts/run-profile-command.mjs" up');
		expect(makefile).toContain('node "$(CLI_DIR)/scripts/configure-project.mjs"');
		expect(makefile).toContain('node "$(CLI_DIR)/scripts/sync-static-assets.mjs"');
		expect(makefile).not.toContain('[ ! -d web/dist/criticalcss ]');
	});
});
