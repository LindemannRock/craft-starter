import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {prepareLocalEnv} from '../actions/onboarding.mjs';
import {readSetupManifest} from '../actions/setupManifest.mjs';

try {
	const manifest = readSetupManifest();
	if (manifest?.status === 'pending' && !manifest.sites?.length) throw new Error('Restore the pending site list before installation.');
	if (prepareLocalEnv()) {
		console.log('Created a local .env from the setup manifest. Review local keys and supply any team credentials before sharing this environment.');
	}
	if (process.argv[2] === '--env-only') process.exit(0);
	if (manifest?.status === 'pending' && manifest.redis?.cache && !fs.existsSync('.ddev/docker-compose.redis.yaml')) {
		execFileSync('ddev', ['add-on', 'get', 'ddev/ddev-redis'], {stdio: 'inherit'});
	}
} catch (error) {
	console.error(error.message);
	process.exitCode = 1;
}
