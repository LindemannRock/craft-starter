import fs from 'node:fs';
import path from 'node:path';
import {ROOT} from '../paths.mjs';

// A conservative filter for simple Composer constraints. Let Composer resolve
// complex constraints and transitive requirements rather than guessing.
export function supportsCraftMajor(requirement, major) {
	if (typeof requirement !== 'string') return false;
	return requirement.split(/\|\|?/).some(part => {
		const match = part.trim().match(/^[~^]?(\d+)(?:\.(?:\d+|\*)){0,2}$/);
		return match && Number(match[1]) === major;
	});
}

export function templateSource(plugin, root = ROOT) {
	const lockFile = path.join(root, 'composer.lock');
	if (fs.existsSync(lockFile)) {
		const lock = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
		const installed = [...(lock.packages || []), ...(lock['packages-dev'] || [])].find(pkg => pkg.name === plugin.value);
		if (installed) return installed.source?.reference ? installed.source : null;
	}
	return null;
}

export async function availableReleases(name) {
	// Full metadata avoids interpreting Packagist's delta-encoded p2 entries as independent releases.
	const res = await fetch('https://packagist.org/packages/' + name + '.json', {signal: AbortSignal.timeout(15000)});
	if (!res.ok) throw new Error('Unable to fetch package metadata.');
	return Object.values((await res.json()).package?.versions || {});
}

// A maintainer checkout has no lockfile. Only fetch the exact stable baseline
// declared by the registry, and only for a matching Craft major.
export async function registrySource(plugin, major, getReleases = availableReleases) {
	const version = plugin.version?.match(/^[~^]?(\d+\.\d+\.\d+)$/)?.[1];
	if (!version) return null;
	const release = (await getReleases(plugin.value)).find(item =>
		item.version?.replace(/^v/, '') === version && supportsCraftMajor(item.require?.['craftcms/cms'], major));
	return release?.source?.reference ? release.source : null;
}

export function matchesChannel(version, channel = 'stable') {
	const match = /^v?\d+(?:\.\d+){1,3}(?:-(alpha|beta|rc)\.?\d*)?$/i.exec(version);
	if (!match) return false;
	return !match[1] || channel === 'alpha' || (channel === 'beta' && match[1].toLowerCase() !== 'alpha');
}
