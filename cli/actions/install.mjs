/**
 * The actual install pipeline — DDEV, Composer, NPM, Craft, plugin activation.
 *
 * Returns a list of step descriptors that the orchestrator runs with a spinner.
 * Each step is either a shell `cmd` or an async `fn`.
 *
 * @copyright 2026 LindemannRock
 * @license MIT
 */

import {spawnSync} from 'child_process';
import {ROOT, DDEV_CLI_DIR} from '../paths.mjs';
import {activatePlugins} from './plugins.mjs';
import {configureProject} from './projectConfig.mjs';
import {resolveCraftProfile} from '../config/craft-profiles.mjs';

export function installationState(craftProfile, run = spawnSync) {
	const profile = resolveCraftProfile(craftProfile);
	const result = run('ddev', ['exec', '--raw', '--', 'php', DDEV_CLI_DIR + '/scripts/install-state.php', String(profile.major)],
		{cwd: ROOT, encoding: 'utf8', timeout: 60000});
	const match = result.stdout?.match(/^CRAFT_INSTALL_STATE=(empty|installed)$/m);
	if (result.status !== 0 || !match) throw new Error('Cannot confirm database state. Check Craft, database access and table contents. Installation stopped.');
	return match[1];
}

// Never construct a shell command or echo DDEV output containing credentials.
export function runCraftInstaller(args, run = spawnSync) {
	const result = run('ddev', ['exec', '--raw', '--', ...args], {cwd: ROOT, stdio: 'ignore'});
	if (result.status !== 0) throw new Error('Craft installation failed. Review local application logs. Installer output was withheld to protect credentials.');
	return 0;
}

export function buildInstallSteps({project, selectedLr, selectedTp, selectedHosting, useRedisCache, craftProfile}) {
	const profile = resolveCraftProfile(craftProfile);

	const pluginPlan = [
		...profile.plugins.coreHandles.map((handle) => ({handle})),
		...selectedLr.filter((plugin) => plugin.handle),
		...selectedTp.filter((plugin) => plugin.handle),
		...selectedHosting.packages.filter((plugin) => plugin.handle),
	];

	const steps = [];

	// Install the Redis DDEV addon BEFORE ddev start so the Redis container boots with the project
	if (useRedisCache) {
		steps.push({msg: 'Adding DDEV Redis addon', cmd: 'ddev add-on get ddev/ddev-redis'});
	}

	steps.push(
		{msg: 'Starting DDEV environment', cmd: 'ddev start'},
		{msg: 'Installing PHP dependencies', cmd: 'ddev composer install --no-interaction'},
		{
			msg: 'Installing Node dependencies',
			cmd: 'ddev exec -- npm install --include=optional --legacy-peer-deps --silent',
		},
		{
			msg: 'Installing Craft CMS',
			fn: async () => {
				if (installationState(profile) === 'installed') return 'skipped';
				runCraftInstaller(buildCraftInstallArgs(project, {craftProfile: profile}));
			},
		},
		{
			msg: `Activating ${pluginPlan.length} plugin${pluginPlan.length === 1 ? '' : 's'}`,
			fn: () => activatePlugins(pluginPlan, {craftProfile: profile}),
		},
		{msg: 'Applying project config', cmd: `ddev exec ${profile.commands.projectUp.join(' ')}`},
		// Email transport — runs AFTER craft up so the PHP script boots a
		// fully-synced Craft. The script reads env vars directly and picks
		// Postmark / SMTP / Mailpit automatically.
		{
			msg: 'Configuring email transport',
			fn: () => configureProject({craftProfile: profile}),
		},
		{msg: 'Building frontend assets', cmd: 'ddev exec env GENERATE_CRITICAL_CSS=false npm run build'},
	);

	return steps;
}

export function buildCraftInstallArgs(project, {craftProfile} = {}) {
	const profile = resolveCraftProfile(craftProfile);
	const options = profile.commands.installOptions;
	const siteName = project.description || project.name;
	const siteUrl = `https://${project.name}.ddev.site`;
	return [
		...profile.commands.projectInstall,
		options.nonInteractive,
		`--email=${project.adminEmail}`,
		`--password=${project.adminPassword}`,
		`${options.siteName}=${siteName}`,
		`${options.siteUrl}=${siteUrl}`,
		`--language=${project.language}`,
	];
}
