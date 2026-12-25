import * as THREE from './vendor/three.module.js';
import { SoftwareRenderer } from './software.js?v=3';
const $=id=>document.getElementById(id);
let canvas=$('scene');
let renderer;
try {renderer=new THREE.WebGLRenderer({canvas,antialias:!matchMedia('(pointer:coarse)').matches,powerPreference:'high-performance'});}
catch(e){const replacement=canvas.cloneNode();canvas.replaceWith(replacement);canvas=replacement;renderer=new SoftwareRenderer(canvas);$('quality').textContent='GRAPHICS: COMPATIBLE';}
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.19;
const scene=new THREE.Scene();
scene.background=new THREE.Color('#a6c7db');
scene.fog=new THREE.FogExp2('#bad0d7',.006);
const camera=new THREE.PerspectiveCamera(64,1,.12,1300);
const sun=new THREE.DirectionalLight('#fff1d3',2.15);sun.position.set(-55,95,45);scene.add(sun);
scene.add(new THREE.HemisphereLight('#bbd8f6','#54493d',2.1));
let seed=36521;function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
const between=(a,b)=>a+(b-a)*rnd(),pick=a=>a[Math.floor(rnd()*a.length)];
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const mix=(a,b,t)=>a+(b-a)*t;
// The infinite road is divided into deterministic 100m districts. The
// renderer retains only the nearby districts; distance never wraps.
const CHUNK=100;
function hash(n){let x=Math.imul(n+173,0x45d9f3b);x=Math.imul(x^(x>>>16),0x45d9f3b);return ((x^(x>>>16))>>>0)/4294967296;}
function difficulty(s){return Math.min(8,1+Math.floor(Math.max(0,s)/300));}
function getGap(index){
 if(index<1||index%2===0)return null;
 const start=index*CHUNK+(index===1?39:index===3?58:38+Math.floor(hash(index*7)*10));
 const min=index===1?10:index===3?43/3.6:Math.min(14,11.9+difficulty(start)*.24);
 const length=index===1?8:index===3?10:9+Math.min(3,difficulty(start)*.35);
 return {a:start,b:start+length,min,label:Math.ceil(min*3.6)+' KM/H',name:index%4===1?'ROOFTOP GAP':'BROKEN BRIDGE'};
}
function gap(s){const g=getGap(Math.floor(s/CHUNK));return g&&s>=g.a&&s<g.b?g:null;}
function gapsNear(s){let i=Math.floor(s/CHUNK);return [getGap(i-1),getGap(i),getGap(i+1)].filter(Boolean);}
function getStairs(index){
 if(index<0)return [];
 let base=index*CHUNK,g=getGap(index);
 if(g){let a=g.a-base,b=g.b-base;return [[base+10,base+Math.min(28,a-8)],[base+Math.max(b+7,74),base+96]].filter(([a,b])=>b-a>5);}
 return [[base+12,base+33],[base+49,base+68],[base+82,base+96]];
}
function stair(s){return getStairs(Math.floor(s/CHUNK)).find(([a,b])=>s>=a&&s<b);}
function routeNodes(index){
 const sign=hash(index+99)>.5?1:-1,amp=6+hash(index+124)*4,g=getGap(index),base=index*CHUNK;
 if(index<0)return [[0,0],[100,0]];
 if(index===0)return [[0,0],[20,0],[45,-7],[70,7],[100,0]];
 if(g){let start=g.a-base,end=g.b-base;return [[0,0],[Math.max(16,start-15),sign*amp*.75],[start-7,sign*amp],[end+7,sign*amp],[100,0]];}
 return [[0,0],[24,sign*amp*.65],[51,-sign*amp],[77,sign*amp*.55],[100,0]];
}
function cx(s){
 const i=Math.floor(s/CHUNK),local=s-i*CHUNK,n=routeNodes(i);
 let j=0;while(j<n.length-2&&local>n[j+1][0])j++;
 let [a,x]=n[j],[b,y]=n[j+1],t=clamp((local-a)/(b-a),0,1);
 return mix(x,y,t*t*(3-2*t));
}
function slope(s){return cx(s+.5)-cx(s-.5);}
function curvature(s){return (slope(s+.8)-slope(s-.8))/1.6/Math.pow(1+slope(s)**2,1.5);}
function width(s){return 5.05+.32*Math.sin(s*.042)-Math.min(.45,difficulty(s)*.035);}
function mainY(s){
 let i=Math.floor(s/CHUNK),g=getGap(i),drops=Math.max(0,Math.floor(i/2))+(g&&s>=g.b?1:0);
 return 124-s*.157-drops*2.9;
}
function trackY(s){let st=stair(s);let y=st?mainY(st[0]+Math.floor((s-st[0])/.85)*.85):mainY(s);
 const g=getGap(Math.floor(s/CHUNK));if(g&&s>g.a-4&&s<g.a)y+=Math.pow((s-(g.a-4))/4,2)*.48;
 return y;
}
// Every solid hurdle blocks part of the road, never the entire width.
// Obstacles are kept well away from jump takeoffs and landings.
function getObstacles(index){
 if(index<0)return [];
 const base=index*CHUNK,g=getGap(index),level=difficulty(base);
 let slots=g?[12,77,94]:level===1?[35,75]:level<=3?[23,53,80]:[19,43,66,88];
 const out=[];
 for(let k=0;k<slots.length;k++){
  const at=base+slots[k]+(index===0?0:Math.floor(hash(index*17+k)*5)-2);
  if(g&&(at>g.a-27&&at<g.b+9))continue;
  const lane=(index===0?(k===0?1:-1):hash(index*31+k)>.5?1:-1);
  const middle=level>=3&&hash(index*19+k+12)>.72;
  const type=index===0?(k===0?'barrier':'crates'):['barrier','crates','rubble'][Math.floor(hash(index*11+k+24)*3)];
  const w=middle?1.15:Math.min(2.0,1.45+level*.065);
  const l=middle?0:lane*(width(at)/2-w/2-.15);
  out.push({s:at,l,w,d:type==='rubble'?1.35:.72,type,side:middle?'CENTRE':lane>0?'RIGHT':'LEFT'});
 }
 return out;
}
function obstaclesNear(s){let i=Math.floor(s/CHUNK);return [i-1,i,i+1].flatMap(getObstacles);}
function turnAhead(s){
 for(let d=5;d<19;d+=2)if(Math.abs(curvature(s+d))>.045)return s+d;
 return null;
}
function pos(s,l=0,y=trackY(s)){let t=slope(s),n=1/Math.sqrt(1+t*t);return new THREE.Vector3(cx(s)+l*n,y,-s+l*t*n);}
function yaw(s){return -Math.atan(slope(s));}
const roadmat=new THREE.MeshStandardMaterial({color:0xb4a89a,roughness:.93});
function texture(kind){
 const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');x.fillStyle='#b6a38c';x.fillRect(0,0,512,512);
 if(kind==='cobble'){
  x.fillStyle='#5c5b53';x.fillRect(0,0,512,512);
  for(let row=0;row<12;row++){for(let col=-1;col<12;col++){
   let xx=col*48+(row%2)*24,yy=row*43, g=Math.floor(between(119,179));x.fillStyle=`rgb(${g+9},${g+3},${g-4})`;x.beginPath();x.roundRect(xx+2,yy+2,44,39,7);x.fill();x.strokeStyle='#e1d8c04b';x.lineWidth=2;x.stroke();x.fillStyle='#332c232e';x.fillRect(xx+3,yy+35,42,4);
  }}
 } else if(kind==='plaster'){
  x.fillStyle='#e5d9c6';x.fillRect(0,0,512,512);for(let i=0;i<3600;i++){let a=between(.025,.13);x.fillStyle=rnd()>.5?`rgba(80,56,35,${a})`:`rgba(255,255,255,${a})`;x.fillRect(rnd()*512,rnd()*512,between(1,8),between(1,8));}
  for(let k=0;k<40;k++){x.strokeStyle='rgba(75,51,29,.035)';x.beginPath();x.moveTo(rnd()*512,0);x.lineTo(rnd()*512,512);x.stroke();}
 }else if(kind==='roof'){
  x.fillStyle='#652f25';x.fillRect(0,0,512,512);
  for(let j=0;j<12;j++)for(let i=-1;i<13;i++){let xx=i*43+(j%2)*21,yy=j*43;let r=between(129,182);let grad=x.createLinearGradient(xx,yy,xx+43,yy);grad.addColorStop(0,`rgb(${r-27},${r*.46},${r*.31})`);grad.addColorStop(.42,`rgb(${r+23},${r*.65},${r*.49})`);grad.addColorStop(1,`rgb(${r-15},${r*.48},${r*.35})`);x.fillStyle=grad;x.fillRect(xx+1,yy+1,40,41);x.fillStyle='#4a231e99';x.fillRect(xx,yy+39,43,4);}
 }else if(kind==='stone'){
  x.fillStyle='#817e71';x.fillRect(0,0,512,512);
  for(let j=0;j<8;j++)for(let i=-1;i<6;i++){let v=between(135,184);x.fillStyle=`rgb(${v+7},${v+3},${v-9})`;x.fillRect(i*105+(j%2)*52+2,j*64+2,101,60);x.strokeStyle='#e5dbbd40';x.strokeRect(i*105+(j%2)*52+3,j*64+3,99,58);}
 }
 if(kind!=='plaster'){for(let i=0;i<5000;i++){x.fillStyle=rnd()<.5?'#19170b11':'#ffffff12';x.fillRect(rnd()*512,rnd()*512,between(1,4),between(1,4));}}
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;
}
const cobbleTex=texture('cobble');roadmat.map=cobbleTex;roadmat.color.set(0xffffff);
const plasterTex=texture('plaster'),roofTex=texture('roof'),stoneTex=texture('stone');
const std=(color,map=null,roughness=.85)=>new THREE.MeshStandardMaterial({color,map,roughness});
const wallMats=['#c18c65','#e5b78d','#e8c696','#b77360','#c99b79','#dfd3b0','#deb288','#ab9a89','#d1ac91'].map(c=>std(c,plasterTex));
const masonry=std('#b4ac99',stoneTex), roofMat=std('#d6a590',roofTex),dark=std('#302d29'),wGlass=std('#253b3b',null,.44),trim=std('#f0dfbd'),shutters=[std('#335953'),std('#607061'),std('#5a5942'),std('#76634a')],doorMats=[std('#51392c'),std('#385651'),std('#654436')],iron=std('#343e3c'),stripe=std('#dcff55'),red=std('#ad392e'),white=std('#ede8dd'),flagMat=std('#e7c67e'),soil=std('#796951'),green=[std('#516a39'),std('#768a43'),std('#365c41')],terra=std('#b0623f'),darkShadow=std('#3a3833');
const boxGeo=new THREE.BoxGeometry(1,1,1),cylGeo=new THREE.CylinderGeometry(1,1,1,8),sphereGeo=new THREE.IcosahedronGeometry(1,1);
const groups=new Map();let temp=new THREE.Object3D(),chunkTarget=null;
function instance(geo,mat,p,scale,ry=0,rx=0,rz=0){
 let key=geo.uuid+mat.uuid;if(!groups.has(key))groups.set(key,{geo,mat,list:[]});temp.position.copy(p);temp.scale.set(...scale);temp.rotation.set(rx,ry,rz);temp.updateMatrix();groups.get(key).list.push(temp.matrix.clone());
}
function b(mat,x,y,z,w,h,d,ry=0,rx=0,rz=0){instance(boxGeo,mat,new THREE.Vector3(x,y,z),[w,h,d],ry,rx,rz);}
function routeBox(mat,s,l,y,w,h,d,angle=0,rx=0){let p=pos(s,l,y);instance(boxGeo,mat,p,[w,h,d],yaw(s)+angle,rx);}
function line(mat,a,c,r=.025){let delta=c.clone().sub(a);let midpoint=a.clone().add(c).multiplyScalar(.5);let q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),delta.clone().normalize());let key=cylGeo.uuid+mat.uuid;if(!groups.has(key))groups.set(key,{geo:cylGeo,mat,list:[]});temp.position.copy(midpoint);temp.scale.set(r,delta.length(),r);temp.quaternion.copy(q);temp.updateMatrix();groups.get(key).list.push(temp.matrix.clone());}
function geometry(mat,verts,uvs){let g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.computeVertexNormals();let m=new THREE.Mesh(g,mat);m.material.side=THREE.DoubleSide;chunkTarget.add(m);return m;}
function quad(v,u,a,b,c,d,ua,ub,uc,ud){for(let [p,uv] of [[a,ua],[b,ub],[c,uc],[a,ua],[c,uc],[d,ud]]){v.push(p.x,p.y,p.z);u.push(...uv);}}
function makeRoad(index,start,end){
let v=[],uv=[],rv=[],ruv=[],sv=[],suv=[];
const stairs=getStairs(index),g=getGap(index),gapList=g?[g]:[];
const edges=[start,end,...stairs.flatMap(([a,b])=>[a,b]),...gapList.flatMap(g=>[g.a-4,g.a,g.b])];
for(const [a,b] of stairs)for(let k=1;a+k*.85<b;k++)edges.push(a+k*.85);
for(let z=start;z<end;z+=.85)edges.push(z);
const cuts=[...new Set(edges.filter(z=>z>=start&&z<=end).map(z=>Math.round(z*1e5)/1e5))].sort((a,b)=>a-b);
for(let i=0;i<cuts.length-1;i++){
 const start=cuts[i],end=cuts[i+1],mid=(start+end)/2;
 if(gap(mid)||end-start<.00001)continue;
 const st=stair(mid),wa=width(start)/2,wb=width(end)/2;
 let y1=trackY(st?mid:start+.000001),y2=st?y1:trackY(end-.000001);
 let a=pos(start,-wa,y1),c=pos(start,wa,y1),d=pos(end,wb,y2),e=pos(end,-wb,y2);
 quad(v,uv,a,e,d,c,[0,start/3],[0,end/3],[width(end)/3,end/3],[width(start)/3,start/3]);
 const newY=trackY(end+.000001);
 if(Math.abs(y2-newY)>.018&&!gap(end+.000001)){
  quad(v,uv,e,pos(end,-wb,newY),pos(end,wb,newY),d,[0,y2/3],[0,newY/3],[width(end)/3,newY/3],[width(end)/3,y2/3]);
 }
 // Walkable stone shoulders and retaining sides follow the actual road curve.
 // Unlike the former boxes, these can never protrude through the pavement.
 for(let sign of [-1,1]){
  const apron=2.2,sa=sign*(wa+apron),sb=sign*(wb+apron);
  let aa=pos(start,sign*wa,y1+.08),bb=pos(end,sign*wb,y2+.08),cc=pos(end,sb,y2+.08),dd=pos(start,sa,y1+.08);
  quad(rv,ruv,aa,bb,cc,dd,[0,start/2],[0,end/2],[apron/2,end/2],[apron/2,start/2]);
  quad(rv,ruv,aa,pos(start,sign*wa,y1-.04),pos(end,sign*wb,y2-.04),bb,[0,start/2],[.1,start/2],[.1,end/2],[0,end/2]);
  quad(sv,suv,dd,cc,pos(end,sb,y2-6),pos(start,sa,y1-6),[0,start/3],[0,end/3],[2,end/3],[2,start/3]);
  if(Math.abs(y2-newY)>.018&&!gap(end+.000001)){
   quad(rv,ruv,bb,pos(end,sign*wb,newY+.08),pos(end,sb,newY+.08),cc,[0,y2/3],[0,newY/3],[apron/3,newY/3],[apron/3,y2/3]);
  }
 }
 // Solid vertical end faces at each takeoff/landing, without filling either jump gap.
 if(gap(end+.000001)||gap(start-.000001)){
  let at=gap(end+.000001)?end:start,w=width(at)/2+2.2,y=at===end?y2:y1;
  quad(sv,suv,pos(at,-w,y),pos(at,w,y),pos(at,w,y-7),pos(at,-w,y-7),[0,0],[w,0],[w,2],[0,2]);
 }
}
const streetMesh=geometry(roadmat,v,uv);streetMesh.userData.renderLayer='ground';
const shoulderMesh=geometry(masonry,rv,ruv);shoulderMesh.userData.renderLayer='ground';
const supportMesh=geometry(masonry,sv,suv);supportMesh.userData.renderLayer='ground';
}
const hillside=std('#8f9a78',stoneTex);
function landY(z,l){
 const d=Math.abs(l),edge=width(z)/2+2.25;
 if(d<=edge)return mainY(z)-6.2;
 if(d<=27)return mix(mainY(z)-6.2,mainY(z)-14.2,(d-edge)/(27-edge));
 if(d<=65)return mix(mainY(z)-14.2,mainY(z)-34,(d-27)/38);
 return mix(mainY(z)-34,mainY(z)-44,clamp((d-65)/65,0,1));
}
function makeHillside(start,end){let fv=[],fuv=[];
for(let z=start;z<end;z+=6){
 for(let sign of [-1,1]){
  const next=Math.min(end,z+6),aa=[width(z)/2+2.25,27,65,130],bb=[width(next)/2+2.25,27,65,130];
  for(let k=0;k<aa.length-1;k++){
   let a=aa[k],b=aa[k+1],c=bb[k],d=bb[k+1];
   quad(fv,fuv,pos(z,sign*a,landY(z,a)),pos(next,sign*c,landY(next,c)),pos(next,sign*d,landY(next,d)),pos(z,sign*b,landY(z,b)),[a/6,z/6],[c/6,next/6],[d/6,next/6],[b/6,z/6]);
  }
 }
}
geometry(hillside,fv,fuv).userData.renderLayer='ground';
}
function building(s,side,facadeW,depth,h,mat,balcony=true){
 let road=width(s)/2,setback=1.02+Math.min(.85,Math.abs(curvature(s))*facadeW*facadeW*.13),off=side*(road+depth/2+setback),base=mainY(s)-2.3,front=side*(road+setback-.06),facAngle=yaw(s);
 routeBox(mat,s,off,base+h/2,depth,h,facadeW);
 routeBox(masonry,s,off,base+1.2,depth+.08,2.4,facadeW+.06);
 routeBox(trim,s,off,base+h-.24,depth+.34,.35,facadeW+.3);
 // Pitched terracotta roof, slender ridge.
 const roofDepth=depth/2+.27,roofSlope=.27,roofLen=Math.sqrt(roofDepth**2+(roofDepth*roofSlope)**2);
 instance(boxGeo,roofMat,pos(s,off-side*roofDepth/2,base+h+roofDepth*roofSlope/2),[roofLen,.24,facadeW+.45],facAngle,0,side*Math.atan(roofSlope));
 const other=pos(s,off+side*roofDepth/2,base+h+roofDepth*roofSlope/2);
 instance(boxGeo,roofMat,other,[roofLen,.24,facadeW+.45],facAngle,0,-side*Math.atan(roofSlope));
 // First roof slopes up toward ridge.
 // Extra roof volume joins the roof slabs.
 routeBox(roofMat,s,off,base+h+.21,depth+.38,.45,facadeW+.42);
 let floors=Math.floor((h-2.2)/2.65),n=Math.max(1,Math.floor(facadeW/2.6)),step=facadeW/(n+1),shut=pick(shutters);
 for(let k=0;k<floors;k++){
  let yy=base+3.5+k*2.65;
  for(let j=0;j<n;j++){
   let ss=s-facadeW/2+(j+1)*step;let p=pos(ss,front-side*.06,yy);let zwidth=.86;
   routeBox(dark,ss,front-side*.08,yy,.12,1.38,zwidth+.1);
   routeBox(wGlass,ss,front-side*.17,yy,.06,1.19,zwidth);
   routeBox(trim,ss,front-side*.2,yy+.64,.16,.11,zwidth+1.0);
   routeBox(trim,ss,front-side*.2,yy-.7,.28,.15,zwidth+1.0);
   routeBox(shut,ss-zwidth*.66,front-side*.21,yy,.13,1.25,.37);
   routeBox(shut,ss+zwidth*.66,front-side*.21,yy,.13,1.25,.37);
   routeBox(trim,ss,front-side*.21,yy,.05,1.25,.035);
   routeBox(trim,ss,front-side*.21,yy,.05,.035,.85);
   if(balcony && k===1&&rnd()>.42){
    routeBox(masonry,ss,front-side*.46,yy-.77,.88,.17,1.65);
    routeBox(iron,ss,front-side*.87,yy-.15,.045,.055,1.65);
    for(let t=-.73;t<=.75;t+=.25)routeBox(iron,ss+t,front-side*.86,yy-.43,.04,.65,.035);
    if(rnd()>.4){routeBox(terra,ss+.51,front-side*.66,yy-.54,.25,.3,.25);instance(sphereGeo,pick(green),pos(ss+.51,front-side*.66,yy-.26),[.27,.33,.27]);}
   }
  }
 }
 let doorS=s-facadeW*.17,ground=trackY(doorS);
 routeBox(trim,doorS,front-side*.12,ground+1.03,.21,2.18,1.32);
 routeBox(pick(doorMats),doorS,front-side*.25,ground+.96,.12,1.94,1.04);
 routeBox(iron,doorS+.32,front-side*.33,ground+.9,.055,.06,.06);
 routeBox(trim,doorS,front-side*.38,ground+.04,.48,.09,1.42);
 // Downspouts.
 routeBox(iron,s+facadeW*.45,front-side*.15,base+h/2,.09,h-.2,.09);
 if(rnd()>.57){routeBox(terra,s-facadeW*.32,front-side*.43,trackY(s-facadeW*.32)+.22,.47,.44,.47);instance(sphereGeo,pick(green),pos(s-facadeW*.32,front-side*.43,trackY(s-facadeW*.32)+.69),[.4,.54,.4]);}
}
const signTextures=new Map();
function textTexture(text,sub,fg='#dcff55',bg='#23302e'){
 const key=text+'|'+sub+'|'+fg+'|'+bg;if(signTextures.has(key))return signTextures.get(key);
 const c=document.createElement('canvas');c.width=512;c.height=256;const x=c.getContext('2d');x.fillStyle=bg;x.fillRect(0,0,512,256);x.strokeStyle=fg;x.lineWidth=13;x.strokeRect(5,5,502,246);x.fillStyle=fg;x.textAlign='center';x.textBaseline='middle';x.font='bold 62px Arial';x.fillText(text,256,92,472);x.font='bold 36px Arial';x.fillText(sub,256,170,470);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;signTextures.set(key,t);return t;
}
function sign(s,l,txt,sub,w=2.1,h=1.05,y=2.18,fg='#dcff55'){
 let tex=textTexture(txt,sub,fg);let m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}));m.position.copy(pos(s,l,trackY(s)+y));m.rotation.y=yaw(s);chunkTarget.add(m);if(Math.abs(l)>1){let pp=pos(s,l,trackY(s)+y/2);instance(cylGeo,iron,pp,[.046,y,.046]);}else{let edge=width(s)/2+.5;routeBox(iron,s,0,trackY(s)+y+h/2+.05,edge*2,.09,.1);for(let side of [-1,1])routeBox(iron,s,side*edge,trackY(s)+(y+h/2)/2,.075,y+h/2,.075);}}
