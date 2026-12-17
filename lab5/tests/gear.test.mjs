import assert from 'node:assert/strict';
import {gearOuter,gearHole,gearSection} from '../js/core/gear-example.js';
import {clipPolygon} from '../js/core/clip-polygons.js';
import {area,insideRect,EPS} from '../js/core/geometry.js';
import {originalContours,polygonCalculations} from '../js/ui/polygon-calculations.js';
import {cohenSutherland,liangBarsky,midpointClip,cyrusBeck} from '../js/core/clip-lines.js';
const parse=s=>s.split('\n\n').map(r=>r.split('\n').map(line=>{const [x,y]=line.split(' ').map(Number);return {x,y}}));
const sum=rs=>rs.reduce((t,r)=>t+area(r),0);
const eq=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<=tol,`${a} != ${b}`);
const outer=parse(gearOuter)[0],hole=parse(gearHole)[0],gear=parse(gearSection);
const hArea=Math.abs(area(hole)),gArea=Math.abs(area(outer))-hArea;
assert.equal(outer.length,14);assert.equal(hole.length,5);
eq(sum(originalContours([hole])),hArea);eq(sum(originalContours(gear)),gArea);
// Independent Sutherland–Hodgman reference for the convex hole.
function referenceClip(ring,rect){
 let out=ring;
 for(const [axis,value,sign] of [['x',rect.xmin,1],['x',rect.xmax,-1],['y',rect.ymin,1],['y',rect.ymax,-1]]){
  const input=out;out=[];if(!input.length)break;
  let a=input.at(-1),ain=sign*(a[axis]-value)>=0;
  for(const b of input){const bin=sign*(b[axis]-value)>=0;
   if(ain!==bin){const t=(value-a[axis])/(b[axis]-a[axis]);out.push({x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)});}
   if(bin)out.push(b);a=b;ain=bin;
  }
 }return out;
}
const windows={whole:[-110,-110,110,110],cut:[-40,-30,-10,30],around:[-40,-30,20,30],inside:[-15,-5,-5,5],split:[-15,-110,-5,110],outside:[120,120,150,150]};
const expectedGear=[2,1,2,0,2,0];
const expectedHole=[1,1,1,1,1,0];
for(const [idx,[name,coords]] of Object.entries(windows).entries()){
 const [xmin,ymin,xmax,ymax]=coords,r={xmin,ymin,xmax,ymax};
 const ht={},gt={};
 const hc=clipPolygon([hole],r,ht),gc=clipPolygon(gear,r,gt);
 assert.equal(hc.length,expectedHole[idx]);assert.equal(gc.length,expectedGear[idx]);eq(sum(hc),Math.abs(area(referenceClip(hole,r))));
 // The signed area of S-H's path for the subject minus the convex hole
 // gives the same area even if a bridge along the window connects pieces.
 eq(sum(gc),Math.abs(area(referenceClip(outer,r)))-Math.abs(area(referenceClip(hole,r))));
 for(const [input,clips,tr] of [[[hole],hc,ht],[gear,gc,gt]]){
  assert.deepEqual(clips,clipPolygon(input,r));
  assert.deepEqual(clips,tr.walks.filter(w=>w.accepted).map(w=>w.loop));
  for(const hit of tr.intersections){
   eq(hit.point.x,hit.a.x+hit.t*(hit.b.x-hit.a.x));eq(hit.point.y,hit.a.y+hit.t*(hit.b.y-hit.a.y));
   eq(hit.point.x,hit.c.x+hit.u*(hit.d.x-hit.c.x));eq(hit.point.y,hit.c.y+hit.u*(hit.d.y-hit.c.y));
  }
  for(const ring of clips)for(const p of ring)assert.ok(insideRect(p.x,p.y,r));
  const html=polygonCalculations(input,clips,tr,originalContours(input));
  assert.ok(html.includes('Исходные координаты')&&html.includes('Расчёт площади'));
  assert.equal(html.includes('Результат пуст:'),clips.length===0);
 }
 console.log('OK',name,`hole=${sum(hc).toFixed(6)}, gear=${sum(gc).toFixed(6)}, contours=${gc.length}`);
}
for(const fn of [cohenSutherland,liangBarsky,midpointClip]){
 const r={xmin:-3,ymin:-3,xmax:3,ymax:3},a=fn(-8,0,8,0,r),b=fn(-8,0,8,0,r,true);
 assert.deepEqual(a.segment,b.segment);assert.ok(b.steps.length>0);
}
const square=[{x:-3,y:-3},{x:3,y:-3},{x:3,y:3},{x:-3,y:3}];
assert.ok(cyrusBeck(-8,0,8,0,square,true).steps.length>0);
console.log('ALL GEAR AND TRACE CHECKS PASS');
