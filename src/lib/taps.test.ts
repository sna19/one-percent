import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tapper } from './taps.js';

describe('tapper', () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it('one tap waits, then acts once', () => {
		const tap = tapper(200);
		const one = vi.fn();
		const two = vi.fn();
		tap('a', one, two);
		expect(one).not.toHaveBeenCalled();
		vi.advanceTimersByTime(200);
		expect(one).toHaveBeenCalledTimes(1);
		expect(two).not.toHaveBeenCalled();
	});

	it('two quick taps on the same thing act as two, not as one', () => {
		const tap = tapper(200);
		const one = vi.fn();
		const two = vi.fn();
		tap('a', one, two);
		vi.advanceTimersByTime(100);
		tap('a', one, two);
		vi.advanceTimersByTime(500);
		expect(two).toHaveBeenCalledTimes(1);
		expect(one).not.toHaveBeenCalled();
	});

	it('taps far apart are two singles', () => {
		const tap = tapper(200);
		const one = vi.fn();
		const two = vi.fn();
		tap('a', one, two);
		vi.advanceTimersByTime(300);
		tap('a', one, two);
		vi.advanceTimersByTime(300);
		expect(one).toHaveBeenCalledTimes(2);
		expect(two).not.toHaveBeenCalled();
	});

	it('a tap on another thing settles the waiting one as a single', () => {
		const tap = tapper(200);
		const oneA = vi.fn();
		const oneB = vi.fn();
		const two = vi.fn();
		tap('a', oneA, two);
		tap('b', oneB, two);
		expect(oneA).toHaveBeenCalledTimes(1);
		vi.advanceTimersByTime(200);
		expect(oneB).toHaveBeenCalledTimes(1);
		expect(two).not.toHaveBeenCalled();
	});
});
