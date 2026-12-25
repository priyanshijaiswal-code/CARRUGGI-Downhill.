import * as THREE from './vendor/three.module.js';
// Perspective CPU renderer for browsers without WebGL support. World faces
// are spatially bucketed, clipped against the near plane and depth sorted.
const CUBE=[[-.5,-.5,-.5],[.5,-.5,-.5],[.5,.5,-.5],[-.5,.5,-.5],[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]];
const BOXF=[[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[0,1,5,4],[3,7,6,2]];
const OCT=[[0,1,0],[1,0,0],[0,0,1],[-1,0,0],[0,0,-1],[0,-1,0]];
const OCTF=[[0,2,1],[0,3,2],[0,4,3],[0,1,4],[5,1,2],[5,2,3],[5,3,4],[5,4,1]];
const texturePatterns=new WeakMap();
const tmp=new THREE.Matrix4(), vector=new THREE.Vector3(), normal=new THREE.Vector3(), sun=new THREE.Vector3(-.5,.8,.5).normalize();
function hash(x){return ((Math.sin(x*79.221)*23234.329)%1+1)%1;}
function color(mat,shade,noise=0){
 let c=mat.color?mat.color.clone():new THREE.Color('#9f9e90');
 let f=.78+.42*shade+noise;
 c.multiplyScalar(f);
 return c.getStyle(THREE.SRGBColorSpace);
}
function vecs(points,m){return points.map(p=>{vector.set(...p).applyMatrix4(m);return [vector.x,vector.y,vector.z];});}
function norm(a,b,c){
 let ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];return normal.set(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx).normalize();
}
function face(points,mat,sign=false,ds=false){
 let x=0,y=0,z=0;for(let p of points){x+=p[0];y+=p[1];z+=p[2];}let n=points.length;x/=n;y/=n;z/=n;
 let nm=norm(points[0],points[1],points[2]), shade=nm.dot(sun)*.65+.35;
 let col=color(mat,shade,hash(x+z*.07)*.08-.04);
 return {points,x,y,z,nx:nm.x,ny:nm.y,nz:nm.z,col,ds,tex:sign?mat.map?.image:null};
}
function makeBox(m,mat,type='box'){
 const verts=vecs(type==='box'?CUBE:OCT,m),indices=type==='box'?BOXF:OCTF;
 return indices.map(f=>face(f.map(i=>verts[i]),mat));
}
function geomFaces(geo,m,mat,ds=false){
 let arr=geo.attributes.position.array,ind=geo.index?.array,out=[];
 const v=i=>{vector.fromArray(arr,i*3).applyMatrix4(m);return [vector.x,vector.y,vector.z];};
 const uv=geo.attributes.uv?.array;
 if(geo.type==='PlaneGeometry'&&mat.map?.image){
  return [face([v(0),v(2),v(3),v(1)],mat,true,true)];
 }
 let count=ind?ind.length:arr.length/3;
 for(let j=0;j<count;j+=3){let p=[v(ind?ind[j]:j),v(ind?ind[j+1]:j+1),v(ind?ind[j+2]:j+2)];let f=face(p,mat,false,ds);if(geo.type==='BufferGeometry'&&mat.map?.image&&uv){f.pattern=mat.map.image;f.uv=[0,1,2].map(k=>{let i=ind?ind[j+k]:j+k;return [uv[i*2]*f.pattern.width,-uv[i*2+1]*f.pattern.height];});}out.push(f);}return out;
}
export class SoftwareRenderer{
 constructor(canvas){this.domElement=canvas;this.ctx=canvas.getContext('2d',{alpha:false,desynchronized:true});this.ratio=.8;this.buckets=new Map();this.chunkBuckets=new Map();this.dynamic=[];this.prepared=false;this.last=0;this.toneMappingExposure=1;this.isSoftwareRenderer=true;}
 setPixelRatio(r){this.ratio=Math.min(.8,r);}
 setSize(w,h){this.domElement.width=Math.max(1,Math.floor(w*this.ratio));this.domElement.height=Math.max(1,Math.floor(h*this.ratio));}
 // Static districts can be registered and freed while racing. Their
 // world-space faces never accumulate after leaving the active window.
 registerChunk(id,group){
  const bucket=new Map();this.chunkBuckets.set(id,bucket);
  const add=f=>{let key=Math.floor(-f.z/12);if(!bucket.has(key))bucket.set(key,[]);bucket.get(key).push(f);};
  group.updateMatrixWorld(true);
  group.traverse(o=>{
   if(o.isInstancedMesh){
    for(let i=0;i<o.count;i++){
     o.getMatrixAt(i,tmp);let e=tmp.elements;
     let sx=Math.hypot(e[0],e[1],e[2]),sy=Math.hypot(e[4],e[5],e[6]),sz=Math.hypot(e[8],e[9],e[10]);
     if(Math.max(sx,sy,sz)<.13)continue;
     let kind=o.geometry.type==='IcosahedronGeometry'?'oct':'box';
     for(let f of makeBox(tmp,o.material,kind))add(f);
    }
   }else if(o.isMesh&&(o.geometry.type==='BufferGeometry'||o.geometry.type==='PlaneGeometry')){
     for(let f of geomFaces(o.geometry,o.matrixWorld,o.material,true)){f.layer=o.userData.renderLayer==='ground'?0:1;if(f.pattern)f.col='#9f9280';add(f);}
   }
  });
 }
 removeChunk(id){this.chunkBuckets.delete(id);}
 prepare(scene){
  scene.updateMatrixWorld(true);this.dynamic=[];
  scene.traverse(o=>{if(!o.isMesh)return;let p=o.parent;while(p&&!p.userData.rider)p=p.parent;if(p)this.dynamic.push(o);});
  this.prepared=true;
 }
 render(scene,camera){
  let now=performance.now();if(now-this.last<40&&this.prepared)return;this.last=now;
  if(!this.prepared)this.prepare(scene);scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
  const ctx=this.ctx,w=this.domElement.width,h=this.domElement.height,aspect=w/h,fl=h/(2*Math.tan(camera.fov*Math.PI/360));
  let e=camera.matrixWorldInverse.elements,eye=camera.position;
  const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#9bbbd1');sky.addColorStop(.50,'#cddedc');sky.addColorStop(1,'#6395a7');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  // Faint coastal hills beyond the old city.
  ctx.fillStyle='#829a91';ctx.beginPath();ctx.moveTo(0,h*.47);for(let x=0;x<=w+30;x+=30)ctx.lineTo(x,h*.35+Math.sin(x*.005)*h*.065+Math.sin(x*.012+3)*h*.037);ctx.lineTo(w,h*.49);ctx.lineTo(0,h*.49);ctx.closePath();ctx.fill();
  let entries=[],near=.13;
  const view=p=>[e[0]*p[0]+e[4]*p[1]+e[8]*p[2]+e[12],e[1]*p[0]+e[5]*p[1]+e[9]*p[2]+e[13],-(e[2]*p[0]+e[6]*p[1]+e[10]*p[2]+e[14])];
  function collect(f,layer=f.layer??1){
   let dx=f.x-eye.x,dy=f.y-eye.y,dz=f.z-eye.z;
   if(dx*dx+dy*dy+dz*dz>100*100)return;
   if(!f.ds&&(f.nx*-dx+f.ny*-dy+f.nz*-dz)<-.001)return;
   const vc=view([f.x,f.y,f.z]);if(vc[2]<-8||vc[2]>100)return;
   if(vc[2]>10&&Math.abs(vc[0])>vc[2]*aspect*.85+5)return;let projected=f.points.map(view);if(projected.every(p=>p[2]<near))return;
   let clipped=[];
   for(let i=0;i<projected.length;i++){
    let j=(i+1)%projected.length,a=projected[i],b=projected[j],inside=a[2]>=near,out=b[2]>=near;
    let au=f.uv?.[i],bu=f.uv?.[j];
    if(inside)clipped.push({p:a,uv:au});
    if(inside!==out){let t=(near-a[2])/(b[2]-a[2]);clipped.push({p:[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,near],uv:au&&bu?[au[0]+(bu[0]-au[0])*t,au[1]+(bu[1]-au[1])*t]:null});}
   }
   if(clipped.length<3)return;
   let scr=clipped.map(({p})=>[w/2+p[0]*fl/p[2],h/2-p[1]*fl/p[2]]);
   if(scr.every(p=>p[0]<0)||scr.every(p=>p[0]>w)||scr.every(p=>p[1]<0)||scr.every(p=>p[1]>h))return;
   let depth=0;for(let {p} of clipped)depth+=p[2];depth/=clipped.length;
   entries.push({scr,depth,f,layer,uv:clipped.map(q=>q.uv),clipped:clipped.length!==projected.length});
  }
  let key=Math.floor(-eye.z/12);for(let bucket of this.chunkBuckets.values())for(let j=key-3;j<=key+8;j++){let fs=bucket.get(j);if(fs)for(let f of fs)collect(f);}
  for(let o of this.dynamic){if(!o.visible)continue;
   // Render the low-poly individual parts, including the wheels, frame and rider.
   let type=o.geometry.type;
   if(type==='BoxGeometry'){for(let f of makeBox(o.matrixWorld,o.material))collect(f,2);}
   else if(type==='SphereGeometry'){for(let f of makeBox(o.matrixWorld,o.material,'oct'))collect(f,2);}
   else {if(o.geometry.type==='TorusGeometry'){for(let f of geomFaces(o.geometry,o.matrixWorld,o.material))collect(f,2);}else if(o.geometry.type==='CylinderGeometry'){for(let f of geomFaces(o.geometry,o.matrixWorld,o.material))collect(f,2);}}
  }
  entries.sort((a,b)=>Number(a.layer===2)-Number(b.layer===2)||b.depth-a.depth);
  function textureTriangle(scr,uv,pattern){
   const [p0,p1,p2]=scr,[u0,u1,u2]=uv;
   let a=u1[0]-u0[0],b=u1[1]-u0[1],c=u2[0]-u0[0],d=u2[1]-u0[1],det=a*d-b*c;
   if(Math.abs(det)<.00001)return;
   let dx1=p1[0]-p0[0],dx2=p2[0]-p0[0],dy1=p1[1]-p0[1],dy2=p2[1]-p0[1];
   let m11=(dx1*d-dx2*b)/det,m21=(dx2*a-dx1*c)/det,m12=(dy1*d-dy2*b)/det,m22=(dy2*a-dy1*c)/det;
   let tx=p0[0]-m11*u0[0]-m21*u0[1],ty=p0[1]-m12*u0[0]-m22*u0[1];
   if(![m11,m12,m21,m22,tx,ty].every(Number.isFinite))return;
   ctx.save();ctx.beginPath();ctx.moveTo(...p0);ctx.lineTo(...p1);ctx.lineTo(...p2);ctx.closePath();ctx.clip();ctx.setTransform(m11,m12,m21,m22,tx,ty);ctx.fillStyle=pattern;
   const minX=Math.min(u0[0],u1[0],u2[0]),maxX=Math.max(u0[0],u1[0],u2[0]),minY=Math.min(u0[1],u1[1],u2[1]),maxY=Math.max(u0[1],u1[1],u2[1]);ctx.fillRect(minX-2,minY-2,maxX-minX+4,maxY-minY+4);ctx.restore();
  }
  ctx.lineJoin='round';for(let {scr,depth,f,uv,clipped} of entries){
   ctx.beginPath();ctx.moveTo(scr[0][0],scr[0][1]);for(let j=1;j<scr.length;j++)ctx.lineTo(scr[j][0],scr[j][1]);ctx.closePath();ctx.fillStyle=f.col;ctx.fill();ctx.strokeStyle=f.col;ctx.lineWidth=.4;ctx.stroke();
   // Carry UVs through near-plane clipping. Clipped road polygons retain
   // their cobblestones instead of becoming giant flat gray patches.
   if(f.pattern&&uv.every(Boolean)&&depth<53){
    let pattern=texturePatterns.get(f.pattern);if(!pattern){pattern=ctx.createPattern(f.pattern,'repeat');texturePatterns.set(f.pattern,pattern);}
    if(pattern)for(let k=1;k<scr.length-1;k++)textureTriangle([scr[0],scr[k],scr[k+1]],[uv[0],uv[k],uv[k+1]],pattern);
    // textureTriangle changes the canvas path; recreate it for depth fog.
    ctx.beginPath();ctx.moveTo(...scr[0]);for(let j=1;j<scr.length;j++)ctx.lineTo(...scr[j]);ctx.closePath();
   }
   if(f.tex&&!clipped&&scr.length===4&&depth<50){let [p0,p1,p2,p3]=scr;ctx.save();ctx.clip();ctx.setTransform((p3[0]-p0[0])/f.tex.width,(p3[1]-p0[1])/f.tex.width,(p1[0]-p0[0])/f.tex.height,(p1[1]-p0[1])/f.tex.height,p0[0],p0[1]);ctx.drawImage(f.tex,0,0);ctx.restore();}
   if(depth>45){ctx.fillStyle='rgba(190,209,211,'+Math.min(.6,(depth-45)/145)+')';ctx.fill();}
  }
 }
}
