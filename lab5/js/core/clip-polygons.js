import {EPS,normalizeRect,polygonRect,intersections,lerpPoint,insideRect,pipEvenOdd,area,cross,sub} from './geometry.js';
/* Topological edge-following variant of polygon clipping (Weiler–Atherton principle).
   Instead of relying on a convex subject polygon, every edge is split at all
   intersections. Boundary pieces are retained only if their left/right sides
   differ under the even-odd fill rule. Closed oriented contours are traced
   through the resulting planar graph. This supports concave contours, holes
   and self-crossings, without rasterization. Complexity O(E^2). */
function uniq(ts){return ts.sort((a,b)=>a-b).filter((t,i,a)=>i===0||t-a[i-1]>EPS);}
const k=p=>`${Math.round(p.x/EPS)},${Math.round(p.y/EPS)}`;
export function clipPolygon(rings,raw,trace=null){
 const rect=normalizeRect(raw),contours=rings.filter(r=>r.length>=3),segs=[];
 const allRings=[...contours,polygonRect(rect)];
 if(trace)Object.assign(trace,{rect,intersections:[],pieces:[],walks:[],pairChecks:0,sharedEndpoints:0});
 for(let j=0;j<allRings.length;j++){const ring=allRings[j],window=j===contours.length;
  for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length];
   if(Math.hypot(a.x-b.x,a.y-b.y)>EPS)segs.push({a,b,ts:[0,1],ring:j,edge:i,len:ring.length,label:window?['W₁ (низ)','W₂ (право)','W₃ (верх)','W₄ (лево)'][i]:`P${j+1}.${i+1} → P${j+1}.${(i+1)%ring.length+1}`});
  }
 }
 if(!segs.length)return [];
 for(let i=0;i<segs.length;i++)for(let j=i+1;j<segs.length;j++){
  const e=segs[i],f=segs[j];if(trace)trace.pairChecks++;
  for(const [t,u] of intersections(e.a,e.b,f.a,f.b)){e.ts.push(t);f.ts.push(u);
   if(trace){
    // Shared endpoints of adjacent edges are already vertices. Still count the
    // actual pair checks, but do not clutter the table with ordinary corners.
    const adjacent=e.ring===f.ring&&((e.edge+1)%e.len===f.edge||(f.edge+1)%e.len===e.edge);
    if(adjacent&&(t<=EPS||t>=1-EPS)&&(u<=EPS||u>=1-EPS)){trace.sharedEndpoints++;continue;}
    const r=sub(e.b,e.a),s=sub(f.b,f.a),q=sub(f.a,e.a),d=cross(r,s),nt=cross(q,s),nu=cross(q,r);
    const parallel=Math.abs(d)<=EPS*Math.hypot(r.x,r.y)*Math.hypot(s.x,s.y);
    trace.intersections.push({a:e.a,b:e.b,c:f.a,d:f.b,first:e.label,second:f.label,r,s,q,den:d,nt,nu,t,u,parallel,point:lerpPoint(e.a,e.b,t)});
   }
  }
 }
 const inShape=p=>insideRect(p.x,p.y,rect)&&pipEvenOdd(p,contours);
 const edges=[],dedup=new Set(),out=new Map();
 for(const seg of segs){const ts=uniq(seg.ts);for(let i=0;i<ts.length-1;i++){
  const a=lerpPoint(seg.a,seg.b,ts[i]),b=lerpPoint(seg.a,seg.b,ts[i+1]);const len=Math.hypot(b.x-a.x,b.y-a.y);if(len<=EPS)continue;
  const nx=-(b.y-a.y)/len,ny=(b.x-a.x)/len,m={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  const delta=Math.min(len/10,Math.max(2e-5,Math.min(rect.xmax-rect.xmin,rect.ymax-rect.ymin)*1e-5));
  const lp={x:m.x+nx*delta,y:m.y+ny*delta},rp={x:m.x-nx*delta,y:m.y-ny*delta};
  const left=inShape(lp),right=inShape(rp);
  const record=trace?{edge:seg.label,t0:ts[i],t1:ts[i+1],a,b,lp,rp,left,right,kept:false,reason:'Обе стороны одинаковы'}:null;
  if(record)trace.pieces.push(record);
  if(left===right)continue;
  const u=left?a:b,v=left?b:a,ak=k(u),bk=k(v),id=`${ak}|${bk}`;
  if(dedup.has(id)){if(record)record.reason='Дублирующее ребро';continue;}dedup.add(id);
  if(record){record.kept=true;record.reason=left?'Прямое направление':'Обратное направление';record.from=u;record.to=v;}
  const e={a:u,b:v,ak,bk,angle:Math.atan2(v.y-u.y,v.x-u.x),used:false};
  edges.push(e);if(!out.has(ak))out.set(ak,[]);out.get(ak).push(e);
 }}
 const contoursOut=[];
 for(const edge of edges){if(edge.used)continue;let cur=edge,loop=[],ok=false;
  for(let step=0;step<edges.length+1;step++){
   if(cur.used){ok=cur===edge;break;}
   cur.used=true;loop.push(cur.a);
   const next=out.get(cur.bk)||[];
   if(cur.bk===edge.ak){ok=true;break;}
   const rev=cur.angle+Math.PI;
   // walk the face on the left; select first clockwise outgoing edge from reverse
   const sorted=next.filter(e=>!e.used).map(e=>({e,turn:((rev-e.angle)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)})).sort((a,b)=>a.turn-b.turn);
   if(!sorted.length)break;cur=sorted[0].e;
  }
  const accepted=ok&&loop.length>=3&&Math.abs(area(loop))>EPS;
  if(trace)trace.walks.push({loop,closed:ok,accepted});
  if(accepted)contoursOut.push(loop);
 }
 return contoursOut;
}
