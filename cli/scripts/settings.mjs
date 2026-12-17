import {promptSyncMode} from '../prompts/sync.mjs';
import {getDdevDescription} from '../utils/ddev.mjs';
import {parse} from 'yaml';
import fs from 'node:fs';
import {modeChecks, localSyncSettings} from '../actions/sync.mjs';

const description = getDdevDescription();
const config = parse(fs.readFileSync('.ddev/config.yaml', 'utf8'));
for (const check of modeChecks(description, config)) console.log(check.message);
const mode = await promptSyncMode();
const settings = localSyncSettings();
if (settings.mode === mode) console.log('Filesystem preference unchanged.');
else {
	settings.save(mode);
	console.log('Local preference updated. Check for unsynced changes before running ddev restart.');
}
