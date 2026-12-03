import test from 'node:test';
import assert from 'node:assert/strict';
import {rotateGray8} from '../src/image/rotate.js';

test('zero degree rotation preserves pixels and dimensions',()=>{
  const src=Uint8ClampedArray.from([1,2,3,4,5,6]);
  const r=rotateGray8(src,3,2,0);
  assert.equal(r.width,3);assert.equal(r.height,2);assert.deepEqual([...r.pixels],[...src]);
});

test('right-angle rotation swaps dimensions without extra border',()=>{
  const r=rotateGray8(Uint8ClampedArray.from([1,2,3,4,5,6]),3,2,90);
  assert.equal(r.width,2);assert.equal(r.height,3);
});
