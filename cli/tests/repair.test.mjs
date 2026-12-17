import {describe, expect, it, vi} from 'vitest';
import {executeRepair, REPAIR_ACTIONS} from '../scripts/repair.mjs';

describe('repair picker actions', () => {
	it('keeps every useful repair operation discoverable', () => {
		expect(REPAIR_ACTIONS.map(({value}) => value)).toEqual(['sync', 'dependencies', 'logs', 'vite', 'runtime']);
	});

	it.each([
		['dependencies', 'repair-dependencies'],
		['logs', 'repair-logs'],
		['vite', 'repair-vite'],
	])('routes %s through its internal Make target', async (action, target) => {
		const run = vi.fn().mockResolvedValue(0);
		expect(await executeRepair(action, {run})).toBe(0);
		expect(run).toHaveBeenCalledWith('make', [target]);
	});

	it('cleans and reinstalls the complete runtime in that order', async () => {
		const calls = [];
		const nuke = vi.fn(({craftProfile}) => calls.push(`nuke:${craftProfile}`));
		const run = vi.fn(async (command, args) => {
			calls.push(`${command}:${args.join(' ')}`);
			return 0;
		});

		expect(await executeRepair('runtime', {run, nuke, preflight: async () => calls.push('preflight'), craftProfile: 'craft6'})).toBe(0);
		expect(calls).toEqual(['preflight', 'nuke:craft6', 'make:install']);
	});

	it('never deletes the database after a failed preflight', async () => {
		const nuke = vi.fn();
		await expect(executeRepair('runtime', {nuke, preflight: async () => { throw new Error('incomplete'); }})).rejects.toThrow('incomplete');
		expect(nuke).not.toHaveBeenCalled();
	});
	it('rejects unknown actions', async () => {
		await expect(executeRepair('unknown')).rejects.toThrow('Unknown repair action');
	});
});
