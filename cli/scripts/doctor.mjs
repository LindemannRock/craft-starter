import {spawnSync} from 'node:child_process';
import {isDdevDescriptionReady} from '../utils/ddev.mjs';
import {diagnose, recommendedRepairs} from '../actions/doctor.mjs';

const scope = process.argv[2] || 'all';
const {description, checks} = diagnose(scope);
for (const {level, message} of checks) {
	console.log({ok: '✓', warn: '⚠', error: '✗'}[level], message);
	if (level === 'error') process.exitCode = 1;
}
if (scope === 'sync' && isDdevDescriptionReady(description) && description.raw.mutagen_enabled) {
	for (const args of [['mutagen', 'status', '-l'], ['utility', 'mutagen-diagnose']]) {
		if (spawnSync('ddev', args, {stdio: 'inherit'}).status !== 0) process.exitCode = 1;
	}
}
if (scope === 'all' && recommendedRepairs(checks).length) {
	console.log('Run make repair and select Review recommendations to choose a fix.');
}
