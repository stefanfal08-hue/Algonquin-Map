{
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const km=m=>m>=1000?(m/1000).toFixed(1)+' km':Math.round(m)+' m';
const hm=h=>{const m=Math.round(h*60);return Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+' min';};
const store={get:k=>{try{return localStorage.getItem(k);}catch(e){return null;}},set:(k,v)=>{try{localStorage.setItem(k,v);}catch(e){}}};

// Parks this app knows about. Add more later as new data files.
const PARKS={algonquin:{id:'algonquin',file:'algonquin.js',title:'Algonquin canoe map'}};
const PARK=PARKS.algonquin;

// ---------- theme ----------
let night=store.get('night')==='1';
function applyTheme(){document.body.classList.toggle('night',night);document.documentElement.classList.toggle('night',night);$('#nightBtn').textContent=night?'Day':'Night';$('#nightBtn').setAttribute('aria-pressed',night);
 document.querySelector('meta[name=theme-color]').content=night?'#1c2420':'#dfe9c6';if(D)restyle();}
$('#nightBtn').onclick=()=>{night=!night;store.set('night',night?'1':'0');applyTheme();};
const css=n=>getComputedStyle(document.body).getPropertyValue(n).trim();

// ---------- map ----------
// iOS 26.1+ home-screen apps get a viewport that stops short of the bottom of the screen; the home bar is then
// outside the page, so bottom controls don't need the home-bar gap
(function(){const st=window.navigator.standalone||matchMedia('(display-mode: standalone)').matches;
 if(st&&Math.max(screen.width,screen.height)-Math.max(innerWidth,innerHeight)>=40)document.documentElement.classList.add('shortvp');})();
const map=L.map('map',{zoomControl:false,attributionControl:true,minZoom:8,maxZoom:17,zoomSnap:0.5,renderer:L.svg({padding:0.4})});
map.attributionControl.setPrefix(false).addAttribution('© OpenStreetMap contributors · Ontario MNR (OGL-Ontario)');
L.control.zoom({position:'bottomright'}).addTo(map);
// ---------- my location (GPS works without cell signal) ----------
let meMark=null,meCirc=null,meLL=null,meAcc=0,watchId=null,follow=false,meTime=0;
const LocCtl=L.Control.extend({options:{position:'bottomright'},onAdd(){
 const d=L.DomUtil.create('div','leaflet-bar locbtn');
 const a=L.DomUtil.create('a','',d);a.href='#';a.title='Show my location';a.setAttribute('role','button');a.setAttribute('aria-label','Show my location');
 a.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>';
 L.DomEvent.disableClickPropagation(d);L.DomEvent.on(a,'click',e=>{L.DomEvent.preventDefault(e);locTap();});
 this._d=d;return d;}});
const locCtl=new LocCtl().addTo(map);
function locState(){const d=locCtl._d;d.classList.toggle('on',watchId!==null);d.classList.toggle('follow',follow);}
function locTap(){
 if(!('geolocation' in navigator)){hint('This device can\'t share its location',3000);return;}
 if(watchId===null){startLoc(true);}
 else if(!follow&&meLL){follow=true;map.setView(meLL,Math.max(map.getZoom(),14));}
 else{stopLoc();}
 locState();
}
function startLoc(fly){
 follow=!!fly;hint('Finding you… (GPS can take a minute without signal)');
 watchId=navigator.geolocation.watchPosition(p=>{
  const first=!meLL;meLL=[p.coords.latitude,p.coords.longitude];meAcc=p.coords.accuracy;meTime=Date.now();
  if(!meMark){meMark=L.marker(meLL,{pane:'route',interactive:false,icon:L.divIcon({className:'',html:'<div class="me"></div>',iconSize:[20,20],iconAnchor:[10,10]})}).addTo(map);
   meCirc=L.circle(meLL,{radius:meAcc,pane:'route',color:'#1a73e8',weight:1,fillColor:'#1a73e8',fillOpacity:.12,interactive:false}).addTo(map);}
  else{meMark.setLatLng(meLL);meCirc.setLatLng(meLL).setRadius(meAcc);}
  meMark.getElement()&&meMark.getElement().firstChild.classList.remove('stale');
  if(first){hint('');const b=D&&D.bounds;
   if(b&&(meLL[0]<b[0]-0.05||meLL[0]>b[2]+0.05||meLL[1]<b[1]-0.05||meLL[1]>b[3]+0.05)){hint("You're outside the park, so the map can't show you yet",4000);follow=false;}
  }
  if(follow&&D)map.setView(meLL,first?Math.max(map.getZoom(),14):map.getZoom());
  locState();
 },err=>{
  if(err.code===1){hint('Location is off for this app. Turn it on in Settings → Privacy → Location Services → Safari Websites.',6000);stopLoc();}
  else hint('Still looking for GPS… try somewhere with open sky',4000);
 },{enableHighAccuracy:true,maximumAge:10000,timeout:60000});
 locState();
}
function stopLoc(){if(watchId!==null)navigator.geolocation.clearWatch(watchId);watchId=null;follow=false;
 if(meMark){map.removeLayer(meMark);map.removeLayer(meCirc);meMark=meCirc=null;}meLL=null;locState();}
map.on('dragstart',()=>{if(follow){follow=false;locState();}});
setInterval(()=>{if(meMark&&Date.now()-meTime>120000&&meMark.getElement())meMark.getElement().firstChild.classList.add('stale');},15000);
L.control.scale({imperial:false,position:'bottomright'}).addTo(map);
const panes=[['lakes',300],['mask',360],['lines',400],['marks',450],['labels',500],['route',550]];
for(const [n,z] of panes){map.createPane(n).style.zIndex=z;}
map.getPane('mask').style.pointerEvents='none';map.getPane('labels').style.pointerEvents='none';
const canvasLines=L.canvas({pane:'lines',padding:0.4,tolerance:8});
const canvasLakes=L.canvas({pane:'lakes',padding:0.4});
const tiles={
 topo:L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',{maxZoom:17,attribution:'© OpenTopoMap (CC-BY-SA)'}),
 sat:L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Imagery © Esri'})
};
let curTile=null;
$('#base').onchange=e=>{if(curTile)map.removeLayer(curTile);curTile=tiles[e.target.value]||null;
 if(curTile){curTile.addTo(map);map.removeLayer(G.lakes);map.removeLayer(G.rivers);}else{G.lakes.addTo(map);G.rivers.addTo(map);}};

// ---------- layers ----------
const LAYERS=[
 {k:'paddle',label:'Canoe routes (paddle)',on:true},
 {k:'portage',label:'Portages + lengths',on:true},
 {k:'camp',label:'Campsites',on:true},
 {k:'access',label:'Access points',on:true},
 {k:'putin',label:'Portage landings / put-ins',on:false},
 {k:'cabin',label:'Ranger cabins & shelters',on:true},
 {k:'lookout',label:'Lookouts',on:true},
 {k:'water',label:'Rapids, falls & dams',on:true},
 {k:'trail',label:'Hiking trails',on:false},
 {k:'trailhead',label:'Trailheads',on:false},
 {k:'historic',label:'Historic sites',on:false},
 {k:'labels',label:'Lake names',on:true}
];
try{const saved=JSON.parse(store.get('layers')||'{}');for(const l of LAYERS)if(l.k in saved)l.on=saved[l.k];}catch(e){}
const G={};for(const l of LAYERS)G[l.k]=L.layerGroup();
G.lakes=L.layerGroup();G.rivers=L.layerGroup();G.mask=L.layerGroup();G.tags=L.layerGroup();
const TYPE={paddle:'Canoe route',portage:'Portage',camp:'Campsite',access:'Access point',putin:'Portage landing / put-in',cabin:'Cabin / shelter',lookout:'Lookout',water:'Rapids / falls / dam',trail:'Hiking trail',trailhead:'Trailhead',historic:'Historic site',lake:'Lake'};
const ICON={
 camp:c=>`<svg width="12" height="12" viewBox="0 0 10 10"><path d="M5 .6L9.4 9.4H.6Z" fill="${c.camp}" stroke="${night?'#000':'#3a2a10'}" stroke-width=".8"/></svg>`,
 access:()=>`<svg width="16" height="16" viewBox="0 0 16 16"><rect x="1" y="1" width="14" height="14" rx="3" fill="#2f9e44" stroke="#fff" stroke-width="1.5"/><path d="M4 10.5h8M5.5 10.5l2.5-5 2.5 5" stroke="#fff" stroke-width="1.6" fill="none"/></svg>`,
 putin:()=>`<svg width="8" height="8"><circle cx="4" cy="4" r="3" fill="#8ce99a" stroke="#2b8a3e" stroke-width="1"/></svg>`,
 cabin:()=>`<svg width="14" height="14" viewBox="0 0 14 14"><path d="M1 7L7 1.5 13 7V13H1Z" fill="#7b4b2a" stroke="#fff" stroke-width="1.2"/></svg>`,
 lookout:()=>`<svg width="14" height="14" viewBox="0 0 14 14"><circle cx="7" cy="7" r="5.5" fill="#9c36b5" stroke="#fff" stroke-width="1.5"/><circle cx="7" cy="7" r="2" fill="#fff"/></svg>`,
 water:()=>`<svg width="12" height="12" viewBox="0 0 12 12"><path d="M6 1L11 6 6 11 1 6Z" fill="#0b7285" stroke="#fff" stroke-width="1.2"/></svg>`,
 trailhead:()=>`<svg width="12" height="12"><circle cx="6" cy="6" r="5" fill="#c2255c" stroke="#fff" stroke-width="1.5"/></svg>`,
 historic:()=>`<svg width="12" height="12"><rect x="1" y="1" width="10" height="10" fill="#495057" stroke="#fff" stroke-width="1.5"/></svg>`
};
const SIZE={camp:12,access:16,putin:8,cabin:14,lookout:14,water:12,trailhead:12,historic:12};
function legendIcon(k){
 if(k==='paddle')return `<span class="sw" style="border-top:3px dashed var(--paddle)"></span>`;
 if(k==='portage')return `<span class="sw" style="border-color:var(--port)"></span>`;
 if(k==='trail')return `<span class="sw" style="border-color:#c2255c"></span>`;
 if(k==='labels')return `<span class="dot" style="font:italic 600 13px 'Archivo Narrow';color:var(--lab);width:auto">Aa</span>`;
 return `<span class="dot">${ICON[k]({camp:css('--camp')})}</span>`;
}
let counts={};
function renderLayers(){
 $('#layers').innerHTML=LAYERS.map(l=>`<label class="ly"><input type="checkbox" data-k="${l.k}" ${l.on?'checked':''}>${legendIcon(l.k)}${esc(l.label)}<span class="n">${counts[l.k]||''}</span></label>`).join('');
 $('#layers').querySelectorAll('input').forEach(cb=>cb.onchange=()=>{const l=LAYERS.find(x=>x.k===cb.dataset.k);l.on=cb.checked;
  store.set('layers',JSON.stringify(Object.fromEntries(LAYERS.map(x=>[x.k,x.on]))));syncLayers();});
}
function syncLayers(){
 for(const l of LAYERS){const g=G[l.k];if(l.on&&!map.hasLayer(g))g.addTo(map);if(!l.on&&map.hasLayer(g))map.removeLayer(g);}
 updateLabels();
}

// ---------- drawing ----------
function inRing(p,r){let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a[0]>p[0])!==(b[0]>p[0])&&p[1]<(b[1]-a[1])*(p[0]-a[0])/(b[0]-a[0])+a[1])c=!c;}return c;}
let D=null,NET=null,GR=null,searchIdx=[],lakeLabels=[],tagMarks=[];
const lakeShapes=[],riverLines=[],paddleLines=[],portLines=[],trailLines=[];
function draw(){
 const c={camp:css('--camp')};
 // park mask + outline
 const world=[[-89,-179],[-89,179],[89,179],[89,-179]];
 const outer=D.boundary.o.map(Core.pts),inner=D.boundary.i.map(Core.pts);
 if(outer.length){
  G.mask.addLayer(L.polygon([world,...outer],{pane:'mask',stroke:false,fillOpacity:.5,interactive:false,className:'maskfill'}));
  G.mask.addLayer(L.polygon([...outer,...inner],{pane:'mask',fill:false,weight:3,dashArray:'10 6',interactive:false,className:'parkline'}));
  const b=L.polygon(outer).getBounds();
  G.mask.addLayer(L.marker([b.getNorth()-0.03,b.getCenter().lng],{pane:'labels',interactive:false,icon:L.divIcon({className:'pname',html:esc(D.name),iconSize:null})}));
 }
 G.mask.addTo(map);
 // lakes
 for(const lk of D.lakes){
  const shp=L.polygon(lk.r.map(p=>p.map(Core.pts)),{renderer:canvasLakes,weight:.8,fillOpacity:1,smoothFactor:1});
  shp.bindPopup(()=>lakePopup(lk),{maxWidth:300});
  lakeShapes.push(shp);G.lakes.addLayer(shp);
  if(lk.n){lakeLabels.push({lk,m:L.marker(lk.l,{pane:'labels',interactive:false,icon:L.divIcon({className:'lab'+(lk.a>800?' big':''),html:esc(lk.n),iconSize:null})})});
   searchIdx.push({name:lk.n,kind:'lake',ll:lk.l,open:()=>L.popup({maxWidth:300}).setLatLng(lk.l).setContent(lakePopup(lk)).openOn(map)});}
 }
 G.lakes.addTo(map);
 for(const r of D.rivers){const pl=L.polyline(Core.pts(r.g),{renderer:canvasLakes,weight:2,interactive:false});riverLines.push(pl);G.rivers.addLayer(pl);}
 G.rivers.addTo(map);
 // canoe network
 NET=D.net.map(w=>{const g=Core.pts(w.g);return {k:w.k,n:w.n,L:w.L,nd:w.nd,g,len:Core.lenOf(g)};});
 for(const w of NET){
  const isP=w.k==='p';
  const pl=L.polyline(w.g,isP?{renderer:canvasLines,weight:3.2}:{renderer:canvasLines,weight:1.6,dashArray:'4 5',opacity:.9});
  const mid=w.g[Math.floor(w.g.length/2)];
  pl.bindPopup(()=>popupHtml(w.n,isP?'portage':'paddle',isP?(w.L?'signed '+w.L+' m · ':'')+'measured '+km(w.len):km(w.len),mid));
  (isP?portLines:paddleLines).push(pl);G[isP?'portage':'paddle'].addLayer(pl);counts[isP?'portage':'paddle']=(counts[isP?'portage':'paddle']||0)+1;
  if(isP&&w.len>=60){tagMarks.push({len:w.len,m:L.marker(mid,{pane:'labels',interactive:false,icon:L.divIcon({className:'pt',html:`<span>${esc(w.L?w.L+'m':Math.round(w.len/5)*5+'m')}</span>`,iconSize:null})})});}
  if(w.n)searchIdx.push({name:w.n,kind:isP?'portage':'paddle',ll:mid,open:()=>pl.openPopup(mid)});
 }
 // trails
 for(const t of D.trails){const pl=L.polyline(t.g.map(Core.pts),{renderer:canvasLines,weight:2.5,color:'#c2255c',opacity:.85});
  const cc=pl.getBounds().getCenter();pl.bindPopup(()=>popupHtml(t.n,'trail','',[cc.lat,cc.lng]));G.trail.addLayer(pl);counts.trail=(counts.trail||0)+1;
  searchIdx.push({name:t.n,kind:'trail',ll:[cc.lat,cc.lng],open:()=>pl.openPopup(cc)});}
 // points (access points outside the park only if within ~3 km of the boundary)
 const edge=[];for(const r of outer)for(let i=0;i<r.length;i+=3)edge.push(r[i]);
 const nearPark=ll=>edge.some(e=>Math.abs(e[0]-ll[0])<0.03&&Math.abs(e[1]-ll[1])<0.045&&Core.hav(e,ll)<3000);
 const inPark=ll=>outer.some(r=>inRing(ll,r));
 for(const p of D.pois){
  if(!ICON[p.k])continue;
  if(p.k==='access'&&!inPark(p.ll)&&!nearPark(p.ll))continue;counts[p.k]=(counts[p.k]||0)+1;
  const s=SIZE[p.k];
  const m=L.marker(p.ll,{pane:'marks',icon:L.divIcon({className:'',html:ICON[p.k](c),iconSize:[s,s],iconAnchor:[s/2,s/2]}),keyboard:false});
  m.bindPopup(()=>popupHtml(p.n,p.k,p.x,p.ll));p.m=m;G[p.k].addLayer(m);
  if(p.n)searchIdx.push({name:p.n,kind:p.k,ll:p.ll,open:()=>m.openPopup()});
 }
 counts.labels=lakeLabels.length;
 GR=Core.buildGraph(NET);
 restyle();renderLayers();syncLayers();
}
function restyle(){
 const v={lake:css('--lake'),shore:css('--shore'),river:css('--river'),paddle:css('--paddle'),port:css('--port'),camp:css('--camp'),mask:css('--mask'),bar:css('--bar')};
 for(const s of lakeShapes)s.setStyle({color:v.shore,fillColor:v.lake});
 for(const r of riverLines)r.setStyle({color:v.river});
 for(const p of paddleLines)p.setStyle({color:v.paddle});
 for(const p of portLines)p.setStyle({color:v.port});
 G.mask.eachLayer(l=>{if(l.setStyle)l.setStyle(l.options.fill===false?{color:night?'#cfe8d6':v.bar}:{fillColor:v.mask});});
 for(const p of D.pois)if(p.k==='camp'&&p.m)p.m.setIcon(L.divIcon({className:'',html:ICON.camp(v),iconSize:[12,12],iconAnchor:[6,6]}));
 drawRoute();
}
// show lake names and portage tags by zoom, only in view
function updateLabels(){
 if(!D)return;
 const z=map.getZoom(),b=map.getBounds().pad(0.2);
 const minA=z<9.5?3000:z<10.5?600:z<11.5?120:z<12.5?25:z<13.5?5:0;
 const showL=LAYERS.find(l=>l.k==='labels').on;
 for(const o of lakeLabels){const on=showL&&o.lk.a>=minA&&b.contains(o.lk.l);if(on&&!map.hasLayer(o.m))o.m.addTo(map);else if(!on&&map.hasLayer(o.m))map.removeLayer(o.m);}
 const showT=LAYERS.find(l=>l.k==='portage').on,minT=z<11.5?99999:z<12.5?400:z<13.5?100:0;
 for(const o of tagMarks){const on=showT&&o.len>=minT&&b.contains(o.m.getLatLng());if(on&&!map.hasLayer(o.m))o.m.addTo(map);else if(!on&&map.hasLayer(o.m))map.removeLayer(o.m);}
 // campsites and put-ins are noise when zoomed far out
 const far=z<10;for(const k of ['camp','putin']){const l=LAYERS.find(x=>x.k===k);const want=l.on&&!far;if(want&&!map.hasLayer(G[k]))G[k].addTo(map);if(!want&&map.hasLayer(G[k]))map.removeLayer(G[k]);}
}
map.on('zoomend moveend',updateLabels);

