import * as p from '@clack/prompts';
import {cancel} from '../utils/cancel.mjs';
import {localSyncSettings} from '../actions/sync.mjs';

export async function promptSyncMode() {
	const settings = localSyncSettings();
	const mode = await p.select({
		message: 'Filesystem synchronisation on this machine',
		initialValue: settings.mode,
		options: [
			{value: 'inherit', label: 'Automatic', hint: 'inherit project and global DDEV settings'},
			{value: 'mutagen', label: 'Mutagen', hint: 'two-way sync'},
			{value: 'none', label: 'Direct mount', hint: 'disable Mutagen locally'},
		],
	});
	if (p.isCancel(mode)) cancel();
	return mode;
}
