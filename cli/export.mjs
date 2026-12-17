import {scaffoldFile, scaffoldInputs} from './actions/onboarding.mjs';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { CLI_DIR, ROOT } from './paths.mjs';

const [destination, version] = process.argv.slice(2);
if (!destination || (version && !/^\d+\.\d+\.\d+(-[\w.-]+)?$/.test(version))) {
	throw new Error('Usage: make export DEST=../my-site [CLI_VERSION=1.0.0]');
}
const target = path.resolve(destination);
if (fs.existsSync(target)) throw new Error('Choose a new directory for the exported starter.');
if (fs.existsSync(path.join(ROOT, '.env')) || fs.existsSync(path.join(ROOT, '.craft-starter.json'))) {
	throw new Error('Export from a clean starter checkout before running make create.');
}

if (version && execFileSync('git', ['status', '--porcelain'], {cwd: ROOT, encoding: 'utf8'}).trim()) {
	throw new Error('Versioned exports require a clean checkout. Omit CLI_VERSION for a local development archive.');
}

// Export tracked files only. Local env files, runtime caches and maintainer tooling stay behind.
const files = execFileSync('git', ['ls-files', '-z', '--', '.ddev', '.gitignore', '.prettierignore',
	'.prettierrc.json', 'DEPLOYMENT.md', 'LICENSE.md', 'README.md', 'bootstrap.php', 'composer.json',
	'config', 'craft', 'package.json', 'src', 'storage', 'templates', 'translations', 'tsconfig.json',
	'vite.config.mjs', 'web'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean);
const staging = fs.mkdtempSync(path.join(path.dirname(target), '.starter-export-'));
try {
	for (const file of files) {
		const source = path.join(ROOT, file);
		if (fs.lstatSync(source).isSymbolicLink() || fs.realpathSync(source) !== path.join(fs.realpathSync(ROOT), file)) {
			throw new Error('Cannot export a linked scaffold path ' + file);
		}
		const output = path.join(staging, file === '.ddev/config.m1.yaml' ? '.ddev/config.chromium.yaml' : file);
		fs.mkdirSync(path.dirname(output), { recursive: true });
		fs.copyFileSync(source, output);
	}
	fs.copyFileSync(path.join(CLI_DIR, 'README.md'), path.join(staging, 'README.md'));
	fs.writeFileSync(path.join(staging, '.npmrc'), 'legacy-peer-deps=true\ninclude=optional\n');
	fs.copyFileSync(path.join(CLI_DIR, 'project.mk'), path.join(staging, 'Makefile'));
	const manifest = path.join(staging, 'package.json');
	const pkg = JSON.parse(fs.readFileSync(manifest, 'utf8'));
	let dependency = version;
	if (!version) {
		const directory = path.join(staging, '.craft-starter');
		fs.mkdirSync(directory);
		const archive = execFileSync('npm', ['pack', '--silent', '--pack-destination', directory], {
			cwd: CLI_DIR, encoding: 'utf8',
		}).trim();
		const digest = createHash('sha256').update(fs.readFileSync(path.join(directory, archive))).digest('hex').slice(0, 12);
		const filename = archive.replace(/\.tgz$/, '-' + digest + '.tgz');
		fs.renameSync(path.join(directory, archive), path.join(directory, filename));
		dependency = `file:.craft-starter/${filename}`;
	}
	pkg.devDependencies['@lindemannrock/craft-cli'] = dependency;
	fs.writeFileSync(manifest, JSON.stringify(pkg, null, '\t') + '\n');
	fs.writeFileSync(path.join(staging, 'craft-starter.config.json'), '{\n\t"plugins": {}\n}\n');
	fs.mkdirSync(path.join(staging, '.craft-starter'), {recursive: true});
	const commit = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: ROOT, encoding: 'utf8'}).trim();
	fs.writeFileSync(path.join(staging, '.craft-starter/export.json'), JSON.stringify({
		starterCommit: commit, cli: dependency, localBuild: !version,
	}, null, 2) + '\n');
	fs.writeFileSync(path.join(staging, scaffoldFile), JSON.stringify(scaffoldInputs(staging), null, 2) + '\n');
	fs.renameSync(staging, target);
	console.log(`Starter exported to ${target}. Run make create there.`);
} finally {
	fs.rmSync(staging, { recursive: true, force: true });
}
