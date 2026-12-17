/**
 * Project config modifications that need to go through Craft's own API.
 *
 * We can't just rewrite YAML files directly because Craft 5 splits project
 * config across multiple files (project.yaml + subfolders like fields/,
 * entryTypes/, formie/, etc.). A full load/dump round-trip drops the
 * split-file references and `craft up` thinks plugins are gone, uninstalling
 * them on the next run.
 *
 * Instead we shell out to a small PHP script that boots Craft and uses
 * `Craft::$app->projectConfig->set()` which handles the split-file layout
 * correctly and persists both YAML + database in one step.
 *
 * @copyright 2026 LindemannRock
 * @license MIT
 */

import {readSetupManifest, writeSetupManifest} from './setupManifest.mjs';
import { run } from '../utils/run.mjs';
import { resolveCraftProfile } from '../config/craft-profiles.mjs';

/**
 * Write email transport settings to project config via Craft's API.
 *
 * Must run AFTER plugin activation (so `craftcms\postmark\Adapter` exists
 * when Postmark is selected) and AFTER `craft up` (so Craft has a fully
 * synced state to write into).
 *
 * The PHP script reads POSTMARK_TOKEN / SMTP_HOSTNAME from .env itself — no
 * arguments needed.
 *
 */
export async function configureProject({ craftProfile } = {}) {
	const manifest = readSetupManifest();
	if (manifest?.status !== 'pending' || manifest.stage === 'preparing' || !manifest.sites?.length) {
		throw new Error('Restore a pending setup manifest with site information before configuration.');
	}
	const profile = resolveCraftProfile(craftProfile);
	await run(`ddev exec ${profile.commands.projectConfigurator.join(' ')}`);
	writeSetupManifest({...manifest, stage: 'configured'});
}

export const configureEmailTransport = configureProject;
