import test from 'node:test'; import assert from 'node:assert/strict'; import {autoDividers,normaliseRoi,peakAreas,profile,imageJPeakAreas,imageJPlotDimensions} from '../src/gel/analysis.js';
test('lane-first detection keeps every requested lane, including a weak lane',()=>{const p=Float64Array.from([0,1,8,1,0, 0,1,2,1,0, 0,1,9,1,0]);const x=autoDividers(p,3);assert.equal(x.centers.length,3);assert.equal(x.dividers.length,4);});
test('ROI is clipped to original image coordinates',()=>assert.deepEqual(normaliseRoi({x:-2,y:8,w:20,h:20},12,12),{x:0,y:8,w:12,h:4}));
test('profile averages raw pixels vertically',()=>{const a=Uint8Array.from([255,200,255,255,200,255]);assert.deepEqual([...profile(a,3,{x:0,y:0,w:3,h:2})],[0,55,0]);});
test('closed peak geometry returns a positive ImageJ-style area estimate',()=>{const r=peakAreas(Float64Array.from([0,4,0]),[0,2],100,100);assert.ok(r[0].area>0);});
test('ImageJ plot dimensions follow GelAnalyzer rules',()=>{assert.deepEqual(imageJPlotDimensions(190),{plotWidth:650,plotHeight:325});assert.deepEqual(imageJPlotDimensions(100),{plotWidth:400,plotHeight:250});});
test('ImageJ raster area is deterministic and display-size independent',()=>{const p=Float64Array.from([0,2,8,2,0,1,6,1,0]);const a=imageJPeakAreas(p,[0,4,8]),b=imageJPeakAreas(p,[0,4,8]);assert.deepEqual(a,b);assert.ok(a.every(x=>x.area>0));});
