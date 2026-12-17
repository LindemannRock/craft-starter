/**
 * Presentation helpers for the CLI — intro, configuration summary, outro.
 *
 * @copyright 2026 LindemannRock
 * @license MIT
 */

import * as p from '@clack/prompts';
import pc from 'picocolors';
import {resolveCraftProfile} from './config/craft-profiles.mjs';

export function intro() {
	console.log('');
	p.intro(pc.bgCyan(pc.black(' LindemannRock — Craft CMS Starter ')));
}

export function showConfigurationSummary({
	project,
	sites,
	database,
	useRedisCache,
	useRedisSession,
	useCritical,
	commitBuildFiles,
	selectedLr,
	selectedTp,
	selectedHosting,
	geoFallback,
	craftProfile,
	craftReleaseChannel,
}) {
	const profile = resolveCraftProfile(craftProfile);
	const localBaseUrl = `https://${project.name}.ddev.site`;
	const rows = [
		['Craft', `${profile.label} (${craftReleaseChannel || profile.release.defaultChannel})`],
		['Project', project.name],
		['Site name', project.description],
		['Timezone', project.timezone],
		['Language', project.language],
		['CP trigger', `/${project.cpTrigger || 'cms'}`],
		['Working week', project.weekStartDay === 0 ? 'Sunday–Thursday' : 'Monday–Friday'],
		['Admin', project.adminEmail],
		['System email', project.systemEmail],
		[
			'Sites',
			sites
				.map(
					(s) =>
						`${s.handle} (${s.language}) → ${s.urlPrefix ? `${localBaseUrl}/${s.urlPrefix}/` : `${localBaseUrl}/`}`,
				)
				.join(', '),
		],
		['PHP', project.phpVersion || profile.php.default],
		['Database', database?.label || profile.database.options.find(option => option.value === profile.database.default).label],
		['Cache', useRedisCache ? (useRedisSession ? 'Redis (cache + sessions)' : 'Redis (cache only)') : 'File (default)'],
		['Critical CSS', useCritical ? 'Yes (run make build-critical)' : 'No'],
		['Build files', `${commitBuildFiles ? 'Track' : 'Ignore'} ${profile.paths.build}`],
		['LR Plugins', selectedLr.length ? selectedLr.map(pluginSummary).join(', ') : 'None'],
		['Plugins', selectedTp.length ? selectedTp.map(pluginSummary).join(', ') : 'None'],
		['Hosting', selectedHosting.label],
	];
	if ([...selectedLr, ...selectedTp].some((plugin) => plugin.geoEnv)) {
		rows.splice(rows.length - 1, 0, [
			'Local analytics',
			geoFallback ? `${geoFallback.city}, ${geoFallback.country}` : 'No location fallback',
		]);
	}

	// Pad each label to the width of the longest so all values line up
	const labelWidth = Math.max(...rows.map(([label]) => label.length));
	const labelGap = 2;
	const indentLength = labelWidth + labelGap;
	const indent = ' '.repeat(indentLength);

	// Box overhead: clack's note draws borders + padding, and there's an outer
	// "│  " prefix on every clack block. ~10 chars of overhead total.
	const terminalWidth = process.stdout.columns || 80;
	const boxOverhead = 10;
	// Cap between 30 (narrow terminals) and 80 (so it's never absurdly wide)
	const valueWidth = Math.max(30, Math.min(80, terminalWidth - boxOverhead - indentLength));

	p.note(
		rows
			.map(([label, value]) => {
				const wrapped = wrapValue(value, valueWidth, indent);
				return `${pc.bold(label.padEnd(labelWidth))}  ${wrapped}`;
			})
			.join('\n'),
		'Configuration',
	);
}

function pluginSummary(plugin) {
	const edition = plugin.edition ? ` [${plugin.edition}]` : '';
	const dependency = plugin.autoAdded ? ` (req. by ${plugin.autoAdded})` : '';
	return `${plugin.label}${edition}${dependency}`;
}

/**
 * Wrap a value so no line exceeds maxWidth. Breaks at commas first (for
 * plugin lists), then at spaces as fallback. Continuation lines are prefixed
 * with `indent` so they align under the value column.
 */
function wrapValue(value, maxWidth, indent) {
	if (value.length <= maxWidth) return value;

	// Prefer comma breaks for plugin lists
	if (value.includes(', ')) {
		const parts = value.split(', ');
		const lines = [];
		let current = '';
		for (let i = 0; i < parts.length; i++) {
			const piece = parts[i] + (i < parts.length - 1 ? ',' : '');
			const candidate = current ? `${current} ${piece}` : piece;
			if (candidate.length <= maxWidth) {
				current = candidate;
			} else {
				if (current) lines.push(current);
				current = piece;
			}
		}
		if (current) lines.push(current);
		return lines.join(`\n${indent}`);
	}

	// Fallback: break on spaces
	const words = value.split(' ');
	const lines = [];
	let current = '';
	for (const word of words) {
		const candidate = current ? `${current} ${word}` : word;
		if (candidate.length <= maxWidth) {
			current = candidate;
		} else {
			if (current) lines.push(current);
			current = word;
		}
	}
	if (current) lines.push(current);
	return lines.join(`\n${indent}`);
}

export function outro({project, useCritical, hasPlaceholders, hasFormieRestApi = false}) {
	const siteUrl = `https://${project.name}.ddev.site`;
	const cpUrl = `${siteUrl}/${project.cpTrigger || 'cms'}`;

	const criticalLine = useCritical
		? `  ${pc.bold('make build-critical')}  Production build + critical CSS (slow)\n`
		: '';

	const verifyLine = hasPlaceholders
		? `  ${pc.bold('make verify')}    ${pc.yellow('Check .env for unfilled placeholders before deploy')}\n`
		: '';

	const formieRestLine = hasFormieRestApi
		? `\n  ${pc.bold('Formie REST API')}  Create scoped API keys in the CP or with:\n` +
			`  ${pc.bold('ddev craft formie-rest-api/help api-keys/create')}\n`
		: '';

	console.log('');
	p.outro(
		pc.green(pc.bold('Project ready!')) +
			'\n\n' +
			`  ${pc.bold('Site')}     ${pc.cyan(siteUrl)}\n` +
			`  ${pc.bold('Admin')}    ${pc.cyan(cpUrl)}\n` +
			`  ${pc.bold('Login')}    ${project.adminEmail}\n\n` +
			`  ${pc.dim('Common commands:')}\n` +
			`  ${pc.bold('make start')}     Start DDEV + Vite dev server\n` +
			`  ${pc.bold('make build')}     Production build (fast)\n` +
			criticalLine +
			verifyLine +
			`  ${pc.bold('make install')}   Re-sync project (idempotent)\n` +
			`  ${pc.bold('make repair')}    Repair local dependencies or runtime\n` +
			`  ${pc.bold('make help')}      See all available commands\n` +
			formieRestLine,
	);
}
