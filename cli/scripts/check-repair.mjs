import {validateRepairLocks} from '../actions/repairLocks.mjs';
import fs from 'node:fs';
import {diagnose} from '../actions/doctor.mjs';
import {readSetupManifest} from '../actions/setupManifest.mjs';

const manifest = readSetupManifest();
if (manifest?.stage === 'preparing') throw new Error('Scaffolding is incomplete. Preserve this project and retry in a new export.');
if (manifest?.status === 'pending' && !manifest.sites?.length) throw new Error('Restore the pending site list before repairing this project.');
for (const file of ['.env', 'composer.lock', 'package-lock.json']) {
	if (!fs.existsSync(file)) throw new Error('Missing ' + file + '. Restore it before repairing dependencies.');
	if (file === '.env') continue;
	const lock = JSON.parse(fs.readFileSync(file, 'utf8'));
	const valid = file === 'composer.lock'
		? Array.isArray(lock?.packages) && lock.packages.some(pkg => pkg.name === 'craftcms/cms')
		: lock?.lockfileVersion >= 2 && Boolean(lock.packages?.['']);
	if (!valid) throw new Error('Invalid ' + file + '. Restore it before repairing dependencies.');
}
const {checks} = diagnose('ddev');
for (const check of checks) {
	if (check.level === 'error' || check.blocksRepair) throw new Error(check.message);
}
validateRepairLocks();
