import {rad,mv,sub,cross,norm,dot} from './math.js';
// Mulberry32, fixed sequence for every unsigned 32-bit seed.
export function random(seed){let a=seed>>>0;return ()=>{a=(a+0x6D2B79F5)>>>0;let t=Math.imul(a^(a>>>15),a|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296}}
export function parameters(seed){const r=random(seed),between=(a,b)=>a+(b-a)*r();const N=5+Math.floor(r()*4),M=3+Math.floor(r()*4),Rout=100,Rin=between(55,75),rhole=between(18,Math.min(28,.55*Rin)),offset=between(6,12),dir=between(0,2*Math.PI);return {N,M,Rout,Rin,rhole,dx:offset*Math.cos(dir),dy:offset*Math.sin(dir),H:between(40,80),twist:between(15,45),taper:between(.75,.95),phase:between(0,2*Math.PI)}}
const area2=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
// Angular sweep around the hole center. Both contours are CCW and the center
// is in the kernel of the outer star. Every event advances one contour edge.
// Each triangle consumes exactly one boundary edge; no artificial vertices.
export function capTriangles(outer,hole,center){const K=outer.length+hole.length;
 const angle=p=>(Math.atan2(p[1]-center[1],p[0]-center[0])+2*Math.PI)%(2*Math.PI);
 const events=[...outer.map((p,i)=>({a:angle(p),i,outer:true})),...hole.map((p,i)=>({a:angle(p),i:i+outer.length,outer:false}))].sort((a,b)=>a.a-b.a||Number(b.outer)-Number(a.outer));
 let o=events.filter(e=>e.outer).at(-1).i,h=events.filter(e=>!e.outer).at(-1).i;const tris=[],pts=[...outer,...hole];
 for(const e of events){const t=[o,e.i,h];if(area2(...t.map(i=>pts[i]))<=1e-9)throw Error('Не удалось триангулировать крышку');tris.push(t);if(e.outer)o=e.i;else h=e.i;}
 if(tris.length!==K)throw Error('Некорректная крышка');return tris;
}
export function generate(seed,layers=1){if(!Number.isSafeInteger(seed)||!Number.isInteger(layers)||layers<1||layers>128)throw Error('Некорректные параметры');const p=parameters(seed);const O=2*p.N,K=O+p.M;
 const outer=Array.from({length:O},(_,i)=>{const a=i*Math.PI/p.N,r=i%2?p.Rin:p.Rout;return [r*Math.cos(a),r*Math.sin(a)]});
 const hole=Array.from({length:p.M},(_,i)=>{const a=p.phase+i*2*Math.PI/p.M;return [p.dx+p.rhole*Math.cos(a),p.dy+p.rhole*Math.sin(a)]});
 const cap=capTriangles(outer,hole,[p.dx,p.dy]),vertices=[],triangles=[],types=[];
 for(let l=0;l<=layers;l++){const t=l/layers,a=rad(p.twist*t),s=1+(p.taper-1)*t,c=Math.cos(a),d=Math.sin(a);for(const [x,y] of [...outer,...hole])vertices.push([s*(c*x-d*y),s*(d*x+c*y),p.H*t,1]);}
 const push=(t,type)=>{triangles.push(t);types.push(type)};
 for(const [a,b,c] of cap){push([c,b,a],'cap');push([a+layers*K,b+layers*K,c+layers*K],'cap')}
 for(let l=0;l<layers;l++)for(let i=0;i<K;i++){const j=i<O?(i+1)%O:O+(i-O+1)%p.M,a=l*K+i,b=l*K+j,c=b+K,d=a+K;if(i<O){push([a,b,c],'outer');push([a,c,d],'outer')}else{push([a,c,b],'hole');push([a,d,c],'hole')}}
 const map=new Map();for(const t of triangles)for(let i=0;i<3;i++){const a=t[i],b=t[(i+1)%3],key=a<b?`${a},${b}`:`${b},${a}`;const e=map.get(key)||{pair:a<b?[a,b]:[b,a],count:0,balance:0};e.count++;e.balance+=a<b?1:-1;map.set(key,e)}
 const edges=[...map.values()].map(e=>e.pair);return {seed,layers,p,outer,hole,cap,vertices,triangles,types,edges,closed:[...map.values()].every(e=>e.count===2&&e.balance===0)};
}
export function transformed(mesh,m){return mesh.vertices.map(v=>mv(m,v).slice(0,3))}
export function diagnostics(mesh,v){let area=0,volume=0;const center=[0,0,0];for(const p of v)for(let k=0;k<3;k++)center[k]+=p[k]/v.length;for(const [a,b,c] of mesh.triangles){const n=cross(sub(v[b],v[a]),sub(v[c],v[a]));area+=norm(n)/2;volume+=dot(v[a],cross(v[b],v[c]))/6;}return {V:v.length,E:mesh.edges.length,F:mesh.triangles.length,euler:v.length-mesh.edges.length+mesh.triangles.length,center,area,volume,closed:mesh.closed}}
