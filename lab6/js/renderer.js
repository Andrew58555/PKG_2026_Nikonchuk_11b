import {add,sub,scale,dot,cross,unit,norm,mv,mul,lookAt,perspective,rad,bounds} from './math.js';
const planes=[v=>v[3]+v[0],v=>v[3]-v[0],v=>v[3]+v[1],v=>v[3]-v[1],v=>v[3]+v[2],v=>v[3]-v[2]];
// Sutherland-Hodgman clipping in homogeneous coordinates, before dividing by w.
export function clipPolygon(poly){for(const f of planes){if(!poly.length)break;const out=[];let a=poly.at(-1),da=f(a);for(const b of poly){const db=f(b);if((da>=0)!==(db>=0)){const t=da/(da-db);out.push(a.map((x,i)=>x+(b[i]-x)*t))}if(db>=0)out.push(b);a=b;da=db}poly=out}return poly}
export function clipLine(a,b){let lo=0,hi=1;for(const f of planes){const d=f(a),e=f(b);if(d<0&&e<0)return null;if(d<0||e<0){const t=d/(d-e);if(d<0)lo=Math.max(lo,t);else hi=Math.min(hi,t)}}return lo>hi?null:[lo,hi].map(t=>a.map((x,i)=>x+(b[i]-x)*t))}
export const screen=(v,w,h)=>[(v[0]/v[3]+1)*w/2,(1-v[1]/v[3])*h/2,v[2]/v[3]];
const edge=(a,b,x,y)=>(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]);
export class Raster {
 constructor(w,h){this.w=w;this.h=h;this.pixels=new Uint8ClampedArray(w*h*4);this.depth=new Float64Array(w*h);this.owner=new Int32Array(w*h);this.clear()}
 clear(){this.pixels.fill(0);this.depth.fill(Infinity);this.owner.fill(-1)}
 triangle(a,b,c,color,id,useDepth=true){let area=edge(a,b,c[0],c[1]);if(Math.abs(area)<1e-10)return;if(area<0){[b,c]=[c,b];area=-area}const w=this.w,h=this.h;
  const x0=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0])-.5)),x1=Math.min(w-1,Math.floor(Math.max(a[0],b[0],c[0])-.5)),y0=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1])-.5)),y1=Math.min(h-1,Math.floor(Math.max(a[1],b[1],c[1])-.5));if(x0>x1||y0>y1)return;
  const dx0=b[1]-c[1],dx1=c[1]-a[1],dx2=a[1]-b[1],inv=1/area,z0=a[2]*inv,z1=b[2]*inv,z2=c[2]*inv;
  for(let y=y0;y<=y1;y++){let e0=edge(b,c,x0+.5,y+.5),e1=edge(c,a,x0+.5,y+.5),e2=edge(a,b,x0+.5,y+.5),i=y*w+x0;for(let x=x0;x<=x1;x++,i++,e0+=dx0,e1+=dx1,e2+=dx2){if(e0>=-1e-8&&e1>=-1e-8&&e2>=-1e-8){const z=e0*z0+e1*z1+e2*z2;if(!useDepth||z<this.depth[i]-1e-10||(Math.abs(z-this.depth[i])<=1e-10&&(this.owner[i]<0||id<this.owner[i]))){this.depth[i]=z;this.owner[i]=id;const k=4*i;this.pixels[k]=color[0];this.pixels[k+1]=color[1];this.pixels[k+2]=color[2];this.pixels[k+3]=255}}}}
 }
}
export function makePerspective(w,h,camera){const {target,yaw,pitch,distance,fov}=camera;const eye=add(target,[distance*Math.cos(pitch)*Math.cos(yaw),distance*Math.cos(pitch)*Math.sin(yaw),distance*Math.sin(pitch)]);const forward=unit(sub(target,eye)),up=Math.abs(forward[2])>.9999?[0,1,0]:[0,0,1];const V=lookAt(eye,target,up),P=perspective(rad(fov),w/h,Math.max(.05,Math.min(2,distance*.005)),Math.max(10000,distance*8));const pv=mul(P,V);return {eye,project:p=>mv(pv,[...p,1]),perspective:true,V,P}}
export function makeOrtho(w,h,v,axes){const [i,j,k]=axes,box=bounds([...v,[0,0,0]]);const rangeX=Math.max(1,box.hi[i]-box.lo[i]),rangeY=Math.max(1,box.hi[j]-box.lo[j]),s=Math.min((w-44)/rangeX,(h-44)/rangeY),cx=box.center[i],cy=box.center[j],cz=box.center[k],rangeZ=Math.max(1,box.hi[k]-box.lo[k])+2;const view=[0,0,0];view[k]=k===2?-1:1;return {perspective:false,view,s,cx,cy,i,j,k,project:p=>[(p[i]-cx)*s*2/w,(p[j]-cy)*s*2/h,-2*view[k]*(p[k]-cz)/rangeZ,1]}}
export function render(r,mesh,v,view,options={}){r.clear();const {cull=true,depth=true,light=[-150,-100,250],lightMode='directional',shading=true,mirrored=false,reverse=false,wire=false}=options;const p=v.map(view.project),mask=p.map(q=>{let code=0;for(let i=0;i<planes.length;i++)if(planes[i](q)<0)code|=1<<i;return code;}),lightDirection=unit(light);let drawn=0,culled=0,clipped=0;const visible=[];for(let step=0;step<mesh.triangles.length;step++){const id=reverse?mesh.triangles.length-1-step:step,[a,b,c]=mesh.triangles[id];const A=v[a],B=v[b],C=v[c];let n=unit(cross(sub(B,A),sub(C,A)));if(mirrored)n=scale(n,-1);if(norm(n)<1e-10)continue;const center=scale(add(add(A,B),C),1/3),toward=view.perspective?sub(view.eye,center):view.view;if(cull&&dot(n,toward)<=1e-10){culled++;continue}if(mask[a]&mask[b]&mask[c]){clipped++;continue}const poly=(mask[a]|mask[b]|mask[c])?clipPolygon([p[a],p[b],p[c]]):[p[a],p[b],p[c]];if(poly.length<3){clipped++;continue}const q=poly.map(t=>screen(t,r.w,r.h));const lambert=Math.max(0,dot(n,lightMode==='point'?unit(sub(light,center)):lightDirection));const brightness=shading?.19+.81*lambert:.8;const base=mesh.types[id]==='shaft'?[164,171,181]:mesh.types[id]==='hole'?[199,144,83]:mesh.types[id]==='cap'?[79,169,163]:[60,132,148];const color=base.map(x=>Math.round(x*brightness));if(!wire)for(let i=1;i<q.length-1;i++)r.triangle(q[0],q[i],q[i+1],color,id,depth);if(wire)visible.push(q);drawn++;}return {drawn,culled,clipped,visible}}

// Distance of the outermost mesh intersection along the camera ray.
// Prevent the observer from entering the solid during close inspection.
export function cameraFloor(mesh,v,camera){
  const {target,yaw,pitch}=camera,dir=[Math.cos(pitch)*Math.cos(yaw),Math.cos(pitch)*Math.sin(yaw),Math.sin(pitch)];
  let farthest=0;
  for(const [ia,ib,ic] of mesh.triangles){
    const a=v[ia],e1=sub(v[ib],a),e2=sub(v[ic],a),h=cross(dir,e2),d=dot(e1,h);
    if(Math.abs(d)<1e-10)continue;
    const inv=1/d,s=sub(target,a),u=inv*dot(s,h);if(u< -1e-9||u>1+1e-9)continue;
    const q=cross(s,e1),b=inv*dot(dir,q);if(b< -1e-9||u+b>1+1e-9)continue;
    farthest=Math.max(farthest,inv*dot(e2,q));
  }
  return Math.max(4,farthest+Math.max(1,farthest*.015));
}
