#!/usr/bin/env node
import {markSetupComplete, readSetupManifest} from '../actions/setupManifest.mjs';

if (readSetupManifest()?.status === 'pending') markSetupComplete();
