// Row-major matrices; column vectors. A * B applies B first.
export const add=(a,b)=>a.map((x,i)=>x+b[i]);
export const sub=(a,b)=>a.map((x,i)=>x-b[i]);
export const scale=(a,k)=>a.map(x=>x*k);
export const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const norm=a=>Math.hypot(...a);
export function unit(a){const n=norm(a);return n>1e-12?scale(a,1/n):[0,0,0]}
export const rad=d=>d*Math.PI/180;
export const identity=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
export function mul(a,b){const c=Array(16).fill(0);for(let i=0;i<4;i++)for(let j=0;j<4;j++)for(let k=0;k<4;k++)c[4*i+j]+=a[4*i+k]*b[4*k+j];return c}
export function mv(m,v){return [0,1,2,3].map(i=>m[4*i]*v[0]+m[4*i+1]*v[1]+m[4*i+2]*v[2]+m[4*i+3]*v[3])}
export const translation=(x,y,z)=>[1,0,0,x,0,1,0,y,0,0,1,z,0,0,0,1];
export const scaling=(x,y,z)=>[x,0,0,0,0,y,0,0,0,0,z,0,0,0,0,1];
export function rotation(u,theta){const [x,y,z]=unit(u),c=Math.cos(theta),s=Math.sin(theta),t=1-c;return [t*x*x+c,t*x*y-s*z,t*x*z+s*y,0,t*x*y+s*z,t*y*y+c,t*y*z-s*x,0,t*x*z-s*y,t*y*z+s*x,t*z*z+c,0,0,0,0,1]}
export function aroundAxis(p1,p2,theta){const d=sub(p2,p1);if(norm(d)<1e-9)throw Error('Точки оси должны различаться');return mul(translation(...p1),mul(rotation(d,theta),translation(...scale(p1,-1))))}
export const det3=m=>m[0]*(m[5]*m[10]-m[6]*m[9])-m[1]*(m[4]*m[10]-m[6]*m[8])+m[2]*(m[4]*m[9]-m[5]*m[8]);
export function lookAt(eye,target,up=[0,0,1]){const f=unit(sub(target,eye)),r=unit(cross(f,up)),u=cross(r,f);if(norm(r)<1e-9)throw Error('Некорректная камера');return [...r,-dot(r,eye),...u,-dot(u,eye),...scale(f,-1),dot(f,eye),0,0,0,1]}
export function perspective(fov,aspect,near,far){const q=1/Math.tan(fov/2);return [q/aspect,0,0,0,0,q,0,0,0,0,(far+near)/(near-far),2*far*near/(near-far),0,0,-1,0]}
export function bounds(v){const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const p of v)for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],p[i]);hi[i]=Math.max(hi[i],p[i])}return {lo,hi,center:lo.map((x,i)=>(x+hi[i])/2)}}