// ---------- popups ----------
const GAME=/trout|bass|pike|walleye|splake|muskellunge|perch|whitefish|cisco|herring/i;
function lakePopup(lk){
 const facts=[];
 if(lk.a)facts.push(`<div><b>${lk.a>=100?Math.round(lk.a):lk.a}</b><span>hectares</span></div>`);
 if(lk.d!=null)facts.push(`<div><b>${lk.d} m</b><span>max depth</span></div>`);
 if(lk.md!=null)facts.push(`<div><b>${lk.md} m</b><span>avg depth</span></div>`);
 let fish='';
 if(lk.f){const sp=lk.f.split(',').map(s=>s.trim()).filter(Boolean).sort((a,b)=>(GAME.test(b)-GAME.test(a))||a.localeCompare(b));
  fish=`<div class="small">Fish recorded (${sp.length})</div><div class="fish">${sp.map(s=>`<span class="${GAME.test(s)?'game':''}">${esc(s)}</span>`).join('')}</div>
  <div class="small">Species found in past surveys. A fish not listed may still be there.</div>`;}
 else if(lk.f==='')fish='<div class="small">No fish species on record for this lake.</div>';
 else fish='<div class="small">No fish survey data for this lake.</div>';
 const therm=lk.t==='Cold'?'Cold-water lake (trout habitat)':lk.t==='Warm'?'Warm-water lake':lk.t==='Cool'?'Cool-water lake':'';
 return `<h3>${esc(lk.n||'Unnamed lake')}</h3><div class="t">Lake${therm?' · '+therm:''}</div>${facts.length?`<div class="facts">${facts.join('')}</div>`:''}${fish}
  <button data-a="A" data-ll="${lk.l}">Start here</button><button data-a="B" data-ll="${lk.l}">End here</button>`;
}
function popupHtml(name,kind,extra,ll){
 return `<h3>${esc(name||TYPE[kind])}</h3><div class="t">${esc(TYPE[kind])}${extra?' · '+esc(extra):''}</div>
  <button data-a="A" data-ll="${ll[0]},${ll[1]}">Start here</button><button data-a="B" data-ll="${ll[0]},${ll[1]}">End here</button>`;
}
map.on('popupopen',e=>{
 e.popup.getElement().querySelectorAll('button[data-a]').forEach(b=>b.onclick=()=>{
  const ll=b.dataset.ll.split(',').map(Number);setPoint(b.dataset.a,L.latLng(ll[0],ll[1]));map.closePopup();});
});

