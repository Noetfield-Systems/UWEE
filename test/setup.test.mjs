import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setupArgs} from '../src/upstream.mjs';
test('Linux setup provisions dependencies by default; native stays separate',()=>{
 assert.deepEqual(setupArgs([],'linux'),['install','--with-deps']);
 assert.deepEqual(setupArgs(['--with-deps'],'linux'),['install','--with-deps']);
 assert.deepEqual(setupArgs(['--help'],'linux'),['install','--help']);
 assert.deepEqual(setupArgs([],'darwin'),['install']);
});
