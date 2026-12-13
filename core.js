// Routing and geometry helpers (no Leaflet). Works on a park data pack.
var Core = (function(){
 function hav(a,b){const R=6371000,r=Math.PI/180,dLa=(b[0]-a[0])*r,dLo=(b[1]-a[1])*r;
  const h=Math.sin(dLa/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dLo/2)**2;return 2*R*Math.asin(Math.sqrt(h));}
 // [lat,lon,lat,lon,...] -> [[lat,lon],...]
 function pts(f){const o=new Array(f.length/2);for(let i=0;i<f.length;i+=2)o[i/2]=[f[i],f[i+1]];return o;}
 function lenOf(g){let s=0;for(let i=1;i<g.length;i++)s+=hav(g[i-1],g[i]);return s;}

 // Network: each way {k:'p'|'w', n, L, nd:[node ids], g:[[lat,lon]...], len}
 function buildGraph(net){
  const C=new Map(),A=new Map();
  const add=(a,b,len,wi)=>{let l=A.get(a);if(!l)A.set(a,l=[]);l.push({to:b,len,wi});};
  net.forEach((w,wi)=>{
   for(let i=0;i<w.nd.length;i++){C.set(w.nd[i],w.g[i]);
    if(i){const len=hav(w.g[i-1],w.g[i]);add(w.nd[i-1],w.nd[i],len,wi);add(w.nd[i],w.nd[i-1],len,wi);}}
  });
  const cell=0.004,grid=new Map(),key=(la,lo)=>Math.floor(la/cell)+','+Math.floor(lo/cell);
  for(const [id,p] of C){const k=key(p[0],p[1]);let l=grid.get(k);if(!l)grid.set(k,l=[]);l.push(id);}
  // bridge small gaps: a dead end within 60 m of another way gets a link
  let gaps=0;
  for(const [id,ed] of A){
   if(ed.length!==1) continue;
   const p=C.get(id),wi=ed[0].wi,gi=Math.floor(p[0]/cell),gj=Math.floor(p[1]/cell);
   let best=null,bd=60;
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const o of grid.get((gi+i)+','+(gj+j))||[]){
    if(o===id) continue; const oe=A.get(o); if(!oe||oe.every(x=>x.wi===wi)) continue;
    const d=hav(p,C.get(o)); if(d<bd){bd=d;best=o;}
   }
   if(best!==null){add(id,best,bd,-1);add(best,id,bd,-1);gaps++;}
  }
  return {C,A,grid,cell,gaps};
 }

 function nearest(G,ll,maxM){
  const gi=Math.floor(ll[0]/G.cell),gj=Math.floor(ll[1]/G.cell);let best=null,bd=maxM||3000;
  for(let r=0;r<=8;r++){
   for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){ if(Math.max(Math.abs(i),Math.abs(j))!==r) continue;
    for(const o of G.grid.get((gi+i)+','+(gj+j))||[]){const d=hav(ll,G.C.get(o));if(d<bd){bd=d;best=o;}}}
   if(best!==null&&r>=1) break;
  }
  return best===null?null:{id:best,d:bd};
 }

 // Dijkstra; pen multiplies portage metres so the planner can avoid them
 function route(G,net,s,t,pen){
  const dist=new Map([[s,0]]),prev=new Map(),h=[[0,s]];
  const push=x=>{h.push(x);let i=h.length-1;while(i){const p=(i-1)>>1;if(h[p][0]<=h[i][0])break;[h[p],h[i]]=[h[i],h[p]];i=p;}};
  const pop=()=>{const top=h[0],last=h.pop();if(h.length){h[0]=last;let i=0;for(;;){let l=2*i+1,r=l+1,m=i;if(l<h.length&&h[l][0]<h[m][0])m=l;if(r<h.length&&h[r][0]<h[m][0])m=r;if(m===i)break;[h[m],h[i]]=[h[i],h[m]];i=m;}}return top;};
  while(h.length){
   const [d,u]=pop(); if(d>dist.get(u)) continue; if(u===t) break;
   for(const e of G.A.get(u)||[]){
    const w=e.wi>=0&&net[e.wi].k==='p'?e.len*pen:e.len, nd=d+w;
    if(nd<(dist.has(e.to)?dist.get(e.to):Infinity)){dist.set(e.to,nd);prev.set(e.to,{e,from:u});push([nd,e.to]);}
   }
  }
  if(!dist.has(t)) return null;
  const steps=[];let v=t;while(v!==s){const p=prev.get(v);steps.push({from:p.from,to:v,len:p.e.len,wi:p.e.wi});v=p.from;}
  steps.reverse();
  const legs=[];
  for(const st of steps){
   const w=st.wi>=0?net[st.wi]:null, kind=w&&w.k==='p'?'portage':'paddle';
   const last=legs[legs.length-1];
   if(last&&last.kind===kind){last.len+=st.len;last.path.push(G.C.get(st.to));if(w&&w.n&&!last.names.includes(w.n))last.names.push(w.n);if(w&&w.L&&!last.signed)last.signed=w.L;}
   else legs.push({kind,len:st.len,names:w&&w.n?[w.n]:[],signed:w&&w.L||'',path:[G.C.get(st.from),G.C.get(st.to)]});
  }
  const paddle=legs.filter(l=>l.kind==='paddle').reduce((a,l)=>a+l.len,0);
  const ports=legs.filter(l=>l.kind==='portage');
  return {legs,paddle,portM:ports.reduce((a,l)=>a+l.len,0),portN:ports.length,longest:ports.reduce((a,l)=>Math.max(a,l.len),0)};
 }

 function tripTime(r,paddleKmh,walkKmh,carry){
  return r.paddle/1000/paddleKmh + (r.portM*carry)/1000/walkKmh + r.portN*10/60;
 }

 return {hav,pts,lenOf,buildGraph,nearest,route,tripTime};
})();
if(typeof module!=='undefined') module.exports=Core;
