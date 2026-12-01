// ── Arrow cursor + glow trail ─────────────────────────────────────────────
var cur = document.getElementById('cursor');
var TRAIL_COUNT = 10;
var trail = [];
var trailPos = [];
for (var ti = 0; ti < TRAIL_COUNT; ti++) {
  var td = document.createElement('div');
  td.className = 'trail-dot';
  var frac = 1 - ti / TRAIL_COUNT;
  td.style.width = td.style.height = (4 + frac * 5) + 'px';
  td.style.opacity = (frac * 0.55).toFixed(2);
  td.style.background = ti < 4 ? 'var(--accent)' : 'var(--accent3)';
  td.style.filter = 'blur(' + (ti * 0.3) + 'px)';
  document.body.appendChild(td);
  trail.push(td);
  trailPos.push({x: -100, y: -100});
}
var cmx = -100, cmy = -100;
document.addEventListener('mousemove', function(e) {
  cmx = e.clientX; cmy = e.clientY;
  cur.style.left = cmx + 'px'; cur.style.top = cmy + 'px';
});
(function animTrail() {
  trailPos[0].x += (cmx - trailPos[0].x) * 0.35;
  trailPos[0].y += (cmy - trailPos[0].y) * 0.35;
  for (var ti = 1; ti < TRAIL_COUNT; ti++) {
    trailPos[ti].x += (trailPos[ti-1].x - trailPos[ti].x) * 0.4;
    trailPos[ti].y += (trailPos[ti-1].y - trailPos[ti].y) * 0.4;
  }
  for (var ti = 0; ti < TRAIL_COUNT; ti++) {
    trail[ti].style.left = trailPos[ti].x + 'px';
    trail[ti].style.top  = trailPos[ti].y + 'px';
  }
  requestAnimationFrame(animTrail);
})();
document.querySelectorAll('a,button').forEach(function(el){
  el.addEventListener('mouseenter', function(){ cur.classList.add('hover'); });
  el.addEventListener('mouseleave', function(){ cur.classList.remove('hover'); });
});

// ── Navbar ────────────────────────────────────────────────────────────────
var nb=document.getElementById('navbar');
window.addEventListener('scroll',function(){nb.classList.toggle('scrolled',window.scrollY>50);});

// ── Scroll reveal ─────────────────────────────────────────────────────────
var robs=new IntersectionObserver(function(es){es.forEach(function(e,i){if(e.isIntersecting){setTimeout(function(){e.target.classList.add('visible');},i*100);robs.unobserve(e.target);}});},{threshold:.12});
document.querySelectorAll('.reveal').forEach(function(r){robs.observe(r);});

// ── Three.js: load dynamically then init ──────────────────────────────────
var threeScript = document.createElement('script');
threeScript.src = 'https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js';
threeScript.onload = function() { initBlob(); };
document.head.appendChild(threeScript);

