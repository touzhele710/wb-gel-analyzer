import test from 'node:test';
import assert from 'node:assert/strict';
import {findBoxes,measureBoxes,fitBox} from '../src/gel/boxes.js';

function edgeSample(start){
  const w=152,h=39,raw=new Uint8Array(w*h).fill(210);
  for(const [i,top] of [11,11,10,start].entries())
    for(let y=top;y<top+18;y++)raw.fill(50,y*w+i*38+6,y*w+i*38+32);
  const b={raw,w,h,bits:8,roi:{x:0,y:0,w,h}};
  return Object.assign(b,findBoxes(b,4,false));
}
test('152x39: move L4 up one pixel while preserving all four equal areas',()=>{
  const b=edgeSample(14);
  assert.deepEqual(b.boxes.map(q=>q.y),[8,8,7,10]);
  assert.ok(b.boxes.every(q=>q.w===34&&q.h===25));
  assert.match(b.boxes[3].shift,/上1/);
  assert.deepEqual(measureBoxes(b).map(r=>r.net),Array(4).fill(26*18*160));
});
test('top edge and larger background margin keep all background rows',()=>{
  const b=edgeSample(7);
  assert.equal(b.boxes[3].y,4);
  b.bg=4;
  fitBox(b.boxes[3],b.w,b.h,b.gap,b.bg);
  assert.equal(b.boxes[3].y,5);
  assert.equal(measureBoxes(b)[3].net,26*18*160);
});
test('reject adjustment if detected signal would enter the background',()=>{
  const b=edgeSample(18);
  assert.equal(b.bg,2);
  assert.equal(measureBoxes(b)[3].net,74880);
  b.bg=3;
  fitBox(b.boxes[3],b.w,b.h,b.gap,b.bg);
  assert.deepEqual(measureBoxes(b).map(r=>r.net),[74880,74880,74880,null]);
  assert.match(measureBoxes(b)[3].issue,/截断/);
  b.bg=2;
  fitBox(b.boxes[3],b.w,b.h,b.gap,b.bg);
  assert.equal(measureBoxes(b)[3].net,74880);
});

function sample(bright=false,bits=8){
  const w=80,h=30,raw=bits===8?new Uint8Array(w*h):new Uint16Array(w*h);
  const base=bits===8?130:32000;
  raw.fill(base);
  for(let i=0;i<4;i++)for(let y=15-i*2;y<21-i*2;y++)
    raw.fill(base+(bright?1:-1)*20*(i+1),y*w+i*20+3,y*w+i*20+17);
  const b={raw,w,h,bits,roi:{x:0,y:0,w,h}};
  return Object.assign(b,findBoxes(b,4,bright));
}
for(const bits of [8,16])for(const bright of [true,false]){
  test('sloped equal boxes '+bits+' bit bright='+bright,()=>{
    const b=sample(bright,bits);
    assert.deepEqual(b.boxes.map(q=>q.y),[14,12,10,8]);
    assert.equal(new Set(b.boxes.map(q=>q.w*q.h)).size,1);
    assert.deepEqual(measureBoxes(b).map(r=>r.net),[1680,3360,5040,6720]);
  });
}
test('excluded gap, mean of both external backgrounds, no clipping',()=>{
  const b={w:2,h:6,raw:Uint8Array.from([120,120,0,0,100,140,120,160,0,0,100,100]),
    bits:8,gap:1,bg:1,boxes:[{x:0,y:2,w:2,h:2}],bright:false};
  const r=measureBoxes(b)[0];
  assert.equal(r.background,110);assert.equal(r.net,-80);
});
test('invalid pixels or edges invalidate only affected lanes',()=>{
  const b=sample();b.boxes[0].y=0;
  b.valid=new Uint8Array(b.w*b.h).fill(1);
  b.valid[(b.boxes[1].y-b.gap-b.bg)*b.w+b.boxes[1].x]=0;
  assert.deepEqual(measureBoxes(b).map(r=>r.net),[null,null,5040,6720]);
});
test('overlap blocks both adjacent lanes',()=>{
  const b=sample();b.boxes[1].x-=3;
  assert.deepEqual(measureBoxes(b).map(r=>r.net),[null,null,5040,6720]);
});
test('shift search area vertically without changing results',()=>{
  const b=sample();const expected=measureBoxes(b).map(r=>r.net);
  for(let y=0;y<=3;y++){
    b.roi={x:0,y,w:80,h:27};
    Object.assign(b,findBoxes(b,4,false));
    assert.deepEqual(measureBoxes(b).map(r=>r.net),expected);
  }
});
test('check endpoint counts for both polarities',()=>{
  for(const bright of [true,false]){
    const b=sample(bright);b.raw[16*80+5]=bright?255:0;
    assert.equal(measureBoxes(b)[0].limit,1);
  }
});
function tight(starts){
  const w=158,h=28,raw=new Uint8Array(w*h).fill(200);
  starts.forEach((top,i)=>{
    for(let y=top;y<top+12;y++)raw.fill(60,y*w+40*i+8,y*w+40*i+30);
  });
  const b={w,h,raw,bits:8,roi:{x:0,y:0,w,h}};
  return Object.assign(b,findBoxes(b,4,false));
}
test('158x28 fits 3 low bands and an upper band with identical sampling',()=>{
  const b=tight([14,13,14,9]);
  assert.equal(b.bg,1);assert.equal(b.gap,1);
  assert.ok(b.boxes.every(q=>q.h===12&&q.w===35));
  assert.deepEqual(measureBoxes(b).map(r=>r.net),Array(4).fill(36960));
  assert.match(b.adaptation,/17 → 12/);
});
test('preserve two rows when possible including top edge',()=>{
  const b=tight([3,13,12,10]);
  assert.equal(b.bg,2);
  assert.deepEqual(measureBoxes(b).map(r=>r.net),Array(4).fill(36960));
});
test('do not borrow background from a band flush with the edge',()=>{
  const b=tight([16,13,14,9]);
  assert.deepEqual(measureBoxes(b).map(r=>r.net),[null,36960,36960,36960]);
});
