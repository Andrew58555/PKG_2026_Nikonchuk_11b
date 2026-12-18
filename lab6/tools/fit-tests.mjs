import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {performance} from 'node:perf_hooks';
import {generate,makeShaft,withShaft,transformed,diagnostics} from '../js/mesh.js';
import {identity,scaling,sub,cross,norm,dot,rad,mv,translation,mul,rotation,aroundAxis} from '../js/math.js';
import {Raster,render,makePerspective,makeOrtho,cameraFloor} from '../js/renderer.js';

const out=new URL('./fit-results/',import.meta.url);fs.mkdirSync(out,{recursive:true});
const near=(a,b,e=1e-8)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
const polyArea=p=>Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-a[1]*b[0]},0))/2;
const checkCap=(cap,section)=>near(cap.reduce((s,t)=>s+polyArea(t.map(i=>section[i])),0),polyArea(section.slice(0,section.length-meshHoleCount))-polyArea(section.slice(-meshHoleCount)),1e-7);
let meshHoleCount;
function check(mesh){const {p,vertices,ringOuter:outer,ringHole:hole,rear,cap,rearCap,triangles,edges,layers}=mesh,K=outer.length+hole.length;
  assert.ok(mesh.closed);assert.equal(vertices.length-edges.length+triangles.length,0);assert.equal(new Set(vertices.map(v=>v.join(','))).size,vertices.length);
  assert.equal(vertices.length,K*(layers+1));assert.equal(triangles.length,2*K*(layers+1));assert.equal(edges.length,3*K*(layers+1));
  meshHoleCount=hole.length;checkCap(cap,[...outer,...hole]);checkCap(rearCap,[...rear.outer,...rear.hole]);
  for(const [a,b,c] of triangles)assert.ok(norm(cross(sub(vertices[b].slice(0,3),vertices[a].slice(0,3)),sub(vertices[c].slice(0,3),vertices[a].slice(0,3))))>1e-8);
  if(mesh.boreMode==='straight')for(let l=0;l<=layers;l++)for(let i=0;i<hole.length;i++){
    const v=vertices[l*K+outer.length+i];assert.equal(v[0],hole[i][0]);assert.equal(v[1],hole[i][1]);
  }
}
const dist2=(a,b,c)=>{const x=b[0]-a[0],y=b[1]-a[1],t=Math.max(0,Math.min(1,((c[0]-a[0])*x+(c[1]-a[1])*y)/(x*x+y*y||1)));return Math.hypot(a[0]+x*t-c[0],a[1]+y*t-c[1]);};
const orient=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function distTri(a,b,c,p){const x=orient(a,b,p),y=orient(b,c,p),z=orient(c,a,p);if((x>1e-9&&y>1e-9&&z>1e-9)||(x< -1e-9&&y< -1e-9&&z< -1e-9))return 0;return Math.min(dist2(a,b,p),dist2(b,c,p),dist2(c,a,p));}
function gap(mesh){const {p,vertices,types,triangles}=mesh;let min=Infinity;for(let i=0;i<triangles.length;i++)if(types[i]==='outer'){const [a,b,c]=triangles[i].map(j=>vertices[j]);min=Math.min(min,distTri(a,b,c,[p.dx,p.dy])-p.rhole);}return min;}
let minGap=Infinity,minShaft=Infinity;
// Coarse topology and cap coverage for 20,000 seeds in both modes.
for(let seed=-1000;seed<19000;seed++)for(const mode of ['straight','twisted'])check(generate(seed,1,mode,1));
// Actual UI default mesh: complete triangles + constant bore + shaft clearance.
for(let seed=-32;seed<480;seed++){
  const mesh=generate(seed);check(mesh);const shaft=makeShaft(mesh);assert.ok(shaft.closed&&shaft.clearance>0);
  for(let i=0;i<mesh.hole.length;i++)for(const p of shaft.profile){const a=mesh.hole[i],b=mesh.hole[(i+1)%mesh.hole.length];const distance=orient(a,b,p)/Math.hypot(b[0]-a[0],b[1]-a[1]);assert.ok(distance>=shaft.clearance-1e-8);minShaft=Math.min(minShaft,distance);}
  const separation=gap(mesh);assert.ok(separation>0,`outer wall intersects bore: ${seed}`);minGap=Math.min(minGap,separation);
}
const seed=11,mesh=generate(seed),old=generate(seed,1,'twisted',1),shaft=makeShaft(mesh),scene=withShaft(mesh,shaft),v=transformed(mesh,identity()),sv=transformed(scene,identity());
const diag=diagnostics(mesh,v),oldDiag=diagnostics(old,transformed(old,identity()));
assert.ok(diag.volume>0);assert.equal(diag.euler,0);
for(const m of [translation(40,0,0),rotation([0,0,1],Math.PI/2),aroundAxis([30,15,0],[30,15,100],Math.PI/2),scaling(-1,1,1)])near(diagnostics(mesh,transformed(mesh,m)).area,diag.area,1e-7);
near(diagnostics(mesh,transformed(mesh,scaling(2,2,2))).area,diag.area*4,1e-6);
const w=640,h=440,cam={target:[0,0,mesh.p.H/2],yaw:rad(-55),pitch:rad(38),distance:315,fov:45};
function image(name,mm,vv,camera,opts={}){const r=new Raster(w,h);const view=makePerspective(w,h,camera);render(r,mm,vv,view,opts);fs.writeFileSync(new URL(name+'.rgba',out),r.pixels);return r;}
const base=image('gear',mesh,v,cam),reverse=image('reverse',mesh,v,cam,{reverse:true});assert.deepEqual(base.pixels,reverse.pixels);
for(const shift of [-mesh.p.H-shaft.overhang-5,0,mesh.p.H+shaft.overhang+5]){const shifted=withShaft(mesh,shaft,shift);assert.deepEqual(shifted.vertices.slice(0,mesh.vertices.length),mesh.vertices);for(let i=0;i<shaft.vertices.length;i++){const q=shifted.vertices[mesh.vertices.length+i];near(q[0],shaft.vertices[i][0]);near(q[1],shaft.vertices[i][1]);near(q[2],shaft.vertices[i][2]+shift);}}
const withshaft=image('shaft',scene,sv,{...cam,distance:320});
assert.ok(withshaft.owner.some(id=>id>=mesh.triangles.length));
const no=image('no-depth',mesh,v,cam,{depth:false}),norev=image('no-depth-reverse',mesh,v,cam,{depth:false,reverse:true});let orderDiff=0;for(let i=0;i<w*h;i++)if(no.owner[i]!==norev.owner[i])orderDiff++;
assert.ok(orderDiff>0);
const along={target:[mesh.p.dx,mesh.p.dy,mesh.p.H/2],yaw:0,pitch:Math.PI/2,distance:100,fov:45};const bore=image('bore',mesh,v,along);assert.equal(bore.owner[Math.floor(h/2)*w+Math.floor(w/2)],-1);const shaftBore=image('bore-shaft',scene,sv,along);assert.ok(shaftBore.owner[Math.floor(h/2)*w+Math.floor(w/2)]>=mesh.triangles.length);
assert.equal(cameraFloor(mesh,v,along),4);assert.ok(cameraFloor(scene,sv,along)>mesh.p.H/2);const side={...cam,target:[0,0,mesh.p.H/2],yaw:0,pitch:0};assert.ok(cameraFloor(mesh,v,side)>60);
const mirror=scaling(-1,1,1);const extracted=withShaft(mesh,shaft,mesh.p.H+shaft.overhang+5);image('extracted',extracted,transformed(extracted,identity()),{...cam,target:[0,0,mesh.p.H*.9],distance:380});
image('mirror',scene,transformed(scene,mirror),cam,{mirrored:true});
image('old-close',old,transformed(old,identity()),{...cam,distance:160});image('new-close',mesh,v,{...cam,distance:160});
const bench=[];
for(const [layers,parts] of [[1,1],[24,1],[24,2],[24,4],[48,4],[96,4]]){
 const m=generate(11,layers,'straight',parts),vv=transformed(m,identity()),r=new Raster(w,h);
 const draw=i=>render(r,m,vv,makePerspective(w,h,{...cam,yaw:cam.yaw+i*.02}));for(let i=0;i<10;i++)draw(i);
 const times=[];for(let i=0;i<25;i++){const t=performance.now();draw(i);times.push(performance.now()-t)}times.sort((a,b)=>a-b);
 bench.push({layers,parts,V:m.vertices.length,F:m.triangles.length,error:m.diagonalError,ms:times[12]});
}
const result={layers:mesh.layers,parts:mesh.edgeParts,node:process.version,cpu:os.cpus()[0].model,w,h,seed,p:mesh.p,diag,oldDiag,oldError:old.diagonalError,error:mesh.diagonalError,shaftGap:shaft.clearance,minGap,minShaft,depthOrderDiff:0,noDepthOrderDiff:orderDiff,bench,baseHole:mesh.hole};
fs.writeFileSync(new URL('summary.json',out),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
