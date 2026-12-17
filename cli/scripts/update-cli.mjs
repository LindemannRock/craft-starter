import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {CLI_DIR} from '../paths.mjs';
import {archiveVersion, projectPin} from '../actions/cliPin.mjs';
import {waitForPackageFiles} from '../actions/sync.mjs';
import {readSetupManifest} from '../actions/setupManifest.mjs';

readSetupManifest();
const {name, version: runningVersion} = JSON.parse(fs.readFileSync(path.join(CLI_DIR, 'package.json'), 'utf8'));
const {version} = projectPin(process.cwd(), runningVersion);
const major = version.split('.')[0];
const requested = process.env.CLI_VERSION;
let spec = name + '@^' + version.split('-')[0];
if (requested) {
	if (/^file:\.craft-starter\/[a-zA-Z0-9_.-]+\.tgz$/.test(requested) && fs.existsSync(requested.slice(5))) {
		if (archiveVersion(requested).split('.')[0] !== major && process.env.ALLOW_MAJOR !== '1') {
			throw new Error('Unapproved CLI major version.');
		}
		spec = requested;
	} else if (/^\d+\.\d+\.\d+(-[\w.-]+)?$/.test(requested)) {
		if (requested.split('.')[0] !== major && process.env.ALLOW_MAJOR !== '1') {
			throw new Error('Review the major migration first. Specify ALLOW_MAJOR=1 with the exact CLI_VERSION to proceed.');
		}
		spec = name + '@' + requested;
	} else throw new Error('Specify an exact release or a local file:.craft-starter/*.tgz archive.');
}
await waitForPackageFiles({beforeUpdate: true});
const result = spawnSync('ddev', ['exec', '--raw', '--', 'npm', 'install', '-D', '--save-exact', spec, '--include=optional', '--legacy-peer-deps'], {stdio: 'inherit'});
if (result.status !== 0) process.exit(result.status ?? 1);
await waitForPackageFiles();
console.log('CLI updated. Review package.json and package-lock.json together.');
