#!/usr/bin/env node
import fs from 'node:fs';
import {readSetupManifest} from '../actions/setupManifest.mjs';
import {resolveCraftProfile} from '../config/craft-profiles.mjs';

const manifest = readSetupManifest();
const profile = resolveCraftProfile(manifest?.craft);
const values = {};
for (const line of (fs.existsSync('.env') ? fs.readFileSync('.env', 'utf8') : '').split(/\r?\n/)) {
	const entry = line.match(/^\s*(?:export\s+)?([A-Z_][A-Z_0-9]*)\s*=\s*(.*)$/);
	if (entry) values[entry[1]] = entry[2].trim().replace(/^(['"])(.*)\1$/, '$2');
}
const required = profile.major === 6 ?
	['APP_KEY', 'APP_URL', 'DB_CONNECTION', 'DB_HOST', 'DB_DATABASE'] :
	['CRAFT_SECURITY_KEY', 'PRIMARY_SITE_URL', 'CRAFT_DB_DRIVER', 'CRAFT_DB_SERVER', 'CRAFT_DB_DATABASE'];
if (manifest?.hosting === 'servd') required.push('SERVD_PROJECT_SLUG', 'SERVD_SECURITY_KEY', 'SERVD_BASE_URL');
if (manifest?.email?.type === 'postmark') required.push('POSTMARK_TOKEN');
if (manifest?.email?.type === 'smtp') {
	required.push(...(profile.major === 6 ? ['MAIL_HOST', 'MAIL_PORT'] : ['SMTP_HOSTNAME', 'SMTP_PORT']));
	if (manifest.email.useAuthentication) required.push(...(profile.major === 6 ? ['MAIL_USERNAME', 'MAIL_PASSWORD'] : ['SMTP_USERNAME', 'SMTP_PASSWORD']));
}
const missing = new Set();
for (const key of new Set([...required, ...Object.keys(values)])) {
	const value = (process.env[key] ?? values[key] ?? '').trim();
	if (/^#\s*TODO:/i.test(value) || (required.includes(key) && (!value || value.startsWith('#')))) missing.add(key);
}
if (missing.size) {
	console.error('Missing values or unresolved placeholders: ' + [...missing].join(', '));
	process.exitCode = 1;
} else console.log('Checked required environment values and TODO placeholders. Credentials and deployment connectivity were not tested.');
