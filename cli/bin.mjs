#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { CLI_DIR } from './paths.mjs';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13) || major === 23) {
	console.error('Install Node 22.13+ or 24+ to run craft-cli.');
	process.exit(1);
}
const [command = 'help', ...args] = process.argv.slice(2);
if (command === '--version') {
	console.log(JSON.parse(fs.readFileSync(path.join(CLI_DIR, 'package.json'), 'utf8')).version);
	process.exit(0);
}
const target = command === '--help' ? 'help' : command;
if (!/^[a-z][a-z0-9-]*$/.test(target) || args.some(arg => !/^(file|VERSION|CLI_VERSION|ALLOW_MAJOR)=/.test(arg))) {
	console.error('Usage: craft-cli <command> [file=…] [VERSION=…]');
	process.exit(1);
}
if (target !== 'help' && (!fs.existsSync('composer.json') || !fs.existsSync('.ddev/config.yaml'))) {
	console.error('Run craft-cli from the root of a Craft Starter project.');
	process.exit(1);
}
const result = spawnSync('make', ['-f', path.join(CLI_DIR, 'commands.mk'), target, ...args], {
	stdio: 'inherit', env: {...process.env, CRAFT_CLI_RULES: path.join(CLI_DIR, 'commands.mk')},
});
if (result.error) throw result.error;
process.exit(result.status ?? 1);
