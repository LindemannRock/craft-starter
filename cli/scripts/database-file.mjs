import path from 'node:path';
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import * as p from '@clack/prompts';
import {requireProject} from '../utils/preflight.mjs';

requireProject();
const action = process.argv[2];
const file = process.env.file || 'db.sql.gz';
if (path.isAbsolute(file) || file.split(/[\\/]/).includes('..') || !/\.sql(?:\.gz|\.gzip)?$/.test(file)) {
	throw new Error('Choose a project-relative SQL dump ending in .sql, .sql.gz or .sql.gzip.');
}
const directory = fs.realpathSync(path.dirname(file));
if (path.relative(process.cwd(), directory).startsWith('..')) throw new Error('Choose a directory inside the project.');
if (action === 'pull') {
	const answer = await p.confirm({message: 'Replace the local database in ' + process.cwd() + ' from Servd?', initialValue: false});
	if (p.isCancel(answer) || !answer) process.exit(130);
	const result = spawnSync('ddev', ['exec', 'php', 'craft', 'servd-asset-storage/local/pull-database', '--emptyDatabase'], {stdio: 'inherit'});
	if (result.status !== 0) process.exit(result.status ?? 1);
} else if (action === 'import') {
	if (!fs.existsSync(file) || !fs.lstatSync(file).isFile() || !fs.statSync(file).size) throw new Error('Missing or empty SQL dump.');
	const answer = await p.confirm({message: 'Replace the local database in ' + process.cwd() + ' with ' + file + '?', initialValue: false});
	if (p.isCancel(answer) || !answer) process.exit(130);
	const result = spawnSync('ddev', ['import-db', '--file=' + file], {stdio: 'inherit'});
	if (result.status !== 0) process.exit(result.status ?? 1);
} else if (action === 'export') {
	const temp = path.join(directory, '.' + randomUUID() + '-' + path.basename(file));
	try {
		const args = ['export-db', '--file=' + temp];
		if (file.endsWith('.sql')) args.push('--gzip=false');
		const result = spawnSync('ddev', args, {stdio: 'inherit'});
		if (result.status !== 0 || !fs.existsSync(temp) || !fs.statSync(temp).size) throw new Error('Export failed. Previous dump preserved.');
		fs.renameSync(temp, file);
	} finally {
		fs.rmSync(temp, {force: true});
	}
} else throw new Error('Unknown database operation.');
console.log('Database ' + action + ' completed.');
