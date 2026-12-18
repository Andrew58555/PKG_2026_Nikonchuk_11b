import {rad,mv,sub,cross,norm,dot} from './math.js';

// Mulberry32: the same seed produces the same contours.
export function random(seed) {
  let a=seed>>>0;
  return ()=>{a=(a+0x6D2B79F5)>>>0;let t=Math.imul(a^(a>>>15),a|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
}

export function parameters(seed) {
  const r=random(seed), between=(a,b)=>a+(b-a)*r();
  const N=5+Math.floor(r()*4), M=3+Math.floor(r()*4), Rout=100, Rin=between(55,75);
  const requestedRadius=between(18,Math.min(28,.55*Rin)), offset=between(6,12), dir=between(0,2*Math.PI);
  const H=between(40,80), twist=between(15,45), taper=between(.75,.95), phase=between(0,2*Math.PI);
  // Radius of the circle in the kernel of the narrowest outer contour.
  // Keeping the entire bore inside that circle makes both caps triangulable
  // and prevents the fixed bore from cutting through the tapered outer wall.
  const a=Math.PI/N;
  const kernel=taper*Rout*Rin*Math.sin(a)/Math.hypot(Rout-Rin*Math.cos(a),Rin*Math.sin(a));
  const rhole=Math.min(requestedRadius,kernel-offset-2);
  return {N,M,Rout,Rin,rhole,requestedRadius,dx:offset*Math.cos(dir),dy:offset*Math.sin(dir),H,twist,taper,phase};
}

const area2=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
// Angular sweep around the hole center. Both boundaries are CCW. The entire
// inner polygon is in the kernel of the outer star. Each event consumes one
// edge and uses existing indices, so the cap has exactly O+M triangles.
export function capTriangles(outer,hole,center) {
  const K=outer.length+hole.length;
  const angle=p=>(Math.atan2(p[1]-center[1],p[0]-center[0])+2*Math.PI)%(2*Math.PI);
  const events=[...outer.map((p,i)=>({a:angle(p),i,outer:true})),...hole.map((p,i)=>({a:angle(p),i:i+outer.length,outer:false}))].sort((a,b)=>a.a-b.a||Number(b.outer)-Number(a.outer));
  let o=events.filter(e=>e.outer).at(-1).i,h=events.filter(e=>!e.outer).at(-1).i;
  const tris=[],pts=[...outer,...hole];
  for(const e of events){const t=[o,e.i,h];if(area2(...t.map(i=>pts[i]))<=1e-9)throw Error('Не удалось триангулировать крышку');tris.push(t);if(e.outer)o=e.i;else h=e.i;}
  if(tris.length!==K)throw Error('Некорректная крышка');
  return tris;
}

export function twistPoint(p,xy,t) {
  const a=rad(p.twist*t),s=1+(p.taper-1)*t,c=Math.cos(a),d=Math.sin(a),[x,y]=xy;
  return [s*(c*x-d*y),s*(d*x+c*y)];
}

function topology(triangles) {
  const map=new Map();
  for(const t of triangles)for(let i=0;i<3;i++){
    const a=t[i],b=t[(i+1)%3],key=a<b?`${a},${b}`:`${b},${a}`;
    const e=map.get(key)||{pair:a<b?[a,b]:[b,a],count:0,balance:0};
    e.count++;e.balance+=a<b?1:-1;map.set(key,e);
  }
  return {edges:[...map.values()].map(e=>e.pair),closed:[...map.values()].every(e=>e.count===2&&e.balance===0)};
}

// Split each original edge into equal, indexed segments without changing the
// contour itself. Refining across the edge as well as along Z avoids long
// skinny triangles with very different flat normals on a twisted strip.
function subdivide(contour,parts){
  return contour.flatMap((a,i)=>{const b=contour[(i+1)%contour.length];return Array.from({length:parts},(_,j)=>[a[0]+(b[0]-a[0])*j/parts,a[1]+(b[1]-a[1])*j/parts]);});
}
export function generate(seed,layers=24,boreMode='straight',edgeParts=4) {
  if(!Number.isSafeInteger(seed)||!Number.isInteger(layers)||layers<1||layers>128||!Number.isInteger(edgeParts)||edgeParts<1||edgeParts>8||!['straight','twisted'].includes(boreMode))throw Error('Некорректные параметры');
  const p=parameters(seed);
  const outer=Array.from({length:2*p.N},(_,i)=>{const a=i*Math.PI/p.N,r=i%2?p.Rin:p.Rout;return [r*Math.cos(a),r*Math.sin(a)];});
  const hole=Array.from({length:p.M},(_,i)=>{const a=p.phase+i*2*Math.PI/p.M;return [p.dx+p.rhole*Math.cos(a),p.dy+p.rhole*Math.sin(a)];});
  const ringOuter=subdivide(outer,edgeParts),ringHole=boreMode==='straight'?hole:subdivide(hole,edgeParts),O=ringOuter.length,K=O+ringHole.length;
  const contoursAt=t=>({outer:ringOuter.map(q=>twistPoint(p,q,t)),hole:boreMode==='straight'?ringHole.map(q=>[...q]):ringHole.map(q=>twistPoint(p,q,t))});
  const rear=contoursAt(1);
  const rearCenter=boreMode==='straight'?[p.dx,p.dy]:twistPoint(p,[p.dx,p.dy],1);
  const cap=capTriangles(ringOuter,ringHole,[p.dx,p.dy]);
  // The rear ring is rotated while the straight bore stays fixed. Its cap
  // must be triangulated independently, not copied from the front cap.
  const rearCap=capTriangles(rear.outer,rear.hole,rearCenter);
  const vertices=[],triangles=[],types=[];
  for(let l=0;l<=layers;l++){
    const t=l/layers,section=contoursAt(t);
    for(const [x,y] of [...section.outer,...section.hole])vertices.push([x,y,p.H*t,1]);
  }
  const push=(t,type)=>{triangles.push(t);types.push(type);};
  for(const [a,b,c] of cap)push([c,b,a],'cap');
  for(const [a,b,c] of rearCap)push([a+layers*K,b+layers*K,c+layers*K],'cap');
  let diagonalError=0;
  for(let l=0;l<layers;l++){
    const mid=contoursAt((l+.5)/layers),ideal=[...mid.outer,...mid.hole];
    for(let i=0;i<K;i++){
      const j=i<O?(i+1)%O:O+(i-O+1)%ringHole.length,a=l*K+i,b=l*K+j,c=b+K,d=a+K;
      // Two triangles for every narrow strip; reverse the inner wall winding.
      if(i<O){push([a,b,c],'outer');push([a,c,d],'outer');}
      else{push([a,c,b],'hole');push([a,d,c],'hole');}
      const error=Math.hypot((vertices[a][0]+vertices[c][0]-ideal[i][0]-ideal[j][0])/2,(vertices[a][1]+vertices[c][1]-ideal[i][1]-ideal[j][1])/2);
      diagonalError=Math.max(diagonalError,error);
    }
  }
  return {seed,layers,boreMode,edgeParts,p,outer,hole,ringOuter,ringHole,cap,rear,rearCap,vertices,triangles,types,diagonalError,...topology(triangles)};
}

// A separate, straight polygonal shaft. Its profile is a homothetic copy of
// the actual bore, not a circle approximating it. It extends out both ends.
// It is never included in the gear's V/E/F counts or area checksum.
export function makeShaft(mesh,fit=.94) {
  if(mesh.boreMode!=='straight')throw Error('Вал предназначен для прямого отверстия');
  if(!(fit>0&&fit<1))throw Error('Коэффициент посадки должен быть между 0 и 1');
  const {p,hole}=mesh,M=hole.length;
  const profile=hole.map(([x,y])=>[p.dx+(x-p.dx)*fit,p.dy+(y-p.dy)*fit]);
  const overhang=Math.max(18,p.H*.4),vertices=[],triangles=[],types=[];
  for(const z of [-overhang,p.H+overhang])for(const q of profile)vertices.push([...q,z,1]);
  const push=t=>{triangles.push(t);types.push('shaft');};
  for(let i=1;i<M-1;i++){push([0,i+1,i]);push([M,M+i,M+i+1]);}
  for(let i=0;i<M;i++){const j=(i+1)%M;push([i,j,j+M]);push([i,j+M,i+M]);}
  const apothem=p.rhole*Math.cos(Math.PI/M);
  return {vertices,triangles,types,profile,fit,clearance:apothem*(1-fit),overhang,...topology(triangles)};
}

// Merge only for rendering. Diagnostics continue to use the gear mesh.
export function withShaft(mesh,shaft,zOffset=0) {
  const n=mesh.vertices.length;
  return {vertices:[...mesh.vertices,...shaft.vertices.map(v=>[v[0],v[1],v[2]+zOffset,1])],triangles:[...mesh.triangles,...shaft.triangles.map(t=>t.map(i=>i+n))],types:[...mesh.types,...shaft.types]};
}

export function transformed(mesh,m){return mesh.vertices.map(v=>mv(m,v).slice(0,3));}
export function diagnostics(mesh,v){
  let area=0,volume=0;const center=[0,0,0];
  for(const p of v)for(let k=0;k<3;k++)center[k]+=p[k]/v.length;
  for(const [a,b,c] of mesh.triangles){const n=cross(sub(v[b],v[a]),sub(v[c],v[a]));area+=norm(n)/2;volume+=dot(v[a],cross(v[b],v[c]))/6;}
  return {V:v.length,E:mesh.edges.length,F:mesh.triangles.length,euler:v.length-mesh.edges.length+mesh.triangles.length,center,area,volume,closed:mesh.closed};
}
