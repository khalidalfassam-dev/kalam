import test from 'node:test';
import assert from 'node:assert/strict';
import { applyWords, direction, clock } from './text.ts';
const list = [{ heard: 'ميتنق', english: 'meeting' }];
test('whole words change and prefixes stay', () => { assert.equal(applyWords('عندي ميتنق باچر', list), 'عندي meeting باچر'); assert.equal(applyWords('الميتنق', list), 'الـ meeting'); assert.equal(applyWords('ميتنقات', list), 'ميتنقات'); });
test('each line follows its main language', () => { assert.equal(direction('عندي meeting باچر'), 'rtl'); assert.equal(direction('I will call you باچر'), 'ltr'); assert.equal(direction('باچر meeting'), 'rtl'); assert.equal(direction('Meeting باچر'), 'ltr'); });
test('clock', () => assert.equal(clock(75.9), '1:15'));