const fabric=[std('#e7e1cd'),std('#bd7056'),std('#5d8290'),std('#bcaa7a')];
const timber=std('#98653b'),timberDark=std('#6a4428'),orange=std('#e78332'),rubbleMats=[std('#777873'),std('#9d927e'),std('#b2a28f')];
function buildObstacle(o){
 const z=o.s,l=o.l,y=trackY(z),w=o.w;
 // Approach paint and cones reinforce the safe side visually.
 const safe=l>=0?-1:1;
 for(let j=0;j<3;j++){let at=z-2.1+j*.65;routeBox(orange,at,l,trackY(at)+.025,w*.8,.045,.18);}
 if(o.type==='barrier'){
  routeBox(orange,z,l,y+.48,w,.83,.40);
  for(let j=0;j<6;j++)routeBox(j%2?white:red,z-.20,l-w/2+(j+.5)*w/6,y+.57,w/6,.31,.035);
  for(let side of [-1,1])routeBox(dark,z,l+side*w*.36,y+.08,.27,.16,.85);
 }else if(o.type==='crates'){
  routeBox(timber,z,l,y+.43,w,.86,.72);
  routeBox(timberDark,z-.38,l,y+.44,w,.08,.05);
  for(let side of [-1,1])routeBox(timberDark,z-.38,l+side*w*.34,y+.43,.11,.82,.05);
  routeBox(trim,z-.40,l,y+.46,w*.58,.25,.035);
  routeBox(timber,z,l+w*.18,y+1.1,w*.58,.5,.53);
 }else{
  for(let j=0;j<8;j++){let l2=l+(hash(Math.floor(z)*31+j)-.5)*w*.74,z2=z+(hash(j*17+Math.floor(z))-.5)*.85,sz=.2+hash(j*13+Math.floor(z))* .22;
   instance(sphereGeo,rubbleMats[j%3],pos(z2,l2,trackY(z2)+sz*.65),[sz,sz*.8,sz],hash(j)*3);}
  routeBox(red,z-.35,l,y+.22,w,.21,.11);
 }
 // A road-level chevron points toward the open lane.
 const q=z-4;
 const arrowL=safe*width(q)*.26;
 routeBox(stripe,q,arrowL,trackY(q)+.035,.11,.05,.8,0);
 routeBox(stripe,q+.34,arrowL-.15,trackY(q+.34)+.035,.09,.05,.40,-.65);
 routeBox(stripe,q+.34,arrowL+.15,trackY(q+.34)+.035,.09,.05,.40,.65);
}
const chunks=new Map();
function buildChunk(index){
 if(chunks.has(index)||index<-1)return;
 const start=index<0?-24:index*CHUNK,end=(index+1)*CHUNK,group=new THREE.Group();
 group.name='district-'+index;group.userData.staticChunk=index;chunkTarget=group;groups.clear();seed=(36521+Math.imul(index+5,2654435761))>>>0;
 // Geometry is continuous at the exact boundaries.
 makeRoad(index,start,end);makeHillside(start,end);
 const g=getGap(index),gapList=g?[g]:[];
 for(let side of [-1,1])for(let z=start;z<end-1;){
  let w=Math.min(between(6.5,10),end-z),e=z+w,skip=gapList.some(g=>z<g.b+1&&e>g.a-1);
  const plaza=hash(Math.floor(z)+index*9+side)>.91;
  if(!skip&&w>2.7&&!plaza)building(z+w/2,side,w-.3,between(5,8.5),between(7.8,14.8),pick(wallMats));
  else if(!skip&&w>2.7){routeBox(masonry,z+w/2,side*(width(z)/2+1.05),trackY(z)+.46,.55,1,w-.2);instance(sphereGeo,pick(green),pos(z+w/2,side*(width(z)/2+3.4),trackY(z)+2.1),[2.1,3.2,2.1]);}
  z=e+.24;
 }
 for(let z=start+14;z<end-6;z+=23){
  if(gapList.some(g=>Math.abs(z-g.a)<13||Math.abs(z-g.b)<10))continue;
  const y=trackY(z)+5.7,w=width(z)/2+1;
  line(iron,pos(z,-w,y+.25),pos(z,0,y),.017);line(iron,pos(z,0,y),pos(z,w,y+.25),.017);
  for(let j=0;j<4;j++){let l=-1.7+j*1.1,h=between(.5,.85);routeBox(pick(fabric),z,l,y-h/2,.78,h,.04,0,.08);}
 }
 for(let z=start+8;z<end;z+=19){if(gap(z))continue;let side=rnd()>.5?1:-1,l=side*(width(z)/2+.5);routeBox(iron,z,l,trackY(z)+3.5,.13,1,.16);routeBox(trim,z,l-side*.05,trackY(z)+3.35,.24,.33,.24);}
 for(let g of gapList){
 for(let k=0;k<6;k++){routeBox(k%2===0?stripe:dark,g.a-.25,-width(g.a)/2+(k+.5)*width(g.a)/6,trackY(g.a-.25)+.036,width(g.a)/6,.07,.41);}
 for(let k=0;k<6;k++){routeBox(k%2===0?stripe:dark,g.b+.26,-width(g.b)/2+(k+.5)*width(g.b)/6,trackY(g.b+.26)+.036,width(g.b)/6,.07,.38);}
 sign(g.a-12,0,g.name,g.label,3.8,1.1,4.52);
 for(let side of [-1,1]){
  for(let s=g.a-7;s<g.a;s+=1.4){routeBox(stripe,s,side*(width(s)/2-.12),trackY(s)+.54,.11,1.08,.11);}
  for(let s=g.b+.5;s<g.b+7;s+=1.4){routeBox(stripe,s,side*(width(s)/2-.12),trackY(s)+.54,.11,1.08,.11);}
 }
 // Deep lower roofs and masonry at the ravine.
 for(let side of [-1,1]){routeBox(masonry,(g.a+g.b)/2,side*7,mainY(g.a)-8.2,7.7,11,g.b-g.a+3);routeBox(roofMat,(g.a+g.b)/2,side*7,mainY(g.a)-2.6,8,.3,g.b-g.a+3);}
 // The curved retaining faces are generated together with the road.
}

 for(let o of getObstacles(index))buildObstacle(o);
 // Corner warnings are chosen using actual curvature, away from hazards.
 for(let z=start+22;z<end-9;z+=11){
  if(Math.abs(curvature(z))<.045||gapList.some(g=>Math.abs(z-g.a)<20)||getObstacles(index).some(o=>Math.abs(z-o.s)<9))continue;
  const side=curvature(z)>0?-1:1;
  routeBox(red,z,side*(width(z)/2+.1),trackY(z)+.4,.22,.8,1.1);
  routeBox(white,z+.25,side*(width(z)/2+.04),trackY(z)+.58,.045,.29,.45);
 }
 // Distant homes sit on actual hillside terrain, not in mid-air.
 for(let side of [-1,1])for(let k=0;k<12;k++){
  const z=between(start+1,end-1),off=side*between(23,80),depth=between(5,11),h=between(6,16),y=landY(z,off)-2,p=pos(z,off,y);
  b(pick(wallMats),p.x,y+h/2,p.z,depth,h,between(5,11),rnd()*.4);
  b(roofMat,p.x,y+h+.32,p.z,depth+.4,.64,6+rnd()*6,rnd()*.4);
 }
 if(index%3===1){const z=start+72,side=index%2?1:-1,p=pos(z,side*31,landY(z,31)-2);b(masonry,p.x,p.y+14,p.z,5.3,28,5.3);b(trim,p.x,p.y+28,p.z,6.1,1.05,6.1);b(dark,p.x,p.y+24,p.z+2.7,1.25,3,.1);b(roofMat,p.x,p.y+30,p.z,5.9,2,5.9);}
 for(let {geo,mat,list} of groups.values()){
  if(!list.length)continue;const m=new THREE.InstancedMesh(geo,mat,list.length);
  list.forEach((mm,i)=>m.setMatrixAt(i,mm));m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();group.add(m);
 }
 groups.clear();scene.add(group);chunks.set(index,group);
 if(renderer.isSoftwareRenderer)renderer.registerChunk(index,group);
 chunkTarget=null;
}
function removeChunk(index){
 const group=chunks.get(index);if(!group)return;
 if(renderer.isSoftwareRenderer)renderer.removeChunk(index);
 group.traverse(o=>{if(o.isInstancedMesh){o.dispose();}else if(o.isMesh){o.geometry.dispose();if(o.material.isMeshBasicMaterial)o.material.dispose();}});
 scene.remove(group);chunks.delete(index);
}
function ensureWorld(at){
 const low=Math.max(-1,Math.floor((at-37)/CHUNK)),high=Math.floor((at+125)/CHUNK);
 for(let i=low;i<=high;i++)if(!chunks.has(i))buildChunk(i);
 for(let i of [...chunks.keys()])if(i<low||i>high)removeChunk(i);
}
const water=new THREE.MeshStandardMaterial({color:'#408ba5',roughness:.48,metalness:.07});
const ocean=new THREE.Mesh(new THREE.PlaneGeometry(1200,1200),water);ocean.rotation.x=-Math.PI/2;scene.add(ocean);
function updateVista(at){ocean.position.set(cx(at),mainY(at)-51,-at-200);}
// Model: lightweight, detailed full-suspension mountain bike and articulated rider.
const riderRoot=new THREE.Group();riderRoot.userData.rider=true;scene.add(riderRoot);
const lean=new THREE.Group();riderRoot.add(lean);
const bike=new THREE.Group();lean.add(bike);
const tire=std('#1d2223'),rim=std('#354448',null,.55),metal=std('#aabab9',null,.28),frame=std('#d3ed47',null,.4),seatMat=std('#23272b'),helmetMat=std('#dce7e4',null,.5),visor=std('#141c21',null,.25),jersey=std('#333e42'),jerseyAccent=std('#dbe94a'),skin=std('#c78f67'),pants=std('#1e292e'),glove=std('#1b2225');
function mesh(geo,mat,p,parent=lean){let m=new THREE.Mesh(geo,mat);if(p)m.position.set(...p);parent.add(m);return m;}
function tube(a,b,r,mat,parent=lean,r2=r){let aa=new THREE.Vector3(...a),bb=new THREE.Vector3(...b),d=bb.clone().sub(aa);let m=mesh(new THREE.CylinderGeometry(r2,r,d.length(),10),mat,null,parent);m.position.copy(aa.add(bb).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());return m;}
function ellipsoid(p,s,mat,parent=lean){let m=mesh(new THREE.SphereGeometry(1,12,10),mat,p,parent);m.scale.set(...s);return m;}
const radius=.405;
function wheel(z,front=false){
 let g=new THREE.Group();g.position.set(0,radius,z);bike.add(g);
 const spin=new THREE.Group();g.add(spin);
 let t=mesh(new THREE.TorusGeometry(radius-.05,.07,8,32),tire,[0,0,0],spin);t.rotation.y=Math.PI/2;
 let rg=mesh(new THREE.TorusGeometry(radius-.123,.018,6,32),metal,[0,0,0],spin);rg.rotation.y=Math.PI/2;
 for(let i=0;i<12;i++){let a=i*Math.PI/6;let ps=[0,Math.sin(a)*.285,Math.cos(a)*.285];tube([-.044,0,0],ps,.006,metal,spin);tube([.044,0,0],ps,.006,metal,spin);}
 tube([-.075,0,0],[.075,0,0],.043,rim,spin);
 // Knobby tread.
 for(let i=0;i<32;i++){let a=i*Math.PI/16;let k=mesh(boxGeo,tire,[0,Math.sin(a)*.401,Math.cos(a)*.401],spin);k.scale.set(.115,.028,.054);k.rotation.x=-a;}
 let disc=mesh(new THREE.TorusGeometry(.103,.009,5,20),metal,[.076,0,0],spin);disc.rotation.y=Math.PI/2;
 return {g,spin};
}
const rear=wheel(.68),front=wheel(-.73,true);
const crank=[0,.66,.06],seatPoint=[0,1.04,.27],head=[0,1.16,-.48],rearHub=[0,.405,.68],frontHub=[0,.405,-.73];
tube(crank,seatPoint,.035,frame,bike);tube(seatPoint,head,.035,frame,bike);tube(crank,head,.048,frame,bike);tube(seatPoint,[0,.76,.51],.03,frame,bike);
for(let side of [-1,1]){tube([side*.043,.65,.06],[side*.075,.405,.68],.024,frame,bike);tube([side*.043,.92,.25],[side*.075,.405,.68],.024,frame,bike);tube([side*.072,.99,-.54],[side*.075,.405,-.73],.035,metal,bike);tube([side*.075,.66,-.66],[side*.075,.405,-.73],.045,seatMat,bike);}
tube([0,.95,.35],[0,.73,.06],.035,metal,bike);tube([0,1.03,.27],[0,1.22,.32],.025,metal,bike);let saddle=ellipsoid([0,1.235,.33],[.17,.035,.26],seatMat,bike);
tube(head,[0,1.30,-.6],.035,metal,bike);tube([-.36,1.29,-.58],[.36,1.29,-.58],.024,metal,bike);
for(let side of [-1,1]){tube([side*.27,1.29,-.58],[side*.39,1.29,-.58],.035,glove,bike);tube([side*.27,1.28,-.61],[side*.39,1.27,-.68],.012,metal,bike);}
tube([-.125,.64,.06],[.125,.64,.06],.045,metal,bike);
let pedals=[];for(let side of [-1,1]){
 let p=new THREE.Group();p.position.set(side*.14,.64,.06);bike.add(p);tube([0,0,0],[0,.0,.17*side],.019,metal,p);let platform=mesh(boxGeo,seatMat,[0,0,.17*side],p);platform.scale.set(.13,.025,.1);pedals.push(p);}