// ---------- search ----------
$('#q').oninput=()=>{
 const q=$('#q').value.trim().toLowerCase();
 if(q.length<2){$('#results').innerHTML='';return;}
 if(!D){$('#results').innerHTML='<li><small>Still loading…</small></li>';return;}
 const rank=s=>{const n=s.name.toLowerCase();return (n===q||n===q+' lake'?0:n.startsWith(q)?1:2)+(s.kind==='lake'?0:.5);};
 const hits=searchIdx.filter(s=>s.name.toLowerCase().includes(q)).sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name)).slice(0,40);
 $('#results').innerHTML=hits.length?hits.map((h,i)=>`<li data-i="${i}">${esc(h.name)}<br><small>${esc(TYPE[h.kind])}</small></li>`).join(''):'<li><small>No match in the park data.</small></li>';
 $('#results').querySelectorAll('li[data-i]').forEach(li=>li.onclick=()=>{
  const h=hits[+li.dataset.i];document.body.classList.remove('open');$('#q').blur();
  map.setView(h.ll,h.kind==='lake'?13:14);setTimeout(h.open,250);
 });
};

// ---------- route planner ----------
let pick=null,pts={A:null,B:null},mk={A:null,B:null},routeLayer=L.layerGroup().addTo(map),lastRoute=null;
const hint=(t,ms)=>{$('#hint').textContent=t;$('#hint').style.display=t?'block':'none';if(ms)setTimeout(()=>hint(''),ms);};
$('#setA').onclick=()=>{pick='A';hint('Tap the map where you want to start');document.body.classList.remove('open');};
$('#setMe').onclick=()=>{document.body.classList.remove('open');
 if(meLL){setPoint('A',L.latLng(meLL[0],meLL[1]));return;}
 if(!('geolocation' in navigator)){hint('This device can\'t share its location',3000);return;}
 if(watchId===null)startLoc(true);
 const t=setInterval(()=>{if(meLL){clearInterval(t);setPoint('A',L.latLng(meLL[0],meLL[1]));}},500);setTimeout(()=>clearInterval(t),90000);
};
$('#setB').onclick=()=>{pick='B';hint('Tap the map where you want to end');document.body.classList.remove('open');};
$('#clearR').onclick=()=>{pts={A:null,B:null};['A','B'].forEach(k=>{if(mk[k])map.removeLayer(mk[k]);mk[k]=null;});lastRoute=null;$('#aTxt').textContent=$('#bTxt').textContent='Not set';drawRoute();showRoute();};
map.on('click',e=>{document.body.classList.remove('open');if(pick){setPoint(pick,e.latlng);pick=null;hint('');}});
function setPoint(which,latlng){
 if(!GR){hint('Map is still loading',2000);return;}
 const n=Core.nearest(GR,[latlng.lat,latlng.lng],3000);
 if(!n){hint('No canoe route within 3 km of that spot',2500);return;}
 pts[which]=n.id;const ll=GR.C.get(n.id);
 if(mk[which])map.removeLayer(mk[which]);
 mk[which]=L.marker(ll,{pane:'route',icon:L.divIcon({className:'pin',html:`<div style="background:${which==='A'?'#2f9e44':'#c92a2a'}">${which}</div>`,iconSize:[28,28],iconAnchor:[14,14]})}).addTo(map);
 $(which==='A'?'#aTxt':'#bTxt').textContent=nearName(ll)+(n.d>50?` (snapped ${Math.round(n.d)} m)`:'');
 calc();
}
function nearName(ll){
 let best=null,bd=2500;
 for(const s of searchIdx){const d=Core.hav(ll,s.ll)*(s.kind==='lake'?0.6:1);if(d<bd){bd=d;best=s;}}
 return best?'near '+best.name:ll[0].toFixed(4)+', '+ll[1].toFixed(4);
}
['pen','carry','spd','wspd'].forEach(id=>$('#'+id).onchange=calc);
function calc(){
 lastRoute=null;
 if(pts.A!=null&&pts.B!=null){lastRoute=Core.route(GR,NET,pts.A,pts.B,+$('#pen').value)||'none';}
 drawRoute();showRoute();
 if(lastRoute&&lastRoute!=='none'){map.fitBounds(L.latLngBounds(lastRoute.legs.flatMap(l=>l.path)),{padding:[40,40]});document.body.classList.add('hasRoute');}
}
function drawRoute(){
 routeLayer.clearLayers();const r=lastRoute;if(!r||r==='none')return;
 for(const l of r.legs)L.polyline(l.path,{pane:'route',color:night?'#000':'#fff7c2',weight:l.kind==='portage'?11:9,opacity:.8,interactive:false}).addTo(routeLayer);
 for(const l of r.legs)L.polyline(l.path,{pane:'route',color:l.kind==='portage'?(night?'#ffb36b':'#b02a1e'):(night?'#ffe066':'#0b4f7c'),weight:l.kind==='portage'?5:4,interactive:false}).addTo(routeLayer);
}
function showRoute(){
 const r=lastRoute;document.body.classList.toggle('hasRoute',!!(r&&r!=='none'));
 if(!r){$('#route').innerHTML='<p class="note">Tap “Pick start”, then tap the map. Or open any lake or campsite and use “Start here” / “End here”.</p>';$('#card').innerHTML='';return;}
 if(r==='none'){$('#route').innerHTML='<p class="note">No connected route found between those points in the map data. Try a spot on a nearby lake.</p>';return;}
 const t=Core.tripTime(r,+$('#spd').value||4,+$('#wspd').value||3,+$('#carry').value);
 let i=0;
 $('#route').innerHTML=`<div class="big">
  <div><strong>${km(r.paddle)}</strong><span>paddling</span></div>
  <div><strong>${r.portN}</strong><span>portages</span></div>
  <div><strong>${km(r.portM)}</strong><span>total portage</span></div>
  <div><strong>${hm(t)}</strong><span>moving time, approx.</span></div></div>
  <p class="note">Longest portage ${km(r.longest)}. Time counts each portage walked ${+$('#carry').value===3?'three times (double carry)':'once'} plus 10 min per portage to load and unload. Lengths are measured along the map lines, so they differ a little from the signs.</p>
  <ol class="legs">${r.legs.map(l=>l.kind==='portage'?`<li class="p">Portage ${++i}: ${l.signed?esc(l.signed)+' m signed':km(l.len)}${l.names.length?' · '+esc(l.names[0]):''}</li>`:`<li>Paddle ${km(l.len)}</li>`).join('')}</ol>`;
 $('#card').innerHTML=`<strong>${esc($('#aTxt').textContent.replace(/^near /,'').replace(/ \(snapped.*$/,''))} → ${esc($('#bTxt').textContent.replace(/^near /,'').replace(/ \(snapped.*$/,''))}</strong><br>
  ${km(r.paddle)} paddling · ${r.portN} portages (${km(r.portM)})<br>Longest portage ${km(r.longest)} · approx. ${hm(t)}`;
}

