import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {ROOT} from '../paths.mjs';

const name = '@lindemannrock/craft-cli';

export function archiveVersion(spec, root = ROOT) {
	if (!/^file:\.craft-starter\/[a-zA-Z0-9_.-]+\.tgz$/.test(spec)) throw new Error('Unsupported CLI archive path.');
	const metadata = JSON.parse(execFileSync('tar', ['-xOf', path.join(root, spec.slice(5)), 'package/package.json'], {encoding: 'utf8'}));
	if (metadata.name !== name) throw new Error('Wrong CLI package.');
	return metadata.version;
}

export function projectPin(root = ROOT, runningVersion) {
	const read = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
	const spec = read('package.json').devDependencies?.[name];
	const locked = read('package-lock.json').packages;
	const version = spec?.startsWith('file:') ? archiveVersion(spec, root) : spec;
	const installed = 'node_modules/' + name;
	if (!/^\d+\.\d+\.\d+(-[\w.-]+)?$/.test(version) || spec !== locked?.['']?.devDependencies?.[name] ||
		version !== locked?.[installed]?.version || (runningVersion && (runningVersion !== version ||
		(fs.existsSync(path.join(root, installed, 'package.json')) && read(installed + '/package.json').version !== version)))) {
		throw new Error('CLI pin, lock or installed version differs. Restore matching package files and run make install before upgrading.');
	}
	if (spec.startsWith('file:')) {
		const integrity = 'sha512-' + createHash('sha512').update(fs.readFileSync(path.join(root, spec.slice(5)))).digest('base64');
		const entry = locked[installed];
		if (entry.resolved !== spec || entry.integrity !== integrity) throw new Error('Restore the CLI archive matching package-lock.json.');
		if (runningVersion && fs.existsSync(path.join(root, installed, 'package.json'))) {
			const local = read('node_modules/.package-lock.json').packages?.[installed];
			if (local?.resolved !== spec || local.integrity !== integrity) throw new Error('Installed CLI archive differs. Run make install.');
		}
	}
	return {spec, version};
}
