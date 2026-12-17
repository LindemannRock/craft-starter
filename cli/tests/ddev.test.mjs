import { describe, expect, it, vi } from 'vitest';
import { updateDatabaseConfig } from '../actions/ddev.mjs';
import { getDatabaseOption } from '../config/databases.mjs';
import {
	isDdevDescriptionReady,
	isDdevProjectReady,
	parseDdevDescription,
} from '../utils/ddev.mjs';

describe('updateDatabaseConfig', () => {
	const config = [
		'name: craft-starter',
		'type: craftcms',
		'database:',
		'    # Craft 5 requires: MySQL 8.0.36+, MariaDB 10.4.6+, or PostgreSQL 16+.',
		'    type: mysql',
		'    version: "8.0"',
		'webimage_extra_packages: [build-essential]',
		'',
	].join('\n');

	it('updates only the database type and version', () => {
		const result = updateDatabaseConfig(config, getDatabaseOption('postgres-16'));

		expect(result).toContain('type: craftcms');
		expect(result).toContain('database:\n    # Craft 5 requires');
		expect(result).toContain('    type: postgres\n    version: "16"');
		expect(result).toContain('webimage_extra_packages: [build-essential]');
	});
});

function description({ project = 'running', web = 'running', db = 'running', xhgui = 'stopped' } = {}) {
	return {
		level: 'info',
		raw: {
			status: project,
			services: {
				web: { status: web },
				db: { status: db },
				xhgui: { status: xhgui },
			},
		},
	};
}

describe('DDEV project readiness', () => {
	it('accepts a running project when an optional XHGui service is stopped', () => {
		expect(isDdevDescriptionReady(description())).toBe(true);
	});

	it('parses stdout even when ddev describe exits nonzero', () => {
		const runner = vi.fn(() => {
			const error = new Error('Command failed with exit code 1');
			error.status = 1;
			error.stdout = JSON.stringify(description());
			throw error;
		});

		expect(isDdevProjectReady({ cwd: '/project', runner })).toBe(true);
		expect(runner).toHaveBeenCalledWith(
			'ddev',
			['describe', '--json-output'],
			expect.objectContaining({ cwd: '/project', encoding: 'utf-8' }),
		);
	});

	it('rejects stopped projects and stopped web services', () => {
		expect(isDdevDescriptionReady(description({ project: 'stopped', web: 'stopped' }))).toBe(false);
		expect(isDdevDescriptionReady(description({ web: 'stopped' }))).toBe(false);
	});

	it('fails closed for missing or malformed JSON', () => {
		expect(parseDdevDescription('not json')).toBeNull();
		expect(isDdevProjectReady({ runner: () => '' })).toBe(false);
	});
});

describe('starter version choices', () => {
	it.each([5, 6])('maps every Craft %i choice to the correct DDEV and application settings', async major => {
		const {resolveCraftProfile} = await import('../config/craft-profiles.mjs');
		const {parse} = await import('yaml');
		const profile = resolveCraftProfile(major);
		expect(profile.php.default).toBe('8.5');
		expect(getDatabaseOption(profile.database.default, profile).label).toBe('MySQL 8.4');
		expect(getDatabaseOption('mysql', profile).ddevVersion).toBe(major === 5 ? '8.0' : '8.4');
		expect(getDatabaseOption('postgres', profile).ddevVersion).toBe('18');
		expect(profile.database.options.map(option => option.label)).toEqual([
			'MySQL 8.4', 'MySQL 8.0', 'PostgreSQL 18', 'PostgreSQL 17', 'PostgreSQL 16',
		]);
		for (const option of profile.database.options) {
			expect(getDatabaseOption(option.value, profile)).toBe(option);
			const [engine, version] = option.label.split(' ');
			const mysql = engine === 'MySQL';
			const yaml = updateDatabaseConfig('name: demo\ndatabase:\n    type: mysql\n    version: "8.0"\n', option);
			expect(parse(yaml).database).toEqual({type: mysql ? 'mysql' : 'postgres', version});
			expect(option.craftDriver).toBe(mysql ? 'mysql' : 'pgsql');
			expect(option.craftPort).toBe(mysql ? '3306' : '5432');
		}
	});

	it('keeps the starter DDEV, Composer and Cloud PHP defaults aligned', async () => {
		const {readFileSync} = await import('node:fs');
		const {parse} = await import('yaml');
		const {craftCloudConfig} = await import('../actions/cloud.mjs');
		const read = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
		const config = parse(read('.ddev/config.yaml'));
		expect(config.php_version).toBe('8.5');
		expect(config.database).toEqual({type: 'mysql', version: '8.4'});
		expect(JSON.parse(read('composer.json')).config.platform.php).toBe(config.php_version);
		expect(parse(craftCloudConfig())['php-version']).toBe(config.php_version);
	});
});
