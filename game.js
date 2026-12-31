import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const scene=new THREE.Scene();
scene.background=new THREE.Color(0xd9a766);
scene.fog=new THREE.Fog(0xd9a766,45,190);
const camera=new THREE.PerspectiveCamera(65,innerWidth/innerHeight,.1,300);
const renderer=new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;document.body.appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffe4bd,0x8a5834,2));
const sun=new THREE.DirectionalLight(0xffefcf,2.2);sun.position.set(-35,55,25);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);scene.add(sun);
const sandMat=new THREE.MeshStandardMaterial({color:0xc78a4b,roughness:1});
function height(x,z){return 1.7*Math.sin(x*.075+Math.sin(z*.035))*Math.cos(z*.065)+.65*Math.sin(x*.17+z*.09)+.25*Math.cos(z*.22-x*.11)}
const size=220,div=130,verts=[],indices=[];
for(let iz=0;iz<=div;iz++)for(let ix=0;ix<=div;ix++){let x=(ix/div-.5)*size,z=(iz/div-.5)*size;verts.push(x,height(x,z),z);if(ix<div&&iz<div){let a=iz*(div+1)+ix,b=a+1,c=a+div+1,d=c+1;indices.push(a,c,b,b,c,d)}}
const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geo.setIndex(indices);geo.computeVertexNormals();const ground=new THREE.Mesh(geo,sandMat);ground.receiveShadow=true;scene.add(ground);
const truck=new THREE.Group();scene.add(truck);
const bodyMat=new THREE.MeshStandardMaterial({color:0xeeeeea,roughness:.65}),dark=new THREE.MeshStandardMaterial({color:0x202329,roughness:.8}),glass=new THREE.MeshStandardMaterial({color:0x42606a,metalness:.25,roughness:.2});
function cube(parent,mat,x,y,z,sx,sy,sz){const m=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),mat);m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m}
cube(truck,bodyMat,0,.82,0,1.65,.55,3.05);cube(truck,bodyMat,0,1.35,.48,1.48,.72,1.45);cube(truck,glass,0,1.4,.49,1.5,.55,1.35);
cube(truck,dark,0,.56,-1.25,1.72,.18,.35);
const wheels=[];
for(const x of [-.88,.88])for(const z of [-.95,1.02]){const w=new THREE.Mesh(new THREE.CylinderGeometry(.39,.39,.27,18),dark);w.rotation.z=Math.PI/2;w.position.set(x,.42,z);w.castShadow=true;truck.add(w);wheels.push(w)}
truck.position.set(0,height(0,0)+.25,0);
const flag=new THREE.Group();const pole=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,4,8),new THREE.MeshStandardMaterial({color:0xeee5d4}));pole.position.y=2;flag.add(pole);const cloth=cube(flag,new THREE.MeshStandardMaterial({color:0x27713d,side:THREE.DoubleSide}),.48,3.45,0,.95,.48,.04);flag.position.set(7,height(7,-34),-34);scene.add(flag);
let speed=0,heading=0,steer=0,gas=false,brake=false;
let lateralDrift=0,bodyRoll=0,suspensionPhase=0;
const keys={};
const dustMat=new THREE.MeshBasicMaterial({color:0xd6a064,transparent:true,opacity:.48,depthWrite:false});
const dust=[];
for(let i=0;i<28;i++){const p=new THREE.Mesh(new THREE.SphereGeometry(.12+Math.random()*.18,6,5),dustMat);p.visible=false;scene.add(p);dust.push({mesh:p,life:0})}
let dustIndex=0;
addEventListener('keydown',e=>{keys[e.key.toLowerCase()]=true});addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false});
function hold(id,fn){const el=document.getElementById(id);el.addEventListener('pointerdown',e=>{e.preventDefault();fn(true);el.setPointerCapture(e.pointerId)});for(const ev of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(ev,()=>fn(false))}
hold('gas',v=>gas=v);hold('brake',v=>brake=v);hold('left',v=>{if(v)steer=-1;else if(steer===-1)steer=0});hold('right',v=>{if(v)steer=1;else if(steer===1)steer=0});
const speedEl=document.getElementById('speed');
let last=performance.now();
function animate(now){requestAnimationFrame(animate);const dt=Math.min((now-last)/1000,.04);last=now;
const forward=gas||keys['arrowup']||keys['w'],back=brake||keys['arrowdown']||keys['s'],left=keys['arrowleft']||keys['a']||steer<0,right=keys['arrowright']||keys['d']||steer>0;
if(forward)speed=Math.min(speed+dt*8,29);else if(back)speed=Math.max(speed-dt*20,-7);else speed*=Math.pow(.985,dt*60);
const turn=(right?1:0)-(left?1:0);heading+=turn*dt*(.65+Math.abs(speed)*.045)*Math.sign(speed||1);
truck.position.x-=Math.sin(heading)*speed*dt;truck.position.z-=Math.cos(heading)*speed*dt;truck.position.y=height(truck.position.x,truck.position.z)+.25;truck.rotation.y=heading;
wheels.forEach(w=>w.rotation.x+=speed*dt*2.4);
const target=new THREE.Vector3(truck.position.x+Math.sin(heading)*8,truck.position.y+5.3,truck.position.z+Math.cos(heading)*8);
camera.position.lerp(target,.09);camera.lookAt(truck.position.x,truck.position.y+1,truck.position.z);
speedEl.innerHTML=Math.round(Math.abs(speed)*3.6)+' <small>كم/س</small>';
renderer.render(scene,camera)}
requestAnimationFrame(animate);
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
document.getElementById('loading').remove();