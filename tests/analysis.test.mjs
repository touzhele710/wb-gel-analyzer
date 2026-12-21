import test from 'node:test'; import assert from 'node:assert/strict'; import {autoDividers,normaliseRoi,peakAreas,profile,imageJPeakAreas,imageJPlotDimensions} from '../src/gel/analysis.js';
test('lane-first detection keeps every requested lane, including a weak lane',()=>{const p=Float64Array.from([0,1,8,1,0, 0,1,2,1,0, 0,1,9,1,0]);const x=autoDividers(p,3);assert.equal(x.centers.length,3);assert.equal(x.dividers.length,4);});
test('ROI is clipped to original image coordinates',()=>assert.deepEqual(normaliseRoi({x:-2,y:8,w:20,h:20},12,12),{x:0,y:8,w:12,h:4}));
test('profile averages raw pixels vertically',()=>{const a=Uint8Array.from([255,200,255,255,200,255]);assert.deepEqual([...profile(a,3,{x:0,y:0,w:3,h:2})],[0,55,0]);});
test('closed peak geometry returns a positive ImageJ-style area estimate',()=>{const r=peakAreas(Float64Array.from([0,4,0]),[0,2],100,100);assert.ok(r[0].area>0);});
test('ImageJ plot dimensions follow GelAnalyzer rules',()=>{assert.deepEqual(imageJPlotDimensions(190),{plotWidth:650,plotHeight:325});assert.deepEqual(imageJPlotDimensions(100),{plotWidth:400,plotHeight:250});});
test('ImageJ raster area is deterministic and display-size independent',()=>{const p=Float64Array.from([0,2,8,2,0,1,6,1,0]);const a=imageJPeakAreas(p,[0,4,8]),b=imageJPeakAreas(p,[0,4,8]);assert.deepEqual(a,b);assert.ok(a.every(x=>x.area>0));});
import {laneIntegrals} from '../src/gel/analysis.js';
test('blank lanes stay separate and partition all columns',()=>{
  const p=Float64Array.from([0,0,0,0,0,0,0,0,0,10,10,3]);
  const {dividers}=autoDividers(p,3);
  assert.deepEqual(dividers,[0,4,8,11]);
  assert.deepEqual(laneIntegrals(p,dividers,2),[0,0,46]);
  assert.deepEqual(laneIntegrals([4,2,3,7],[0,2,3],3),[18,30]);
});
import {laneColumns,measureLanes} from '../src/gel/analysis.js';

test('local four-row backgrounds exclude edges and keep fractional, negative and last-column signals',()=>{
  const raw=Uint16Array.from([
    40000,40000,50000,50000,
    40001,40000,50000,50000,
    39999,39999,50000,50003,
    40000,40000,50000,50000,
    40000,40000,50000,50000
  ]);
  const roi={x:0,y:0,w:4,h:5};
  const measure=bright=>measureLanes(laneColumns(raw,4,roi,bright),[0,2,3]);
  assert.deepEqual(measure(false).map(r=>r.net),[2.25,-3]);
  assert.deepEqual(measure(true).map(r=>r.net),[-2.25,3]);
  assert.equal(measure(false)[0].background,40000.125);
  assert.throws(()=>laneColumns(raw,4,{...roi,h:4}),RangeError);
});

test('rotation padding invalidates only the affected lane',()=>{
  const valid=new Uint8Array(20).fill(1);
  valid[19]=0;
  const columns=laneColumns(new Uint8Array(20),4,{x:0,y:0,w:4,h:5},true,valid);
  assert.deepEqual(measureLanes(columns,[0,2,3]).map(r=>r.net),[0,null]);
});