// ---------- screenshot view & menu ----------
$('#shotBtn').onclick=()=>{document.body.classList.add('shot');document.body.classList.remove('open');setTimeout(()=>map.invalidateSize(),60);};
$('#exitShot').onclick=()=>{document.body.classList.remove('shot');setTimeout(()=>map.invalidateSize(),60);};
$('#menuBtn').onclick=()=>document.body.classList.toggle('open');

// ---------- screen measurements (tap the Offline badge 3 times) ----------
let badgeTaps=0,badgeT=0;
$('#offline').addEventListener('click',()=>{const now=Date.now();badgeTaps=now-badgeT<800?badgeTaps+1:1;badgeT=now;if(badgeTaps<3)return;badgeTaps=0;
 const probe=document.createElement('div');probe.style.cssText='position:fixed;top:0;left:0;width:1px;height:1px;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);visibility:hidden';document.body.appendChild(probe);
 const cs=getComputedStyle(probe),vv=window.visualViewport,r=document.querySelector('#map').getBoundingClientRect();
 const info=[`screen ${screen.width}×${screen.height}`,`inner ${innerWidth}×${innerHeight}`,`client ${document.documentElement.clientWidth}×${document.documentElement.clientHeight}`,
  `visual ${vv?Math.round(vv.width)+'×'+Math.round(vv.height):'-'}`,`safe top ${cs.paddingTop} bottom ${cs.paddingBottom}`,
  `body ${Math.round(document.body.getBoundingClientRect().height)} map ${Math.round(r.top)}–${Math.round(r.bottom)}`,
  `standalone ${!!navigator.standalone} / ${matchMedia('(display-mode: standalone)').matches}`,`app ${document.querySelector('meta[name=app-version]').content}`];
 probe.remove();hint(info.join('\n'),15000);});