const body=new THREE.Group();body.position.set(0,1.42,.26);lean.add(body);
ellipsoid([0,0,0],[.21,.15,.2],pants,body);
let torso=ellipsoid([0,.27,-.23],[.245,.34,.15],jersey,body);torso.rotation.x=-.73;
let vest=ellipsoid([0,.29,-.12],[.173,.24,.066],jerseyAccent,body);vest.rotation.x=-.73;
let back=ellipsoid([0,.3,-.13],[.14,.22,.065],seatMat,body);back.rotation.x=-.72;
tube([0,.45,-.39],[0,.56,-.51],.073,skin,body);
ellipsoid([0,.64,-.58],[.18,.2,.21],helmetMat,body);
let helmet=ellipsoid([0,.69,-.6],[.192,.16,.226],helmetMat,body);
let face=ellipsoid([0,.6,-.76],[.132,.098,.062],visor,body);
let peak=mesh(boxGeo,visor,[0,.72,-.79],body);peak.scale.set(.27,.025,.2);peak.rotation.x=.13;
for(let side of [-1,1]){
 ellipsoid([side*.05,.78,-.57],[.025,.019,.107],dark,body);
 let shoulder=[side*.21,.36,-.36],elbow=[side*.33,.07,-.41],hand=[side*.35,-.12,-.84];
 tube(shoulder,elbow,.079,jersey,body,.067);ellipsoid(elbow,[.076,.083,.075],jersey,body);tube(elbow,hand,.055,skin,body,.045);ellipsoid(hand,[.064,.047,.064],glove,body);
}
// Legs update independently to follow pedal phase.
const legs=[];
for(let side of [-1,1]){
 let upper=mesh(new THREE.CylinderGeometry(.095,.075,1,10),pants,null,lean);
 let knee=ellipsoid([side*.16,1,.0],[.1,.102,.11],pants);
 let lower=mesh(new THREE.CylinderGeometry(.075,.054,1,10),pants,null,lean);
 let shoe=ellipsoid([side*.14,.72,.03],[.089,.057,.14],seatMat);
 legs.push({side,upper,knee,lower,shoe});
}
function segment(m,a,b){let av=new THREE.Vector3(...a),bv=new THREE.Vector3(...b),d=bv.clone().sub(av);m.position.copy(av.add(bv).multiplyScalar(.5));m.scale.set(1,d.length(),1);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());}
// A soft contact shadow follows the rider on the stones.
const sh=document.createElement('canvas');sh.width=sh.height=128;let sx=sh.getContext('2d'),gr=sx.createRadialGradient(64,64,5,64,64,62);gr.addColorStop(0,'rgba(13,17,18,.57)');gr.addColorStop(.5,'rgba(13,17,18,.30)');gr.addColorStop(1,'rgba(13,17,18,0)');sx.fillStyle=gr;sx.fillRect(0,0,128,128);const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1.7,2.8),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(sh),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));shadow.rotation.x=-Math.PI/2;scene.add(shadow);
const inputs={pedal:false,brake:false,left:false,right:false,hop:false};
const keymap={w:'pedal',arrowup:'pedal',s:'brake',arrowdown:'brake',' ':'brake',a:'left',arrowleft:'left',d:'right',arrowright:'right',j:'hop',shift:'hop'};
let mode='brief',s=0,offset=0,latVel=0,speed=0,elapsed=0,gapsCleared=0,hurdlesCleared=0,health=3,maxDistance=0,lastResolved=-1,lastGap=-1,flight=null,hop=0,hopCooldown=0,steer=0,phase=0,wheelAngle=0,crashTime=0,crashMsg='',recoverAt=0,countdown=0,last=performance.now(),noticeUntil=0,noticeCustom='',pausedFrom='running';
function hopHeight(){return hop>0?Math.sin(Math.PI*(1-hop/.64))*.92:0;}
let quality=0;const qNames=['AUTO','HIGH','LOW'];let frameTime=0,frames=0,adaptive=1;
let best=0;try{best=Number(localStorage.getItem('carruggi-endless-best-v1'))||0;}catch{}
const clearInput=()=>{for(let k in inputs)inputs[k]=false;document.querySelectorAll('.touch button').forEach(el=>el.classList.remove('active'));};
function resize(){
 let w=window.innerWidth,h=window.innerHeight;const coarse=matchMedia('(pointer:coarse)').matches;let ratio=quality===2?0.75:quality===1?Math.min(devicePixelRatio,1.7):Math.min(devicePixelRatio,coarse?1.05:1.35)*adaptive;renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=h>w?72:64;camera.updateProjectionMatrix();
}
addEventListener('resize',()=>{resize();renderer.render(scene,camera);});resize();
$('quality').onclick=()=>{quality=(quality+1)%3;$('quality').textContent=renderer.isSoftwareRenderer?'COMPATIBLE: '+qNames[quality]:'GRAPHICS: '+qNames[quality];resize();renderer.render(scene,camera);};
function fmt(t){let ms=Math.floor(t*100),m=Math.floor(ms/6000), sec=Math.floor(ms/100)%60;return String(m).padStart(2,'0')+':'+String(sec).padStart(2,'0')+'.'+String(ms%100).padStart(2,'0');}
function distanceFormat(m){return m>=1000?(m/1000).toFixed(2)+' km':Math.floor(m)+' m';}
function updateHUD(){
 $('time').textContent=fmt(elapsed);$('distance').textContent=distanceFormat(maxDistance);$('level').textContent='DISTRICT '+(Math.floor(s/CHUNK)+1)+' · LEVEL '+difficulty(s);
 $('progress').style.width=((s%CHUNK)/CHUNK*100)+'%';$('gaps').textContent=gapsCleared;$('hurdles').textContent=hurdlesCleared;
 $('health').textContent='●'.repeat(health)+'○'.repeat(3-health);$('health').setAttribute('aria-label',health+' of 3 bike condition points');
 $('health').classList.toggle('danger',health===1);let km=Math.round(speed*3.6);$('speed').textContent=km;$('speedArc').setAttribute('stroke-dasharray',clamp(km/76,0,1)*245+' 327');$('best').textContent=best?'BEST '+distanceFormat(best):'';
 $('surface').textContent=flight?'AIRBORNE':hop>0?'BUNNY HOP':stair(s)?'STONE STAIRS':'COBBLESTONE';
}
function notice(type,text,detail='',warn=false){$('notice').hidden=false;$('noticeType').textContent=type;$('noticeText').textContent=text;$('noticeDetail').textContent=detail;$('notice').classList.toggle('warn',warn);}
function updateNotice(){
 if(flight){notice('AIRBORNE','HOLD YOUR LINE','Land centred.');return;}
 let g=gapsNear(s).find(g=>g.a>=s&&g.a-s<35);
 let o=obstaclesNear(s).find(o=>o.s>lastResolved&&o.s>=s-1&&o.s-s<29);
 if(g&&(!o||g.a<o.s)){let good=speed>=g.min;notice('GAP IN '+Math.max(0,Math.ceil(g.a-s))+' M',g.name,good?'SPEED READY · STAY CENTRED':'MINIMUM '+g.label+' · PEDAL HARD',!good);return;}
 if(o){let text=o.type==='barrier'?'ROAD BARRICADE':o.type==='crates'?'STACKED CRATES':'FALLEN DEBRIS';
  let detail=o.side==='CENTRE'?'STEER LEFT OR RIGHT':o.side==='RIGHT'?'STEER LEFT':'STEER RIGHT';
  if(o.type==='rubble')detail+=' OR HOP';
  notice('HURDLE IN '+Math.max(0,Math.ceil(o.s-s))+' M',text,detail,true);return;}
 if(noticeUntil>elapsed){notice('CLEAN RUN',noticeCustom,'KEEP THE MOMENTUM');return;}
 if(turnAhead(s)!==null&&speed>9){notice('CORNER','TIGHT TURN','BRAKE · UNDER 30 KM/H',true);return;}
 $('notice').hidden=true;
}
const FOLLOW_DIST=4.9;
let cameraLook=pos(8,0,trackY(8)+1.4),cameraPos=pos(-3,0,trackY(0)+3.25),cameraS=-3,cameraL=0,cameraY=trackY(0)+3.25;
function updatePose(dt,instant=false){
 let y=trackY(s),jumpPitch=0;
 if(flight){let t=clamp((s-flight.g.a)/(flight.g.b-flight.g.a),0,1);
 let air=Math.sin(t*Math.PI)*1.55,landing=mainY(flight.g.b);
 y=mix(flight.takeY,landing,t)+air;jumpPitch=-.18*Math.cos(t*Math.PI);}
 if(!flight&&hop>0){y+=hopHeight();jumpPitch=-.13*Math.cos(Math.PI*(1-hop/.64));}
 if(mode==='crashing'){lean.rotation.z=mix(lean.rotation.z,-.85,clamp(dt*5,0,1));}
 let bodyY=y+.03+(stair(s)&&mode==='running'&&!flight?Math.sin(s/.85*2*Math.PI)*.036:0);
 riderRoot.position.copy(pos(s,offset,bodyY));
 riderRoot.rotation.y=yaw(s)-latVel*.08+steer*.08;
 if(mode!=='crashing')lean.rotation.z=mix(lean.rotation.z,-steer*.25-latVel*.045,clamp(dt*9,0,1));
 bike.rotation.x=mix(bike.rotation.x,flight||hop>0?jumpPitch:-.09,clamp(dt*8,0,1));
 body.rotation.x=mix(body.rotation.x,inputs.brake?-.12:.07,clamp(dt*7,0,1));
 wheelAngle-=speed*dt/radius;rear.spin.rotation.x=wheelAngle;front.spin.rotation.x=wheelAngle;front.g.rotation.y=-steer*.16;
 phase+=(mode==='running'&&inputs.pedal?speed*.62:0)*dt;
 for(let i=0;i<legs.length;i++){
 let l=legs[i],p=phase+(i?Math.PI:0),foot=[l.side*.14,.64+Math.sin(p)*.17,.06+Math.cos(p)*.17],hip=[l.side*.135,1.42,.25],knee=[l.side*.16,(hip[1]+foot[1])/2+.03,-.24+foot[2]*.35];
 segment(l.upper,hip,knee);segment(l.lower,knee,foot);l.knee.position.set(...knee);l.shoe.position.set(foot[0],foot[1]+.025,foot[2]-.06);pedals[i].rotation.x=-p+(i?Math.PI:0);
 }
 shadow.visible=!gap(s)&&mode!=='crashing';shadow.position.copy(pos(s,offset,trackY(s)+.027));shadow.rotation.set(-Math.PI/2,0,-yaw(s));
 const landscape=window.innerWidth>=window.innerHeight;
 const back=mode==='brief'?6.5:FOLLOW_DIST+speed*.025,lookAhead=mode==='brief'?10:5.2+speed*.07;
 const alpha=instant?1:1-Math.exp(-dt*13);
 // Smooth in course coordinates, not world coordinates. This keeps the
 // camera inside the street at sharp corners and behind the rider uphill.
 cameraS=mix(cameraS,s-back,alpha);
 cameraL=clamp(mix(cameraL,offset*.28,alpha),-width(cameraS)*.2,width(cameraS)*.2);
 const safeFloor=gap(cameraS)?y:Math.max(trackY(cameraS),mainY(cameraS));
 const desiredHeight=Math.max(y+(mode==='brief'?3.55:2.8),safeFloor+2.05);
 cameraY=Math.max(safeFloor+1.95,mix(cameraY,desiredHeight,alpha));
 let lookS=s+lookAhead;
 let lookY=flight?mix(y+.7,trackY(lookS)+1.1,.38):mix(y+.95,trackY(lookS)+1.45,.58);
 if(mode==='crashing')lookY=y+.9;
 cameraPos.copy(pos(cameraS,cameraL,cameraY));
 cameraLook.copy(pos(lookS,offset*.34,lookY));
 camera.position.copy(cameraPos);camera.lookAt(cameraLook);updateVista(s);
 const fov=(landscape?64:72)+speed*.26;camera.fov=mix(camera.fov,fov,clamp(dt*2.2,0,1));camera.updateProjectionMatrix();
}
function saveBest(){if(maxDistance>best){best=Math.floor(maxDistance);try{localStorage.setItem('carruggi-endless-best-v1',String(best));}catch{}}}
function setRace(reset=true,checkpoint=0){
 if(reset){saveBest();elapsed=0;gapsCleared=0;hurdlesCleared=0;health=3;maxDistance=0;lastResolved=-1;lastGap=-1;}
 s=Math.max(0,checkpoint);offset=0;latVel=0;speed=0;steer=0;flight=null;hop=0;hopCooldown=0;phase=0;wheelAngle=0;crashTime=0;noticeUntil=0;noticeCustom='';lean.rotation.set(0,0,0);clearInput();
 ensureWorld(s);
 mode='countdown';countdown=reset?3:2;$('brief').hidden=true;$('dialog').hidden=true;$('hud').hidden=false;$('pause').hidden=false;$('notice').hidden=true;$('count').hidden=false;$('count').textContent=String(countdown);updateHUD();updatePose(.1,true);
}
function statsMarkup(){return '<div class="result-row"><span>Distance</span><b>'+distanceFormat(maxDistance)+'</b></div><div class="result-row"><span>Personal best</span><b>'+distanceFormat(best)+'</b></div><div class="result-row"><span>Hurdles avoided</span><b>'+hurdlesCleared+'</b></div><div class="result-row"><span>Gaps cleared</span><b>'+gapsCleared+'</b></div><div class="result-row"><span>Ride time</span><b>'+fmt(elapsed)+'</b></div>';}
function openDialog(kind,msg=''){
 clearInput();$('dialog').hidden=false;$('count').hidden=true;$('notice').hidden=true;$('resume').hidden=false;$('retry').hidden=false;$('resultStats').innerHTML='';
 if(kind==='paused'){mode='paused';$('dialogEyebrow').textContent='RUN PAUSED';$('dialogTitle').textContent='TAKE A BREATHER.';$('dialogText').textContent='Ready when you are.';$('resume').innerHTML='RESUME RIDE <span>▶</span>';$('retry').textContent='RESTART RIDE';}
 if(kind==='crash'){
  mode='crashed';$('dialogEyebrow').textContent='BIKE CONDITION · '+health+' / 3';$('dialogTitle').textContent='BACK ON THE BIKE.';$('dialogText').textContent=msg+' You have '+health+' '+(health===1?'chance':'chances')+' left.';$('resume').innerHTML='CONTINUE RIDE <span>▶</span>';$('retry').textContent='START A NEW RUN';
 }
 if(kind==='over'){
  mode='over';$('pause').hidden=true;const record=Math.floor(maxDistance)>best;saveBest();$('dialogEyebrow').textContent=record?'NEW PERSONAL BEST':'RUN OVER';$('dialogTitle').textContent='END OF THE RIDE.';$('dialogText').textContent=msg+' Your bike has no condition left.';$('resultStats').innerHTML=statsMarkup();$('resume').innerHTML='RIDE AGAIN <span>▶</span>';$('retry').hidden=true;
 }
}
function crash(msg,retryAt=s){
 if(mode!=='running')return;
 mode='crashing';health=Math.max(0,health-1);crashMsg=msg;crashTime=0;recoverAt=Math.max(0,retryAt);
 const failed=gap(s);if(failed)s=failed.a-.45;
 flight=null;hop=0;offset=clamp(offset,-width(s)/2+.6,width(s)/2-.6);latVel=0;speed=0;clearInput();notice('CRASH','RIDER DOWN','BIKE CONDITION '+health+' / 3',true);
}
function pause(){if(mode==='running'||mode==='countdown'){pausedFrom=mode;openDialog('paused');}else if(mode==='paused'){resumeRace();}}
function resumeRace(){
 if(mode==='paused'){mode=pausedFrom;$('dialog').hidden=true;$('count').hidden=mode!=='countdown';}
 else if(mode==='crashed')setRace(false,recoverAt);
 else if(mode==='over')setRace();
}
function menu(){saveBest();clearInput();mode='brief';s=0;offset=0;speed=0;latVel=0;steer=0;flight=null;hop=0;lean.rotation.set(0,0,0);ensureWorld(0);$('brief').hidden=false;$('hud').hidden=true;$('dialog').hidden=true;$('pause').hidden=true;updatePose(.1,true);renderer.render(scene,camera);}
$('start').onclick=()=>setRace();$('pause').onclick=pause;$('reset').onclick=()=>setRace();$('resume').onclick=resumeRace;$('retry').onclick=()=>setRace();$('menu').onclick=menu;
document.addEventListener('keydown',e=>{
 let k=e.key.toLowerCase();if(keymap[k]){if(mode==='running'||mode==='countdown'){e.preventDefault();if(keymap[k]!=='hop'||!e.repeat)inputs[keymap[k]]=true;}}
 if(k==='escape'||k==='p'){e.preventDefault();if(!e.repeat)pause();}
 if(k==='r'&&mode!=='brief'&&!e.repeat){e.preventDefault();setRace();}
});
document.addEventListener('keyup',e=>{let k=keymap[e.key.toLowerCase()];if(k&&k!=='hop')inputs[k]=false;});
window.addEventListener('pagehide',saveBest);
window.addEventListener('blur',()=>{if(mode==='running'||mode==='countdown')pause();else clearInput();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(mode==='running'||mode==='countdown'))pause();});
for(let el of document.querySelectorAll('.touch button')){
 let key=el.dataset.key;
 const up=e=>{e.preventDefault();if(key!=='hop')inputs[key]=false;el.classList.remove('active');};
 el.addEventListener('pointerdown',e=>{e.preventDefault();if(mode==='running'||mode==='countdown'){el.setPointerCapture(e.pointerId);inputs[key]=true;el.classList.add('active');}});
 el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);el.addEventListener('lostpointercapture',up);el.addEventListener('contextmenu',e=>e.preventDefault());
}
function physics(dt){
 if(mode==='countdown'){
  countdown-=dt;$('count').textContent=countdown>0?String(Math.ceil(countdown)):'GO!';
  if(countdown<=0){mode='running';noticeUntil=0;$('count').hidden=true;}return;
 }
 if(mode==='crashing'){
  crashTime+=dt;speed=0;if(crashTime>.55)openDialog(health>0?'crash':'over',crashMsg);return;
 }
 if(mode!=='running')return;
 elapsed+=dt;let pedal=inputs.pedal,brake=inputs.brake,turn=Number(inputs.right)-Number(inputs.left);steer=mix(steer,turn,clamp(dt*9,0,1));
 hopCooldown=Math.max(0,hopCooldown-dt);hop=Math.max(0,hop-dt);
 if(inputs.hop){if(!flight&&hopCooldown===0&&speed>4.5){hop=.64;hopCooldown=.92;}inputs.hop=false;}
 let accel=(stair(s)?1.26:1.48)+(pedal?3.5:0)-.067*speed-(brake?10.3:0);
 if(flight)accel=-.32;
 speed=clamp(speed+accel*dt,0,Math.min(21,18.4+difficulty(s)*.32));
 const prev=s,ds=speed*dt/Math.sqrt(1+slope(s)**2);s+=ds;maxDistance=Math.max(maxDistance,s);
 let curve=curvature(s),drift=clamp(-curve*speed*speed*.49,-8,8);
 let steeringAccel=steer*(6.9+speed*.14)-offset*(Math.abs(steer)<.1?.85:.15);
 latVel+=(steeringAccel+drift-latVel*3.1)*dt;if(flight)latVel*=Math.exp(-dt*2);offset+=latVel*dt;
 const boundary=width(s)/2-.43;
 if(Math.abs(offset)>boundary&&!flight){
  offset=Math.sign(offset)*boundary;latVel*=-.25;
  if(speed>14.5){let near=gapsNear(s).find(g=>g.a>s&&g.a-s<15);crash('You hit the alley wall at speed.',near?near.a-25:Math.max(0,s-2));return;}speed*=.70;
 }
 // Solid obstacles have collision volumes in exactly the same lateral
 // coordinates used by their visible meshes. Low rubble can be hopped.
 for(let o of obstaclesNear(s)){
  const hitAt=o.s-.47;
  if(o.s<=lastResolved||prev>=hitAt||s<hitAt)continue;
  lastResolved=o.s;
  let blocked=Math.abs(offset-o.l)<o.w/2+.31;
  if(blocked&&!(o.type==='rubble'&&hopHeight()>.35)){
   crash('You hit '+(o.type==='barrier'?'a barricade':o.type==='crates'?'stacked crates':'fallen debris')+'.',o.s+2.2);return;
  }
  hurdlesCleared++;noticeCustom='HURDLE CLEARED';noticeUntil=elapsed+1;
 }
 for(let g of gapsNear(s)){
  if(prev<g.a&&s>=g.a&&!flight){
   if(speed<g.min-.035){crash('Not enough speed for the gap. Reach '+g.label+' before takeoff.',g.a-26);return;}
   if(Math.abs(offset)>1.7){crash('You missed the landing line. Keep the bike centred.',g.a-26);return;}
   flight={g,takeY:trackY(g.a-.0001),entry:speed};hop=0;
  }
 }
 if(flight&&s>=flight.g.b){
  let g=flight.g;
  if(Math.abs(offset)>width(s)/2-.4){crash('You landed outside the alley.',g.a-26);return;}
  flight=null;if(g.a>lastGap){gapsCleared++;lastGap=g.a;}
  noticeCustom='GAP CLEARED';noticeUntil=elapsed+1.3;
 }
 // No distance cap and no finish condition; only depletion of bike
 // condition ends the challenge. New world districts stream ahead.
}
function animate(now){
 let raw=Math.min(.5,(now-last)/1000);last=now;let dt=Math.min(.08,raw||.016);
 // Fixed substeps keep controls predictable at modest frame rates.
 if(mode==='running'||mode==='countdown'||mode==='crashing'){let n=Math.max(1,Math.ceil(raw/.022));for(let i=0;i<n;i++)physics(raw/n);ensureWorld(s);updateHUD();if(mode==='running')updateNotice();}
 if(mode==='running'||mode==='countdown'||mode==='crashing')updatePose(dt);
 if(mode==='running'||mode==='countdown'||mode==='crashing'||mode==='brief'&&frames%30===0)renderer.render(scene,camera);
 if(quality===0){frameTime+=raw;frames++;if(frames>=100){let avg=frameTime/frames;frameTime=0;frames=0;if(avg>.034&&adaptive>.57){adaptive*=.85;resize();renderer.render(scene,camera);}}}
 requestAnimationFrame(animate);
}
ensureWorld(0);updatePose(.1,true);updateHUD();
renderer.render(scene,camera);$('loading').hidden=true;requestAnimationFrame(animate);
