#!/usr/bin/env node

/**
 * Fetch default config.php from each registered plugin's GitHub repo.
 * Useful for pulling in upstream config changes or first-time setup.
 *
 * Usage: make fetch-configs
 *
 * @copyright 2026 LindemannRock
 * @license MIT
 */

import fs from 'fs';
import path from 'path';
import { registrySource, templateSource } from '../config/releases.mjs';
import { SOURCE_CHECKOUT, TEMPLATE_DIR } from '../paths.mjs';
import * as p from '@clack/prompts';
import pc from 'picocolors';
import { LR_PLUGINS, THIRD_PARTY_PLUGINS } from '../config/plugins.mjs';

const BASE_CONFIG = {
	value: 'lindemannrock/craft-plugin-base',
	label: 'LindemannRock Base',
	config: 'lindemannrock-base.php',
};

async function fetchPluginConfig(sourceUrl, ref, filename) {
	if (!sourceUrl?.includes('github.com')) return null;
	const match = sourceUrl.match(/github\.com\/([^/]+\/[^/.]+)/);
	if (!match) return null;
	const repo = match[1];
	const paths = ['src/config.php', 'src/config/config.php', 'config/' + filename];
	for (const p of paths) {
		try {
			const res = await fetch(`https://raw.githubusercontent.com/${repo}/${ref}/${p}`, { signal: AbortSignal.timeout(15_000) });
			if (res.ok) {
				const text = await res.text();
				if (text.startsWith('<?php')) return text;
			}
		} catch {
			// try next path
		}
	}
	return null;
}

function applyStarterOverrides(plugin, content) {
	if (plugin.value === 'lindemannrock/craft-redirect-manager') {
		return content.replace(
			/'cacheStorageMethod' => 'redis',\s*\/\/[^\n]*/,
			"'cacheStorageMethod' => 'craft',   // Use Craft's configured suitable application cache",
		);
	}
	if (plugin.value === 'lindemannrock/craft-translation-manager') {
		let updated = content.includes('use craft\\helpers\\App;')
			? content
			: content.replace(/(\*\/\n)\n?return \[/, '$1\nuse craft\\helpers\\App;\n\nreturn [');
		updated = updated.replace(
			/^\s*'translationCategory'\s*=>.*$/m,
			"        'translationCategory' => App::env('PRIMARY_TRANSLATION_CATEGORY') ?: 'messages', // Set by the starter prompt",
		);
		return updated.replace(
			/^\s*'sourceLanguage'\s*=>.*$/m,
			"        'sourceLanguage' => App::env('PRIMARY_SITE_LANGUAGE') ?: 'en', // Primary source language",
		);
	}
	return content;
}

p.intro(pc.bgCyan(pc.black(' Fetch Plugin Configs ')));

// Only plugins with a config file
const plugins = [BASE_CONFIG, ...LR_PLUGINS, ...THIRD_PARTY_PLUGINS].filter((pl) => pl.config);

if (plugins.length === 0) {
	p.outro('No plugins with config files in the registry.');
	process.exit(0);
}

// Select which plugins to fetch for
const selected = await p.autocompleteMultiselect({
	message: 'Select plugins to fetch config for',
	options: [...plugins].sort((a, b) => a.label.localeCompare(b.label)).map((pl) => ({
		value: pl.value,
		label: pl.label,
		hint: pl.config,
	})),
	required: false,
});

if (p.isCancel(selected) || selected.length === 0) {
	p.outro('Nothing to fetch.');
	process.exit(0);
}

const s = p.spinner();

for (const pkgName of selected) {
	const plugin = plugins.find((pl) => pl.value === pkgName);
	const templatePath = path.join(TEMPLATE_DIR, plugin.config);
	const exists = fs.existsSync(templatePath);

	if (exists) {
		const overwrite = await p.confirm({
			message: `${plugin.config} exists. Overwrite with upstream config?`,
			initialValue: false,
		});
		if (p.isCancel(overwrite) || !overwrite) {
			p.log.warn(`Skipped ${plugin.label}`);
			continue;
		}
	}

	s.start(`Fetching ${plugin.label}`);
	let source = templateSource(plugin);
	if (!source && SOURCE_CHECKOUT) {
		try {
			source = await registrySource(plugin, 5);
		} catch (error) {
			s.stop(pc.red(plugin.label + ' — ' + error.message));
			process.exitCode = 1;
			continue;
		}
	}
	if (!source) {
		process.exitCode = 1;
		s.stop(pc.red(`${plugin.label} — no verified source. Check the registry baseline or install the selected release first.`));
		continue;
	}

	const upstreamContent = await fetchPluginConfig(source.url, source.reference, plugin.config);
	const content = upstreamContent ? applyStarterOverrides(plugin, upstreamContent) : null;
	if (content) {
		fs.mkdirSync(TEMPLATE_DIR, { recursive: true });
		fs.writeFileSync(templatePath, content);
		s.stop(`${plugin.label} — ${pc.green('fetched')} → ${plugin.config}`);
	} else {
		process.exitCode = 1;
		s.stop(pc.yellow(`${plugin.label} — no matching config template found`));
	}
}

p.outro(process.exitCode ? pc.yellow('Some configs could not be fetched.') : pc.green('Done.'));