// ---------- offline status ----------
async function checkOffline(){
 const el=$('#offline');
 if(!('serviceWorker' in navigator)||!('caches' in window)){el.textContent='Online only';return;}
 try{
  const hit=await caches.match(PARK.file);
  if(hit&&navigator.serviceWorker.controller){el.textContent='Offline ready ✓';el.classList.add('ok');}
  else{el.textContent='Saving…';el.classList.remove('ok');setTimeout(checkOffline,2500);}
 }catch(e){el.textContent='Online only';}
}
if(location.protocol==='file:'){$('#offline').textContent='Preview';}
else if('serviceWorker' in navigator){
 const hadSW=!!navigator.serviceWorker.controller;let reloaded=false;
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(hadSW&&!reloaded){reloaded=true;location.reload();}});
 navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>{r.update();return r;}).then(()=>navigator.serviceWorker.ready).then(checkOffline).catch(()=>{$('#offline').textContent='Online only';});
 navigator.serviceWorker.addEventListener('controllerchange',checkOffline);
}else $('#offline').textContent='Online only';

// ---------- load ----------
(async()=>{
 applyTheme();renderLayers();
 try{
  // loaded as a script so it also works when the page is opened straight from a folder
  await new Promise((ok,bad)=>{const s=document.createElement('script');s.src=PARK.file;s.onload=ok;s.onerror=bad;document.head.appendChild(s);});
  D=window.PARK_DATA&&window.PARK_DATA[PARK.id];if(!D)throw new Error('no data');
 }catch(e){$('#loading').textContent="Couldn't load the park data. Open the app once with a signal so it can save itself.";return;}
 const b=D.bounds,pad=0.18;
 map.setMaxBounds([[b[0]-pad,b[1]-pad*1.6],[b[2]+pad,b[3]+pad*1.6]]);map.options.maxBoundsViscosity=1;
 map.fitBounds([[b[0],b[1]],[b[2],b[3]]]);map.setMinZoom(Math.max(8,Math.floor(map.getZoom()*2)/2));
 const t0=performance.now();draw();window.__drawMs=Math.round(performance.now()-t0);
 const nf=D.lakes.filter(l=>l.f).length;
 $('#about').textContent=`${D.name}: ${D.lakes.filter(l=>l.n).length} named lakes (${nf} with fish records), ${counts.portage||0} portages, ${counts.camp||0} campsites. Data gathered ${D.built}.`;
 $('#loading').remove();
 $('#q').oninput();
})();
}
