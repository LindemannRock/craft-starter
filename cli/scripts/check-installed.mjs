// This probe must work with only Node built-ins after an interrupted install.
import {createRequire} from 'node:module';
import {projectPin} from '../actions/cliPin.mjs';

const require = createRequire(import.meta.url);
const pkg = require('../package.json');
projectPin(process.cwd(), pkg.version);
for (const name of Object.keys(pkg.dependencies)) require.resolve(name);
require.resolve('./prepare-install.mjs');
require.resolve('../commands.mk');
console.log('yes');