function initBlob() {
  var canvas = document.getElementById('three-canvas');
  var W = window.innerWidth, H = window.innerHeight;

  var renderer = new THREE.WebGLRenderer({canvas:canvas, alpha:true, antialias:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  renderer.setSize(W,H);

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(55, W/H, 0.1, 1000);
  camera.position.z = 24;

  // ── Blob ──
  var geo = new THREE.IcosahedronGeometry(5.5, 5);
  var pa = geo.attributes.position;
  var vc = pa.count;
  var orig = new Float32Array(pa.array);
  var px=new Float32Array(vc), py=new Float32Array(vc), pz=new Float32Array(vc);
  for(var i=0;i<vc;i++){px[i]=Math.random()*6.28;py[i]=Math.random()*6.28;pz[i]=Math.random()*6.28;}

  var bmat = new THREE.MeshLambertMaterial({color:0x5B4FE8,emissive:0x1a0550,specular:0xffffff,shininess:100,transparent:true,opacity:0.9,side:THREE.DoubleSide});
  var blob = new THREE.Mesh(geo, bmat);
  blob.position.set(6,0,0);
  scene.add(blob);

  var wmat = new THREE.MeshBasicMaterial({color:0x9B8AFB,wireframe:true,transparent:true,opacity:0.14});
  var wgeo = new THREE.IcosahedronGeometry(5.65,5);
  var wire = new THREE.Mesh(wgeo,wmat);
  wire.position.set(6,0,0);
  scene.add(wire);

  // ── Rings ──
  var r1 = new THREE.Mesh(new THREE.TorusGeometry(8,.07,8,80),new THREE.MeshBasicMaterial({color:0x06B6D4,transparent:true,opacity:0.4}));
  r1.position.set(6,0,0); r1.rotation.x=1.1; scene.add(r1);
  var r2 = new THREE.Mesh(new THREE.TorusGeometry(9.2,.045,8,80),new THREE.MeshBasicMaterial({color:0xEC4899,transparent:true,opacity:0.28}));
  r2.position.set(6,0,0); r2.rotation.x=0.8; r2.rotation.z=0.5; scene.add(r2);

  // ── Lights ──
  scene.add(new THREE.AmbientLight(0xffffff,0.5));
  var pl1=new THREE.PointLight(0x6366F1,5,80); pl1.position.set(16,12,10); scene.add(pl1);
  var pl2=new THREE.PointLight(0xEC4899,3,80); pl2.position.set(-10,-8,6); scene.add(pl2);
  var pl3=new THREE.PointLight(0x06B6D4,2,80); pl3.position.set(6,18,-4); scene.add(pl3);

  // ── Mouse ──
  var mx=0,my=0,tx=0,ty=0;
  function onPt(cx,cy){mx=(cx/window.innerWidth-.5)*2;my=-(cy/window.innerHeight-.5)*2;}
  document.addEventListener('mousemove',function(e){onPt(e.clientX,e.clientY);});
  document.addEventListener('touchmove',function(e){onPt(e.touches[0].clientX,e.touches[0].clientY);},{passive:true});

  function n3(a,b,c){return Math.sin(a)*Math.cos(b)*Math.sin(c);}

  var t=0;
  function animate(){
    requestAnimationFrame(animate);
    t+=.007;
    tx+=(mx-tx)*.06; ty+=(my-ty)*.06;

    var pull=Math.sqrt(tx*tx+ty*ty);
    var str=0.8+pull*1.5;
    var pos=pa.array;

    for(var i=0;i<vc;i++){
      var ox=orig[i*3],oy=orig[i*3+1],oz=orig[i*3+2];
      var len=Math.sqrt(ox*ox+oy*oy+oz*oz);
      var nx=ox/len,ny=oy/len,nz=oz/len;
      var wave = n3(nx*2.2+px[i]+t*.7,ny*1.9+py[i]+t*.5,nz*2.5+pz[i]+t*.6)*str
               + n3(nx*3.6+t*.4,ny*3.3+t*.3,nz*3.9)*.3;
      var pull2=(nx*tx+ny*ty)*1.9;
      var r=5.5+wave*1.15+pull2;
      pos[i*3]=nx*r; pos[i*3+1]=ny*r; pos[i*3+2]=nz*r;
    }
    pa.needsUpdate=true;
    geo.computeVertexNormals();

    blob.rotation.y=t*.15+tx*.5; blob.rotation.x=t*.07+ty*.35;
    wire.rotation.copy(blob.rotation);
    r1.rotation.z=t* 1.22; r1.rotation.y=t*.91;
    r2.rotation.y=-t*1.16; r2.rotation.z=t*1.07;
    pl1.position.x=6+Math.sin(t*.6)*12; pl1.position.y=Math.cos(t*.4)*10;
    pl2.position.x=6+Math.cos(t*.35)*12; pl2.position.y=Math.sin(t*.55)*10;

    var h=(0.66+tx*.06+t*.009)%1;
    bmat.color.setHSL(h,0.82,0.58);
    bmat.emissive.setHSL(h,0.9,0.1);

    renderer.render(scene,camera);
  }
  animate();

  window.addEventListener('resize',function(){
    var W=window.innerWidth,H=window.innerHeight;
    camera.aspect=W/H; camera.updateProjectionMatrix();
    renderer.setSize(W,H);
  });
}
