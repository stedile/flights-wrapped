"use strict";
const $ = id => document.getElementById(id);
const AIRPORTS = new Map(DATA.airports.map(a => [a[0], {code:a[0], name:a[1], city:a[2], country:a[3], lat:a[4], lon:a[5]}]));
const COLORS = {BLUE:"#2453ee",PINK:"#ff3d94",ORANGE:"#ff6b1f",LIME:"#c4ee4f",YELLOW:"#ffd43b",PURPLE:"#b794f6",NAVY:"#10163a"};
const CONT = {"North America":"#ff9ccb","South America":"#c9ee6c",Europe:"#ffdc5e",Africa:"#ffb347",Asia:"#c3a6ff",Oceania:"#63d2cc"};
const THEMES = {pop:{page:"#fff8ec",panel:"#ffffff",ink:"#10163a",line:"#10163a",muted:"#e4e1db"},
                night:{page:"#10163a",panel:"#1b2458",ink:"#ffffff",line:"#ffffff",muted:"#3b4475"}};
const KEY = "flightsWrapped.v1";
const AIRLINES = Object.fromEntries("UA:United,DL:Delta,AA:American,WN:Southwest,AS:Alaska,B6:JetBlue,NK:Spirit,F9:Frontier,HA:Hawaiian,SY:Sun Country,G4:Allegiant,AC:Air Canada,WS:WestJet,AM:Aeromexico,Y4:Volaris,CM:Copa,AV:Avianca,2K:Avianca Ecuador,LA:LATAM,G3:GOL,AD:Azul,AR:Aerolineas Argentinas,BA:British Airways,VS:Virgin Atlantic,AF:Air France,KL:KLM,LH:Lufthansa,EN:Air Dolomiti,LX:SWISS,OS:Austrian,SN:Brussels Airlines,IB:Iberia,VY:Vueling,TP:TAP Air Portugal,AZ:ITA Airways,AY:Finnair,SK:SAS,DY:Norwegian,FI:Icelandair,EI:Aer Lingus,FR:Ryanair,U2:easyJet,W6:Wizz Air,LO:LOT,A3:Aegean,TK:Turkish,EK:Emirates,QR:Qatar,EY:Etihad,SV:Saudia,LY:El Al,ET:Ethiopian,KQ:Kenya Airways,SA:South African,MS:EgyptAir,AT:Royal Air Maroc,AI:Air India,6E:IndiGo,SQ:Singapore Airlines,TR:Scoot,MH:Malaysia,AK:AirAsia,GA:Garuda,TG:Thai,PG:Bangkok Airways,FD:Thai AirAsia,VN:Vietnam Airlines,VJ:VietJet,PR:Philippine Airlines,5J:Cebu Pacific,CX:Cathay Pacific,HX:Hong Kong Airlines,CI:China Airlines,BR:EVA Air,JX:Starlux,CA:Air China,MU:China Eastern,CZ:China Southern,HU:Hainan,KE:Korean Air,OZ:Asiana,NH:ANA,JL:Japan Airlines,MM:Peach,QF:Qantas,JQ:Jetstar,VA:Virgin Australia,NZ:Air New Zealand,FJ:Fiji Airways,KB:Drukair,B3:Bhutan Airlines".split(",").map(p=>p.split(":")));
const squash=s=>s.toLowerCase().replace(/[^a-z0-9]/g,"").replace(/(airlines|airways)$/,"");
// AIRLINES (short names, above) wins over the full list in airlines.js, which is listed busiest first
const NAMES={...(typeof AIRLINE_NAMES==="undefined"?{}:AIRLINE_NAMES), ...AIRLINES};
const AIRLINE_CODES=new Map();
for (const c of Object.keys(NAMES)) AIRLINE_CODES.set(c.toLowerCase(),c);
for (const [c,n] of [...Object.entries(AIRLINES), ...Object.entries(NAMES)]) {
  const k=squash(n); if (k && !AIRLINE_CODES.has(k)) AIRLINE_CODES.set(k,c);
}
for (const [k,c] of [["swa","WN"],["uc","LA"]]) AIRLINE_CODES.set(k,c);   // other codes people use
const airlineCode=text=>{const t=(text||"").trim(); return AIRLINE_CODES.get(squash(t))||t.slice(0,20);};  // "United", "UA" -> UA
const airlineName=code=>{const c=airlineCode(code); return Object.hasOwn(NAMES,c)?NAMES[c]:c;};
const MAX=3000;                      // far more than anyone flies in several years; keeps the page responsive
const TOO_MANY=`That would take you past ${MAX.toLocaleString("en-US")} flights, the most this page can hold.`;
const thisYear = new Date().getMonth() < 3 ? new Date().getFullYear()-1 : new Date().getFullYear();

let flights = [], undoStack = [], zoom = {k:1,x:0,y:0};
const text=(v,pattern)=>typeof v==="string"&&pattern.test(v)?v:"";
function clean(f) {                  // saved entries are rebuilt field by field
  if (!f || !AIRPORTS.has(f.o) || !AIRPORTS.has(f.d)) return [];
  const date=text(f.date,/^\d{4}-\d\d-\d\d$/), y=text(f.y,/^\d{4}$/);
  return [{o:f.o, d:f.d, date, y:date?y:y||String(thisYear), al:typeof f.al==="string"?airlineCode(f.al):"", batch:text(f.batch,/^[a-z0-9]{1,30}$/)}];
}
try { const s = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(s)) flights = s.slice(0,MAX).flatMap(clean); } catch (e) {}

/* ---------- geography ---------- */
const rad = d => d*Math.PI/180;
const milesCache = new Map(), pathCache = new Map();
function miles(a, b) {               // Vincenty distance on WGS84
  const key = a.code+b.code; if (milesCache.has(key)) return milesCache.get(key);
  const A=6378137, f=1/298.257223563, B=A*(1-f);
  const L=rad(b.lon-a.lon), U1=Math.atan((1-f)*Math.tan(rad(a.lat))), U2=Math.atan((1-f)*Math.tan(rad(b.lat)));
  const s1=Math.sin(U1), c1=Math.cos(U1), s2=Math.sin(U2), c2=Math.cos(U2);
  let lam=L, ss=0, cs=0, sig=0, ca2=0, c2m=0;
  for (let i=0;i<100;i++) {
    const sl=Math.sin(lam), cl=Math.cos(lam);
    ss=Math.hypot(c2*sl, c1*s2-s1*c2*cl); if (!ss) return 0;
    cs=s1*s2+c1*c2*cl; sig=Math.atan2(ss,cs);
    const sa=c1*c2*sl/ss; ca2=1-sa*sa; c2m=ca2 ? cs-2*s1*s2/ca2 : 0;
    const C=f/16*ca2*(4+f*(4-3*ca2)), prev=lam;
    lam=L+(1-C)*f*sa*(sig+C*ss*(c2m+C*cs*(-1+2*c2m*c2m)));
    if (Math.abs(lam-prev)<1e-11) break;
  }
  const u=ca2*(A*A-B*B)/(B*B), K=1+u/16384*(4096+u*(-768+u*(320-175*u))), M=u/1024*(256+u*(-128+u*(74-47*u)));
  const ds=M*ss*(c2m+M/4*(cs*(-1+2*c2m*c2m)-M/6*c2m*(-3+4*ss*ss)*(-3+4*c2m*c2m)));
  const out=B*K*(sig-ds)/1609.344; milesCache.set(key,out); return out;
}
function path(a, b) {                // great-circle points with continuous longitude
  const key=a.code+b.code; if (pathCache.has(key)) return pathCache.get(key);
  const v = p => [Math.cos(rad(p.lat))*Math.cos(rad(p.lon)), Math.cos(rad(p.lat))*Math.sin(rad(p.lon)), Math.sin(rad(p.lat))];
  const p=v(a), q=v(b), om=Math.acos(Math.max(-1,Math.min(1,p[0]*q[0]+p[1]*q[1]+p[2]*q[2])));
  const n=Math.max(Math.ceil(om*6371/50),20), pts=[]; let prev=a.lon;
  for (let i=0;i<=n;i++) {
    const t=i/n, so=Math.sin(om)||1, k=om?Math.sin((1-t)*om)/so:1-t, m=om?Math.sin(t*om)/so:t;
    const x=k*p[0]+m*q[0], y=k*p[1]+m*q[1], z=k*p[2]+m*q[2];
    let lon=Math.atan2(y,x)*180/Math.PI; lon+=360*Math.round((prev-lon)/360); prev=lon;
    pts.push([lon, Math.atan2(z,Math.hypot(x,y))*180/Math.PI]);
  }
  pathCache.set(key,pts); return pts;
}

/* ---------- stats ---------- */
function summarize(list) {
  const routes=new Map(), visits=new Map(), airlines=new Map();
  const add=(m,k)=>m.set(k,(m.get(k)||0)+1);
  const legs=new Set(list.map(f=>f.o+" "+f.d));   // which directions were actually flown
  for (const f of list) { add(routes,[f.o,f.d].sort().join(" ")); add(visits,f.o); add(visits,f.d); if (f.al) add(airlines,airlineCode(f.al)); }
  const rs=[...routes].map(([k,n])=>{const [o,d]=k.split(" ");const there=legs.has(k), back=legs.has(`${d} ${o}`);
    // an arrow for a route flown one way only, a dash for both ways
    const label=there&&back ? `${o}–${d}` : there ? `${o}→${d}` : `${d}→${o}`;
    return {a:AIRPORTS.get(o),b:AIRPORTS.get(d),n,label}});
  const best=m=>[...m].reduce((x,y)=>y[1]>x[1]?y:x,["",0]);
  let total=0, longest=null, top=null;
  for (const r of rs) { r.mi=miles(r.a,r.b); total+=r.mi*r.n; if (!longest||r.mi>longest.mi) longest=r; if (!top||r.n>top.n) top=r; }
  return {rs, visits, total, longest, top, ties:top?rs.filter(r=>r.n===top.n).length:0,
          hub:best(visits)[0], airlines:[...airlines].sort((a,b)=>b[1]-a[1]), countries:new Set([...visits.keys()].map(c=>AIRPORTS.get(c).country))};
}

/* ---------- map drawing (shared by the live map and the image) ---------- */
function naturalEarth(lon, lat) {    // result in degree-like units
  const p=rad(lat), p2=p*p, p4=p2*p2;
  return [lon*(.8707-.131979*p2+p4*(-.013791+p4*(.003971*p2-.001529*p4))),
          p*(1.007226+p2*(.015085+p4*(-.044475+.028874*p2-.005916*p4)))*180/Math.PI];
}
const extents=new Map();
function extent(r) {                 // west and east limits of a coastline ring
  let e=extents.get(r);
  if (!e) { e=[180,-180]; for (let i=0;i<r.length;i+=2) { e[0]=Math.min(e[0],r[i]/100); e[1]=Math.max(e[1],r[i]/100); } extents.set(r,e); }
  return e;
}
function mapEdge(rs) {               // middle of the widest stretch of longitude with no routes
  const used=new Set();
  for (const r of rs) for (const p of path(r.a,r.b)) used.add(((Math.floor(p[0])%360)+360)%360);
  let best=[0,45], start=0, run=0;
  for (let d=0; d<720; d++) {
    if (used.has(d%360)) { run=0; continue; }
    if (!run) start=d; run++;
    if (best[0]<run && run<=360) best=[run,(start+run/2)%360];
  }
  return best[1];
}
function drawMap(ctx, x0, y0, w, h, s, theme, st, z) {
  // keep the map's left edge within -180..180, so one extra copy of the land either side always covers the view
  const T=THEMES[theme], cut=st.rs.length?(mapEdge(st.rs)+180)%360-180:-180;
  const wrap=l=>(((l-cut)%360)+360)%360+cut;
  const lines=st.rs.map(r=>{const shift=wrap(r.a.lon)-r.a.lon; return {n:r.n, pts:path(r.a,r.b).map(p=>[p[0]+shift,p[1]])}});
  // Regional trips: a local grid with true proportions. Wider trips: the Natural Earth world projection.
  const mid=cut+180;                 // central meridian
  let west=1e9, east=-1e9, south=1e9, north=-1e9;
  for (const l of lines) for (const [x,y] of l.pts) { west=Math.min(west,x); east=Math.max(east,x); south=Math.min(south,y); north=Math.max(north,y); }
  const local=lines.length>0 && east-west<=90 && north-south<=60;
  const shrink=local?Math.cos(rad(Math.max(-60,Math.min(60,(south+north)/2)))):1;
  const project=local ? (d,lat)=>[d*shrink,lat] : naturalEarth;
  let a=1e9, b=-1e9, c=1e9, d=-1e9;
  const include=(lon,lat)=>{const [x,y]=project(lon-mid,lat); a=Math.min(a,x); b=Math.max(b,x); c=Math.min(c,y); d=Math.max(d,y);};
  if (lines.length) for (const l of lines) for (const [x,y] of l.pts) include(x,y);
  else for (const [x,y] of [[-180,0],[180,0],[0,-60],[0,80]]) include(mid+x,y);
  const scale=Math.min(w/Math.max((b-a)*(local?1.3:1.1),30), h/Math.max((d-c)*(local?1.45:1.16),16))*z.k, cx=(a+b)/2, cy=(c+d)/2;
  const P=(lon,lat)=>{const [x,y]=project(lon-mid,lat); return [x0+w/2+z.x+(x-cx)*scale, y0+h/2+z.y-(y-cy)*scale];};
  ctx.save(); ctx.beginPath(); ctx.rect(x0,y0,w,h); ctx.clip();
  if (!local) {                      // clip to the globe's outline so nothing appears twice
    ctx.beginPath();
    for (let lat=-90;lat<=90;lat+=3) ctx.lineTo(...P(mid-180,lat));
    for (let lat=90;lat>=-90;lat-=3) ctx.lineTo(...P(mid+180,lat));
    ctx.clip();
  }
  const visited=new Set(st.countries);
  ctx.lineJoin="round"; ctx.strokeStyle=T.panel; ctx.lineWidth=s.border;
  for (const [iso,cont,rings] of DATA.land) {
    ctx.fillStyle=visited.has(iso)?(CONT[cont]||COLORS.PINK):T.muted;
    ctx.beginPath();
    for (const turn of [-360,0,360]) for (const r of rings) {
      const [lo,hi]=extent(r); if (hi+turn<mid-180 || lo+turn>mid+180) continue;
      for (let i=0;i<r.length;i+=2) ctx[i?"lineTo":"moveTo"](...P(r[i]/100+turn,r[i+1]/100));
      ctx.closePath();
    }
    ctx.fill(); ctx.stroke();
  }
  for (const l of lines) for (const turn of [-360,0,360]) {
    ctx.beginPath();
    l.pts.forEach(([x,y],i)=>ctx[i?"lineTo":"moveTo"](...P(x+turn,y)));
    const lw=(.9+.45*(Math.min(l.n,10)-1))*s.line;
    if (theme==="night") { ctx.strokeStyle=COLORS.NAVY; ctx.lineWidth=lw+s.line*1.6; ctx.stroke(); }
    ctx.strokeStyle=T.line; ctx.globalAlpha=.85; ctx.lineWidth=lw; ctx.stroke(); ctx.globalAlpha=1;
  }
  const pos=new Map();
  for (const code of st.visits.keys()) { const a=AIRPORTS.get(code); pos.set(code,P(wrap(a.lon),a.lat)); }
  for (const [code,[x,y]] of pos) {
    ctx.beginPath(); ctx.arc(x,y,code===st.hub?s.hub:s.dot,0,7);
    ctx.fillStyle=code===st.hub?COLORS.PINK:COLORS.BLUE; ctx.fill(); ctx.strokeStyle="#fff"; ctx.lineWidth=s.border*2.5; ctx.stroke();
  }
  if (pos.size) {                    // label notable airports first, skip collisions
    const by=(i,sign)=>[...pos].reduce((m,e)=>sign*e[1][i]>sign*m[1][i]?e:m)[0];
    const order=[st.hub, st.longest.a.code, st.longest.b.code, by(0,1), by(0,-1), by(1,1),
                 ...[...st.visits].sort((a,b)=>b[1]-a[1]).map(e=>e[0])];
    const taken=[];
    ctx.font=`${s.font}px PopXB, system-ui`; ctx.textAlign="left"; ctx.textBaseline="middle";
    for (const code of new Set(order)) {
      const [x,y]=pos.get(code), tw=ctx.measureText(code).width+s.font*.4, th=s.font*1.3, g=s.hub*.9;
      for (const [bx,by_] of [[x+g,y-th/2],[x-g-tw,y-th/2],[x-tw/2,y+g],[x-tw/2,y-g-th]]) {
        const inside=bx>x0 && by_>y0 && bx+tw<x0+w && by_+th<y0+h;
        if (inside && !taken.some(t=>bx<t[0]+t[2]+2 && bx+tw+2>t[0] && by_<t[1]+t[3]+2 && by_+th+2>t[1])) {
          taken.push([bx,by_,tw,th]); ctx.fillStyle="#fff"; ctx.fillRect(bx,by_,tw,th);
          ctx.fillStyle=COLORS.NAVY; ctx.fillText(code,bx+s.font*.2,by_+th/2+1); break;
        }
      }
    }
  }
  ctx.restore();
}

/* ---------- share image ---------- */
function decorate(ctx,T) {           // flourishes in the top and bottom bands, outside the 4:5 area
  const {PINK,ORANGE,BLUE,YELLOW,LIME,NAVY}=COLORS;
  const sparkle=(x,y,r,color)=>{ctx.fillStyle=color; ctx.beginPath(); ctx.moveTo(x,y-r);
    for (const [ex,ey] of [[r,0],[0,r],[-r,0],[0,-r]]) ctx.quadraticCurveTo(x,y,x+ex,y+ey); ctx.fill();};
  const trail=(color,...c)=>{ctx.strokeStyle=color; ctx.lineWidth=5; ctx.lineCap="round"; ctx.setLineDash([14,16]);
    ctx.beginPath(); ctx.moveTo(c[0],c[1]); for (let i=2;i<c.length;i+=6) ctx.bezierCurveTo(...c.slice(i,i+6)); ctx.stroke(); ctx.setLineDash([]);};
  const plane=(x,y,size,turn,color)=>{ctx.save(); ctx.translate(x,y); ctx.rotate(turn); ctx.scale(size,size); ctx.lineJoin="round";
    ctx.fillStyle=color; ctx.strokeStyle=T.ink; ctx.lineWidth=4/size;
    ctx.beginPath(); ctx.moveTo(60,0); ctx.lineTo(-50,-42); ctx.lineTo(-24,0); ctx.lineTo(-50,42); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(60,0); ctx.lineTo(-24,0); ctx.stroke(); ctx.restore();};
  const tag=(x,y,str,turn,bg,fg)=>{ctx.save(); ctx.translate(x,y); ctx.rotate(turn); ctx.font="30px PopXB, system-ui";
    const w=ctx.measureText(str).width+52; ctx.fillStyle=bg; ctx.beginPath(); ctx.roundRect?ctx.roundRect(-w/2,-32,w,64,18):ctx.rect(-w/2,-32,w,64); ctx.fill();
    ctx.fillStyle=fg; ctx.textAlign="center"; ctx.textBaseline="middle"; ctx.fillText(str,0,2); ctx.restore();};
  // top band
  trail(PINK, -20,230, 160,290, 330,210, 300,140, 270,75, 190,130, 260,180, 360,250, 600,190, 800,130);
  plane(868,108,1.15,-.38,YELLOW);
  tag(215,70,"YOUR YEAR IN THE AIR",-.09,BLUE,"#fff");
  sparkle(560,82,34,ORANGE); sparkle(618,135,17,LIME); sparkle(1002,222,28,PINK); sparkle(72,155,18,ORANGE);
  // bottom band
  trail(BLUE, 190,1810, 380,1690, 520,1900, 700,1810, 800,1760, 880,1720, 1100,1765);
  plane(146,1822,1,2.6,PINK);
  tag(838,1845,"SEE YOU UP THERE",.07,ORANGE,NAVY);
  sparkle(72,1705,26,LIME); sparkle(430,1725,19,PINK); sparkle(575,1862,32,YELLOW); sparkle(1010,1680,22,ORANGE);
}
function drawImage() {
  const list=shown(), cv=$("preview"), ctx=cv.getContext("2d"), theme=$("theme").value, T=THEMES[theme];
  cv.hidden=!list.length; $("save").disabled=!list.length; if (!list.length) return;
  const st=summarize(list);
  // 9:16 canvas; everything sits inside the middle 4:5 area that feed previews keep
  const strip=st.airlines.length?72:0, top=strip?248:285;
  ctx.setTransform(2,0,0,2,0,0);
  ctx.fillStyle=T.page; ctx.fillRect(0,0,1080,1920);
  decorate(ctx,T);
  ctx.translate(0,top);
  const text=(x,y,str,px,color,weight,max,shadow)=>{
    ctx.textAlign="center"; ctx.textBaseline="middle"; ctx.font=`${px}px ${weight}, system-ui`;
    const w=ctx.measureText(str).width; if (max && w>max) ctx.font=`${px*max/w}px ${weight}, system-ui`;
    if (shadow) { ctx.fillStyle=shadow; ctx.fillText(str,x+4,y+4); }
    ctx.fillStyle=color; ctx.fillText(str,x,y);
  };
  const box=(x,y,w,h,color)=>{ctx.fillStyle=color; ctx.beginPath(); ctx.roundRect?ctx.roundRect(x,y,w,h,24):ctx.rect(x,y,w,h); ctx.fill();};
  const words=($("title").value.trim()||"FLIGHTS WRAPPED").toUpperCase().split(/\s+/);
  text(540,84,$("year").value,120,theme==="pop"?COLORS.BLUE:COLORS.YELLOW,"PopXB");
  text(540,200,words[0],words.length>1?160:136,T.ink,"PopXB",1000,COLORS.PINK);
  if (words.length>1) text(540,326,words.slice(1).join(" "),136,COLORS.ORANGE,"PopXB",1000);
  box(30,405,1020,545,T.panel);
  drawMap(ctx,45,418,990,520,{border:.55,line:1.39,dot:3.5,hub:7,font:14},theme,st,{k:1,x:0,y:0});
  const {LIME,PINK,BLUE,YELLOW,ORANGE,PURPLE,NAVY}=COLORS;
  if (strip) {                       // airline strip under the map
    const named=st.airlines.slice(0,3), rest=st.airlines.slice(3).reduce((n,a)=>n+a[1],0);
    const unknown=list.filter(f=>!f.al).length;
    const pills=named.map(([c,n],i)=>[`${airlineName(c).toUpperCase()}  ${n}`,[BLUE,ORANGE,PURPLE][i],i===0?"#fff":NAVY]);
    if (rest) pills.push([`OTHER  ${rest}`,T.muted,T.ink]);
    if (unknown) pills.push([`NOT LISTED  ${unknown}`,T.muted,T.ink]);
    let size=23; const width=()=>{ctx.font=`${size}px PopXB, system-ui`; return pills.reduce((w,p)=>w+ctx.measureText(p[0]).width+size*1.5,0)+10*(pills.length-1);};
    while (width()>1020 && size>13) size--;
    let x=540-width()/2;
    for (const [str,bg,fg] of pills) {
      const w=ctx.measureText(str).width+size*1.5;
      ctx.fillStyle=bg; ctx.beginPath(); ctx.roundRect?ctx.roundRect(x,962,w,56,28):ctx.rect(x,962,w,56); ctx.fill();
      ctx.fillStyle=fg; ctx.textAlign="center"; ctx.textBaseline="middle"; ctx.fillText(str,x+w/2,992); x+=w+10;
    }
  }
  const one=st.countries.size===1;
  const cards=[
    [String(list.length), list.length===1?"FLIGHT TAKEN":"FLIGHTS TAKEN", LIME, NAVY],
    [Math.round(st.total).toLocaleString("en-US"), "MILES FLOWN", PINK, NAVY],
    one?[String(st.visits.size),"AIRPORTS VISITED",BLUE,"#fff"]:[String(st.countries.size),"COUNTRIES & TERRITORIES",BLUE,"#fff"],
    [`${Math.round(st.longest.mi).toLocaleString("en-US")} MI`, `LONGEST · ${st.longest.label}`, YELLOW, NAVY],
    [st.top.label, `${st.ties>1?"A ":""}TOP ROUTE · ${st.top.n} FLIGHT${st.top.n>1?"S":""}`, ORANGE, NAVY],
    [st.hub, `HOME HUB · ${st.visits.get(st.hub)} FLIGHT${st.visits.get(st.hub)>1?"S":""}`, PURPLE, NAVY]];
  cards.forEach(([v,label,bg,fg],i)=>{
    const x=30+(i%3)*346, y=975+strip+Math.floor(i/3)*175;
    box(x,y,328,160,bg); text(x+164,y+67,v,70,fg,"PopXB",290); text(x+164,y+127,label,21,fg,"PopSB",300);
  });
}

/* ---------- live map with pinch and drag ---------- */
const live=$("live"); let frame=0;
function drawLive() {
  cancelAnimationFrame(frame);
  frame=requestAnimationFrame(()=>{
    const w=live.clientWidth, h=Math.round(w*.6), dpr=Math.min(devicePixelRatio||1,2);
    if (live.width!==Math.round(w*dpr)) { live.width=Math.round(w*dpr); live.height=Math.round(h*dpr); live.style.height=h+"px"; }
    const ctx=live.getContext("2d"), theme=$("theme").value;
    ctx.setTransform(dpr,0,0,dpr,0,0); ctx.fillStyle=THEMES[theme].panel; ctx.fillRect(0,0,w,h);
    drawMap(ctx,0,0,w,h,{border:.5,line:1.1,dot:2.5,hub:4.5,font:9},theme,summarize(shown()),zoom);
    $("reset").hidden=zoom.k===1&&!zoom.x&&!zoom.y;
  });
}
const pointers=new Map();
function zoomAt(f,px,py) {
  const k=Math.min(12,Math.max(1,zoom.k*f)); f=k/zoom.k;
  const dx=px-live.clientWidth/2, dy=py-live.clientHeight/2;
  zoom={k, x:dx-(dx-zoom.x)*f, y:dy-(dy-zoom.y)*f};
}
live.addEventListener("pointerdown",e=>{live.setPointerCapture(e.pointerId); pointers.set(e.pointerId,[e.offsetX,e.offsetY]);});
live.addEventListener("pointermove",e=>{
  const old=pointers.get(e.pointerId); if (!old) return;
  const now=[e.offsetX,e.offsetY], other=[...pointers].find(p=>p[0]!==e.pointerId);
  if (other) { const o=other[1], d0=Math.hypot(old[0]-o[0],old[1]-o[1]), d1=Math.hypot(now[0]-o[0],now[1]-o[1]); if (d0) zoomAt(d1/d0,(now[0]+o[0])/2,(now[1]+o[1])/2); }
  else { zoom.x+=now[0]-old[0]; zoom.y+=now[1]-old[1]; }
  pointers.set(e.pointerId,now); drawLive();
});
for (const n of ["pointerup","pointercancel"]) live.addEventListener(n,e=>pointers.delete(e.pointerId));
live.addEventListener("wheel",e=>{e.preventDefault(); zoomAt(e.deltaY<0?1.2:1/1.2,e.offsetX,e.offsetY); drawLive();},{passive:false});
$("reset").onclick=()=>{zoom={k:1,x:0,y:0}; drawLive();};

/* ---------- state and list ---------- */
const yearOf=f=>f.date ? f.date.slice(0,4) : String(f.y||thisYear);
const shown=()=>flights.filter(f=>yearOf(f)===$("year").value);
function fillYears() {               // recent years plus any found in the flights
  const chosen=$("year").value||savedYear(), now=new Date().getFullYear();
  const years=[...new Set([...Array.from({length:7},(_,i)=>now-i),...flights.map(f=>+yearOf(f))])].sort((a,b)=>b-a);
  $("year").replaceChildren(...years.map(y=>new Option(y,y)));
  $("year").value=years.includes(+chosen)?chosen:thisYear;
}
function savedYear() { try { return localStorage.getItem(KEY+".year")||String(thisYear); } catch (e) { return String(thisYear); } }
let timer=0;
function refresh() {
  fillYears();
  const list=shown(), hidden=flights.length-list.length;
  $("count").textContent=list.length?`${list.length} flight${list.length>1?"s":""} on your map`+(hidden?` (${hidden} from other years)`:""):"Add a flight to start your map";
  const groups=new Map();
  for (const f of flights) { const k=[f.o,f.d,f.date||yearOf(f),f.al].join("|"); (groups.get(k)||groups.set(k,[]).get(k)).push(f); }
  const all=[...groups.values()].reverse(), matches=matcher($("find").value);
  $("findbox").hidden=all.length<=SEARCH_FROM && !$("find").value;    // only offered once the list gets long
  const rows=all.filter(g=>matches(g[0])), n=rows.reduce((t,g)=>t+g.length,0);
  $("found").textContent=!$("find").value.trim() ? "" : n ? `Showing ${n} of ${flights.length} flights` : "No flights match.";
  $("list").replaceChildren(...rows.map(g=>{
    const f=g[0], li=document.createElement("li"), span=document.createElement("span"), small=document.createElement("small"), qty=document.createElement("div");
    span.textContent=`${f.o} → ${f.d}`; small.textContent=[AIRPORTS.get(f.d).city,f.date||yearOf(f),f.al&&airlineName(f.al)].filter(Boolean).join(" · ");
    span.append(small); qty.className="qty";
    const button=(text,name,fn)=>{const b=Object.assign(document.createElement("button"),{type:"button",textContent:text}); b.setAttribute("aria-label",`${name} ${f.o} to ${f.d}`); b.onclick=()=>change(fn); return b;};
    qty.append(button("−","One fewer",()=>flights.splice(flights.lastIndexOf(g[g.length-1]),1)),
      Object.assign(document.createElement("b"),{textContent:`×${g.length}`}),
      button("+","One more",()=>flights.push({...f})),
      button("✕","Remove all",()=>flights=flights.filter(x=>!g.includes(x))));
    li.append(span,qty); return li;
  }));
  $("empty").hidden=!!flights.length;
  $("undo").hidden=!undoStack.length;
  $("hints").replaceChildren(...hints(list).map(t=>Object.assign(document.createElement("li"),{textContent:t})));
  drawLive(); clearTimeout(timer); timer=setTimeout(drawImage,350);
}
const SEARCH_FROM=8;
const MONTH_NAMES="january february march april may june july august september october november december".split(" ");
function matcher(query) {            // every word typed must match the start of a word about the flight
  const terms=fold(query).split(/[^a-z0-9]+/).filter(Boolean);
  const codes=new Set(flights.flatMap(f=>[f.o.toLowerCase(),f.d.toLowerCase()]));
  return f=>{
    const ends=[AIRPORTS.get(f.o),AIRPORTS.get(f.d)];
    const words=fold([...ends.flatMap(a=>[a.code,a.city,a.name]), f.al&&airlineName(f.al), f.al, yearOf(f),
      f.date&&MONTH_NAMES[+f.date.slice(5,7)-1]].filter(Boolean).join(" ")).split(/[^a-z0-9]+/);
    // a code on your list means that airport only, so "den" doesn't also find Denpasar
    return terms.every(t=>codes.has(t) ? ends.some(a=>a.code.toLowerCase()===t) : words.some(w=>w.startsWith(t)));
  };
}
$("find").addEventListener("input",()=>{ refresh(); $("list").scrollTop=0; });
function change(fn) {
  undoStack.push(JSON.stringify(flights)); if (undoStack.length>30) undoStack.shift();
  fn();
  if (flights.length>MAX) { flights=JSON.parse(undoStack.pop()); $("msg").textContent=TOO_MANY; return false; }
  persist(); zoom={k:1,x:0,y:0}; refresh(); return true;
}
function persist() { try { localStorage.setItem(KEY,JSON.stringify(flights)); } catch (e) {} }
$("undo").onclick=()=>{flights=JSON.parse(undoStack.pop()); persist(); refresh(); $("msg").textContent="Undone.";};

function hints(list) {
  const out=[];
  for (const x of list) {            // one long entry that matches two legs from another source
    const a=AIRPORTS.get(x.o), c=AIRPORTS.get(x.d), far=miles(a,c);
    if (far<500) continue;
    const leg=list.find(p=>p.batch!==x.batch && p.o===x.o && p.d!==x.d && miles(a,AIRPORTS.get(p.d))+miles(AIRPORTS.get(p.d),c)<far*1.15
      && list.some(q=>q.batch===p.batch && q.o===p.d && q.d===x.d));
    if (leg) out.push(`${x.o} → ${x.d} may be the same journey as ${x.o} → ${leg.d} → ${x.d}. If so, remove it.`);
  }
  if (list.length>5) {               // departures and arrivals that don't balance
    const net=new Map(); for (const f of list) { net.set(f.o,(net.get(f.o)||0)+1); net.set(f.d,(net.get(f.d)||0)-1); }
    const expand=sign=>[...net].flatMap(([c,n])=>Array(Math.max(0,sign*n)).fill(c));
    const extraOut=expand(1), extraIn=expand(-1);
    for (let i=extraOut.length-1;i>=0;i--) {   // cancel out trips overland between nearby airports
      const j=extraIn.findIndex(c=>miles(AIRPORTS.get(c),AIRPORTS.get(extraOut[i]))<300);
      if (j>=0) { extraIn.splice(j,1); extraOut.splice(i,1); }
    }
    if (extraOut.length>1 || extraIn.length>1)
      out.push("Possible missing flights: "+[...new Set(extraOut)].map(c=>`how did you get to ${c}?`).concat([...new Set(extraIn)].map(c=>`how did you leave ${c}?`)).slice(0,4).join(" "));
  }
  return [...new Set(out)].slice(0,4);
}

/* ---------- airport search ---------- */
const fold=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const MAJOR_LIST=("ATL DFW DEN ORD LAX CLT LAS PHX MCO SEA MIA IAH JFK EWR LGA SFO BOS MSP DTW PHL FLL BWI IAD DCA SLC SAN TPA BNA AUS MDW HNL YYZ YVR YUL MEX CUN GRU GIG EZE SCL BOG LIM PTY LHR LGW CDG ORY AMS FRA MUC MAD BCN FCO MXP ZRH VIE CPH OSL ARN HEL DUB LIS ATH IST DXB DOH AUH TLV CAI JNB CPT NBO DEL BOM BKK DMK SIN KUL CGK MNL HKG TPE ICN GMP NRT HND KIX PEK PKX PVG CAN SYD MEL BNE AKL".split(" "));
const MAJOR=new Set(MAJOR_LIST), rank=a=>MAJOR.has(a.code)?MAJOR_LIST.indexOf(a.code):999;
const ALIAS={NRT:"tokyo",EWR:"new york",IAD:"washington dc",BWI:"washington dc",DCA:"washington dc",GRU:"sao paulo",CGH:"sao paulo",CDG:"paris",ORY:"paris",MXP:"milan",ICN:"seoul",PKX:"beijing",PEK:"beijing",KIX:"osaka",LGW:"london",STN:"london",LHR:"london",EZE:"buenos aires",GPS:"galapagos baltra",ROR:"palau koror",PBH:"paro bhutan",DPS:"bali",HNL:"oahu",OGG:"maui",LIH:"kauai",PPT:"tahiti",MLE:"maldives"};
const INDEX=[...AIRPORTS.values()].map(a=>({a, code:a.code.toLowerCase(), city:fold(a.city), name:fold(a.name), alias:ALIAS[a.code]||""}));
function search(q) {
  q=fold(q.trim()); if (q.length<2) return [];
  return INDEX.map(e=>{
    let s=e.code===q?200 : e.city.startsWith(q)||e.alias.startsWith(q)?60 : (" "+e.name).includes(" "+q)?40 : q.length>3&&(e.name.includes(q)||e.alias.includes(q))?20 : 0;
    if (e.alias===q && e.a.code==="DPS") s+=45;          // "bali" should beat Balikpapan and other look-alikes
    if (s) { if (MAJOR.has(e.a.code)) s+=30; if (e.name.includes("international")) s+=8; if (/heliport|air base|seaplane|station|army|naval/.test(e.name)) s-=15; }
    return [s,e.a];
  }).filter(r=>r[0]>0).sort((x,y)=>y[0]-x[0]||rank(x[1])-rank(y[1])).slice(0,7).map(r=>r[1]);
}
const label=a=>`${a.city||a.name} (${a.code})`;
function picker(input) {
  const opts=input.nextElementSibling;
  const choose=a=>{input.value=label(a); input.dataset.code=a.code; opts.hidden=true;};
  input.addEventListener("input",()=>{
    delete input.dataset.code;
    const found=search(input.value); opts.hidden=!found.length;
    opts.replaceChildren(...found.map(a=>{
      const b=document.createElement("button"), small=document.createElement("small");
      b.type="button"; b.textContent=label(a); small.textContent=`${a.name}, ${a.country}`; b.append(small);
      b.onpointerdown=e=>e.preventDefault(); b.onclick=()=>choose(a); return b;
    }));
  });
  input.addEventListener("keydown",e=>{ if (e.key==="Enter" && !opts.hidden) { e.preventDefault(); choose(search(input.value)[0]); } });
  input.addEventListener("blur",()=>setTimeout(()=>opts.hidden=true,150));
  return choose;
}
const chooseFrom=picker($("from")); picker($("to"));
const picked=el=>el.dataset.code || (AIRPORTS.has(el.value.trim().toUpperCase())?el.value.trim().toUpperCase():null);
$("airlines").replaceChildren(...Object.entries(AIRLINES).map(([c,n])=>new Option(c,n)));
try { $("airline").value=localStorage.getItem(KEY+".airline")||""; } catch (e) {}
const times=()=>Math.min(200,Math.max(1,parseInt($("times").value,10)||1));
const MAX_STOPS=3, stopInputs=()=>[...$("stops").querySelectorAll("input")];
function describeTimes() {
  const n=times(), round=$("round").checked, stops=stopInputs().length;
  $("timesLabel").textContent=stops ? `Number of trips (adds ${n*(stops+1)*(round?2:1)} flights)`
    : round ? `Number of roundtrips (adds ${n*2} flights)` : "Number of flights";
}
function stopsChanged() {
  stopInputs().forEach((input,i)=>{ input.id=`via${i}`; input.closest(".stop").previousElementSibling.htmlFor=input.id; });
  $("addStop").hidden=stopInputs().length>=MAX_STOPS; clearWarning(); describeTimes();
}
$("addStop").onclick=()=>{
  const box=document.createElement("div"), name=Object.assign(document.createElement("label"),{textContent:"Via"});
  const row=Object.assign(document.createElement("div"),{className:"stop"}), pick=Object.assign(document.createElement("div"),{className:"pick"});
  const input=Object.assign(document.createElement("input"),{placeholder:"City or airport code"});
  const opts=Object.assign(document.createElement("div"),{className:"opts",hidden:true});
  const remove=Object.assign(document.createElement("button"),{type:"button",textContent:"✕"});
  remove.setAttribute("aria-label","Remove this stop"); remove.onclick=()=>{box.remove(); stopsChanged();};
  pick.append(input,opts); row.append(pick,remove); box.append(name,row); $("stops").append(box);
  picker(input); watch(input); stopsChanged(); input.focus();
};
$("round").addEventListener("change",describeTimes); $("times").addEventListener("input",describeTimes);
// Which airport pairs have nonstop flights (either direction). If the list didn't load, nothing is flagged.
const NONSTOP=new Set(typeof ROUTE_PAIRS==="string" ? ROUTE_PAIRS.match(/.{6}/g) : []);
const unusual=(o,d)=>NONSTOP.size>0 && !NONSTOP.has([o,d].sort().join(""))
  && !flights.some(f=>(f.o===o&&f.d===d)||(f.o===d&&f.d===o));     // already on your list, so don't ask again
const clearWarning=()=>{$("warn").hidden=true;};
function addManual(anyway) {
  const fields=[$("from"),...stopInputs(),$("to")], codes=fields.map(picked), stops=fields.length-2;
  clearWarning();
  const say=text=>{$("msg").textContent=text;};
  if (codes.some(c=>!c)) return say(stops ? "Pick every airport from the suggestions, or remove the empty stop." : "Pick both airports from the suggestions.");
  const legs=codes.slice(1).map((d,i)=>[codes[i],d]);
  if (legs.some(([o,d])=>o===d)) return say(stops ? "Two airports in a row are the same." : "From and To are the same airport.");
  const unknown=legs.filter(([o,d])=>unusual(o,d));
  const round=$("round").checked;
  const trip=round ? [...legs, ...legs.map(([o,d])=>[d,o]).reverse()] : legs;
  const year=$("year").value;            // same direction, same year, however it was added
  const repeats=[...new Set(trip.map(([o,d])=>`${o} ${d}`))].flatMap(k=>{
    const [o,d]=k.split(" "), n=shown().filter(f=>f.o===o&&f.d===d).length;
    return n ? [`${o} → ${d} (×${n})`] : [];
  });
  if (!anyway && (unknown.length || repeats.length)) {
    say("");
    const names=unknown.map(([o,d])=>`${label(AIRPORTS.get(o))} and ${label(AIRPORTS.get(d))}`).join(", or between ");
    $("warnText").textContent=[
      repeats.length && `Already on your ${year} list: ${repeats.join(", ")}. Add only if you flew it again.`,
      unknown.length && `We don't know of a nonstop flight between ${names}. `+(stops?"Check those airports.":"If you connected, use Add a stop."),
    ].filter(Boolean).join(" ");
    $("warn").hidden=false; return;
  }
  const y=$("year").value, al=airlineCode($("airline").value), batch="manual", n=times();
  const ok=change(()=>{ for (let i=0;i<n;i++) for (const [o,d] of trip) flights.push({o,d,date:"",y,al,batch}); });
  if (!ok) return;
  try { localStorage.setItem(KEY+".airline",$("airline").value); } catch (e) {}
  say(`Added ${codes.join(" → ")}${round?" and back":""}${n>1?`, ×${n}`:""}.`);
  chooseFrom(AIRPORTS.get(codes[round?0:codes.length-1])); $("to").value=""; delete $("to").dataset.code; $("times").value=1;
  $("stops").replaceChildren(); stopsChanged();
}
$("form").addEventListener("submit",e=>{e.preventDefault(); addManual(false);});
$("anyway").onclick=()=>addManual(true);
function watch(input) { input.addEventListener("input",clearWarning); input.nextElementSibling.addEventListener("click",clearWarning); }
watch($("from")); watch($("to"));

/* ---------- file import ---------- */
function parseCSV(text) {
  const first=text.split(/\r?\n/)[0], sep=[",","\t",";"].find(s=>first.includes(s))||" ";
  const rows=[]; let row=[], cell="", quoted=false;
  text=text.replace(/^\ufeff/,"");
  for (let i=0;i<text.length;i++) {
    const c=text[i];
    if (quoted) { if (c==='"') { if (text[i+1]==='"') { cell+='"'; i++; } else quoted=false; } else cell+=c; }
    else if (c==='"') quoted=true;
    else if (c===sep) { row.push(cell); cell=""; }
    else if (c==="\n") { row.push(cell); rows.push(row); row=[]; cell=""; }
    else if (c!=="\r") cell+=c;
  }
  row.push(cell); rows.push(row);
  return rows.filter(r=>r.some(c=>c.trim()));
}
function isoDate(s) {
  s=(s||"").trim(); let m;
  if ((m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${m[2].padStart(2,"0")}-${m[3].padStart(2,"0")}`;
  if ((m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})$/))) return `${m[3].length===2?"20"+m[3]:m[3]}-${m[1].padStart(2,"0")}-${m[2].padStart(2,"0")}`;
  return "";
}
function readFlights(text) {
  const rows=parseCSV(text); if (!rows.length) throw new Error("That file is empty.");
  const head=rows[0].map(h=>h.trim().toLowerCase()), col=(...names)=>head.findIndex(h=>names.includes(h));
  const found=[], bad=[];
  const type=col("activity type"), desc=col("description");
  if (type>=0 && desc>=0) {          // United activity download
    const when=col("transaction date");
    for (const r of rows.slice(1)) {
      if ((r[type]||"").trim()!=="Airline") continue;
      const m=(r[desc]||"").trim().match(/^([A-Z0-9]{2})\s*\d+\s+([A-Z]{3})\s*-\s*([A-Z]{3})$/);
      if (m && AIRPORTS.has(m[2]) && AIRPORTS.has(m[3])) found.push({o:m[2],d:m[3],al:m[1],date:isoDate(r[when])});
      else bad.push(r[desc]);
    }
    return {found,bad,kind:"United"};
  }
  let o=col("origin","from","departure","orig"), d=col("destination","to","arrival","dest"), start=1;
  if (o<0||d<0) { o=0; d=1; start=0; }
  const when=col("date","flight date"), al=col("airline","carrier"), count=col("count","flights","times","number of flights"), yr=col("year");
  for (const r of rows.slice(start)) {
    let a=(r[o]||"").trim().toUpperCase(), b=(r[d]||"").trim().toUpperCase();
    if (r.length===1) [a,b]=a.split(/\s*[-–>]+\s*|\s+/);
    const n=count>=0 ? Math.min(200,Math.max(1,parseInt(r[count],10)||1)) : 1;
    if (AIRPORTS.has(a) && AIRPORTS.has(b) && a!==b) for (let i=0;i<n;i++) found.push({o:a,d:b,al:al>=0?airlineCode(r[al]):"",date:when>=0?isoDate(r[when]):"",y:yr>=0&&/^\d{4}$/.test((r[yr]||"").trim())?r[yr].trim():""});
    else bad.push(r.join(" "));
    if (found.length>MAX) throw new Error(TOO_MANY);
  }
  return {found,bad,kind:"CSV"};
}
// Delta account activity (pasted text or PDF). Only relies on each entry reading "ROR TPE CI29 ... Dec 17, 2026",
// so changes to the rest of the page don't matter. Line breaks and spacing are ignored.
const MONTHS="JanFebMarAprMayJunJulAugSepOctNovDec";
const DATE=/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? (\d{1,2}), (\d{4})/g;
const toIso=d=>`${d[3]}-${String(MONTHS.indexOf(d[1])/3+1).padStart(2,"0")}-${d[2].padStart(2,"0")}`;
function awardNotes(found,awards) {
  if (!awards.length) return [];
  const unflown=[...new Set(awards.filter(a=>!found.some(f=>f.o===a.o&&f.d===a.d)).map(a=>`${a.o}–${a.d}`))];
  const notes=[`Ignored ${awards.length} miles redemption${awards.length===1?"":"s"} (booking records, not flights).`];
  if (unflown.length) notes.push(`Booked with miles but no flight posted: ${unflown.join(", ")}. Add by hand if you flew ${unflown.length===1?"it":"them"}.`);
  return notes;
}
function readDelta(text) {
  const t=text.replace(/\s+/g," ");
  const entry=/(?<![A-Za-z0-9])([A-Z]{3}) ?(?:[-–>▶→] ?)?([A-Z]{3}) ([A-Z][A-Z0-9]|[0-9][A-Z]) ?(\d{1,4})(?![A-Za-z0-9])/g;
  const hits=[...t.matchAll(entry)].filter(m=>AIRPORTS.has(m[1])&&AIRPORTS.has(m[2])&&m[1]!==m[2]);
  const found=[], awards=[], bad=[];
  hits.forEach((m,i)=>{
    const after=t.slice(m.index+m[0].length, hits[i+1]?.index ?? t.length).slice(0,200);
    const d=[...after.slice(0,60).matchAll(DATE)][0];
    if (!d) return bad.push(m[0]+" (no date)");
    const f={o:m[1],d:m[2],al:m[3],date:toIso(d)};
    // negative miles = an award booking, dated when it was booked, not flown
    (/^\W{0,10}[-−–] ?\d[\d,]* ?Miles/i.test(after.slice(d.index+d[0].length)) ? awards : found).push(f);
  });
  const listed=hits.length ? +(t.match(/(?<![\d,.])(\d+) Results?\b/)?.[1]||0) : 0;
  const notes=awardNotes(found,awards);
  if (listed && listed!==hits.length) notes.push(`Delta lists ${listed} activities and ${hits.length} look like flights, so check nothing is missing.`);
  return {found,bad,notes,kind:"Delta"};
}
// American AAdvantage activity. Each flight reads as a date, then a route like "CAN-ICN" marked "Flights", then miles.
function readAmerican(text) {
  const t=text.replace(/\s+/g," ");
  const route=/(?<![A-Za-z0-9])([A-Z]{3}) ?[-–] ?([A-Z]{3})(?![A-Za-z0-9])/g;
  const hits=[...t.matchAll(route)].filter(m=>AIRPORTS.has(m[1])&&AIRPORTS.has(m[2])&&m[1]!==m[2]
    && /\bFlights\b/.test(t.slice(m.index+m[0].length, m.index+m[0].length+60)));
  const found=[], awards=[], bad=[];
  hits.forEach((m,i)=>{
    const before=t.slice(i?hits[i-1].index+hits[i-1][0].length:0, m.index);
    // the activity date is the flight date; the "Posted" date is when miles arrived
    const d=[...before.matchAll(DATE)].filter(x=>!/Posted $/.test(before.slice(0,x.index))).pop();
    if (!d) return bad.push(m[0]+" (no date)");
    const after=t.slice(m.index+m[0].length, hits[i+1]?.index ?? t.length).slice(0,90);
    const f={o:m[1],d:m[2],al:"",date:toIso(d)};     // the page doesn't say which airline flew it
    (/(?<![A-Za-z0-9])[-−–] ?\d[\d,]*/.test(after) ? awards : found).push(f);
  });
  const notes=awardNotes(found,awards);
  const shown=t.match(/Showing (\d+) of (\d+) transactions/);
  if (shown && +shown[1]<+shown[2]) notes.push(`Only ${shown[1]} of ${shown[2]} transactions were showing. Load them all and import again.`);
  return {found,bad,notes,kind:"American"};
}
// United activity page. Each flight reads as a date, then something like "UA 878 HKG - SFO".
function readUnited(text) {
  const t=text.replace(/\s+/g," ");
  const entry=/(?<![A-Z0-9])([A-Z][A-Z0-9]|[0-9][A-Z]) ?(\d{1,4}) ([A-Z]{3}) ?[-–] ?([A-Z]{3})(?!\d|[A-Z](?![a-z]))/g;   // labels may be glued on: "detailsUA 878"
  const hits=[...t.matchAll(entry)].filter(m=>AIRPORTS.has(m[3])&&AIRPORTS.has(m[4])&&m[3]!==m[4]);
  const found=[], bad=[], notes=[];
  hits.forEach((m,i)=>{
    const before=t.slice(i?hits[i-1].index+hits[i-1][0].length:0, m.index).slice(-60);
    const d=before.match(/.*(?<!\d)(\d{1,2}\/\d{1,2}\/(?:\d{4}|\d{2}))(?!\d)/);
    if (!d) return bad.push(m[0]+" (no date)");
    // negative miles on a flight means the miles were taken back, not another flight
    if (/^ ?(Award )?Miles ?[-−–] ?\d/i.test(t.slice(m.index+m[0].length))) return;
    found.push({o:m[3],d:m[4],al:m[1],date:isoDate(d[1])});
  });
  const awards=(t.match(/Air Travel Award/g)||[]).length;
  if (found.length && awards) notes.push(`Ignored ${awards} award redemption${awards===1?"":"s"} (they don't name a route).`);
  return {found,bad,notes,kind:"United"};
}
function readAirline(text) {          // works out which airline's page this is
  for (const read of [readUnited,readDelta,readAmerican]) { const r=read(text); if (r.found.length||r.notes.length) return r; }
  throw new Error("No flights found. Use the activity page on the United, Delta or American website, or enter flights by hand.");
}
async function pdfText(file) {       // PDF reader is only downloaded when a PDF is chosen
  await import("./pdf.worker.min.js");   // runs on this page, no separate worker needed
  const pdfjs=await import("./pdf.min.js");
  const doc=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false}).promise;
  let out="";
  for (let p=1;p<=Math.min(doc.numPages,30);p++) {
    const page=await (await doc.getPage(p)).getTextContent();
    out+=page.items.map(i=>i.str).join(" ")+" ";
  }
  return out;
}
function merge(found) {              // skip flights already on the list (dates within 4 days)
  const used=new Set(), skipped=[], added=[], fills=[], batch="file"+Date.now();
  for (const f of found) {
    if (!f.date && !f.y) f.y=$("year").value;
    const sameTime=g=>g.date&&f.date ? Math.abs(Date.parse(g.date)-Date.parse(f.date))<=4*864e5 : yearOf(g)===yearOf(f);
    const hit=flights.findIndex((g,i)=>!used.has(i) && g.o===f.o && g.d===f.d && sameTime(g));
    if (hit>=0) { used.add(hit); skipped.push({...f,batch}); fills.push([hit,f]); } else added.push({...f,batch});
  }
  return {added,skipped,fills};
}
function addImported({found,bad,notes=[],kind}, source) {
  const msg=$("msg");
  if (!found.length) throw new Error(notes.length ? notes.join(" ") : "No flights found. Check the format notes below.");
  if (found.length>MAX) throw new Error(TOO_MANY);
  const {added,skipped,fills}=merge(found);
  if (flights.length+added.length>MAX) throw new Error(TOO_MANY);
  change(()=>{           // matched flights pick up any airline or date they were missing
    for (const [i,f] of fills) flights[i]={...flights[i], al:flights[i].al||f.al, date:flights[i].date||f.date};
    flights.push(...added);
  });
  msg.textContent=`${kind} ${source}: added ${added.length} flight${added.length===1?"":"s"}.`
    +(skipped.length?` Skipped ${skipped.length} already on your list.`:"")
    +(added.length && !added.some(f=>yearOf(f)===$("year").value)?" None are from "+$("year").value+". Change the year at the top to see them.":"")
    +notes.map(n=>" "+n).join("")
    +(bad.length?` Couldn't read ${bad.length}: ${bad.slice(0,3).map(b=>String(b).slice(0,40)).join("; ")}`:"");
  if (skipped.length) {
    const b=Object.assign(document.createElement("button"),{className:"link",textContent:"Add them anyway"});
    b.onclick=()=>{if (change(()=>flights.push(...skipped))) msg.textContent=`Added ${skipped.length} more.`;};
    msg.append(" ",b);
  }
}
$("file").addEventListener("change",async e=>{
  const file=e.target.files[0]; if (!file) return;
  try {
    $("msg").textContent="";
    const pdf=/\.pdf$/i.test(file.name)||file.type==="application/pdf";
    if (file.size>(pdf?1e7:2e6)) throw new Error("That file is too large to be a flight list.");
    if (pdf) {
      $("msg").textContent="Reading PDF…";
      let text; try { text=await pdfText(file); } catch (err) { console.error(err); throw new Error("Couldn't open that PDF. Try copying the page text and pasting it instead."); }
      addImported(readAirline(text),"PDF");
    } else addImported(readFlights(await file.text()),"file");
  } catch (err) { $("msg").textContent=err.message; }
  e.target.value="";
});
$("pasteAdd").onclick=()=>{
  try {
    if ($("paste").value.length>5e5) throw new Error("That is too much text. Copy just your flight list.");
    addImported(readAirline($("paste").value),"text"); $("paste").value="";     // don't keep the pasted account page around
  } catch (err) { $("msg").textContent=err.message; }
};

/* ---------- saving ---------- */
let downloads=null;
if (window.claude?.use) window.claude.use("downloads").then(d=>downloads=d);
async function saveFile(filename, blob) {
  if (downloads) return downloads.save({filename, data:blob});
  const file=new File([blob],filename,{type:blob.type});
  if (!window.claude && matchMedia("(pointer:coarse)").matches && navigator.canShare?.({files:[file]})) return navigator.share({files:[file]});
  const a=Object.assign(document.createElement("a"),{href:URL.createObjectURL(blob),download:filename});
  document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
$("save").onclick=()=>{
  clearTimeout(timer); drawImage(); $("saveNote").textContent="";
  $("preview").toBlob(async blob=>{
    try { await saveFile(`flights_wrapped_${$("year").value}.png`,blob); }
    catch (e) { $("saveNote").textContent="Not saved. Please try again."; }
  },"image/png");
};
$("export").onclick=async()=>{
  const csv="origin,destination,date,airline,year\n"+flights.map(f=>[f.o,f.d,f.date,`"${f.al.replace(/^[=+\-@\t\r]/,"'$&").replace(/"/g,'""')}"`,yearOf(f)].join(",")).join("\n")+"\n";
  try { await saveFile("my_flights.csv",new Blob([csv],{type:"text/csv"})); }
  catch (e) { $("csvout").hidden=false; $("csvout").value=csv; }
};
let armed=0;
$("clear").onclick=()=>{
  if (Date.now()-armed>4000) { armed=Date.now(); $("clear").textContent="Tap again to clear all"; setTimeout(()=>$("clear").textContent="Clear all",4000); return; }
  $("find").value=""; change(()=>flights=[]); $("clear").textContent="Clear all";
};

/* ---------- start ---------- */
$("tabAdd").onclick=()=>tab(true); $("tabUp").onclick=()=>tab(false);
function tab(add) { $("paneAdd").hidden=!add; $("paneUp").hidden=add; $("tabAdd").setAttribute("aria-selected",add); $("tabUp").setAttribute("aria-selected",!add); }
$("year").addEventListener("change",()=>{ try { localStorage.setItem(KEY+".year",$("year").value); } catch (e) {} zoom={k:1,x:0,y:0}; });
for (const id of ["year","theme","title"]) $(id).addEventListener("input",refresh);
$("year").addEventListener("input",clearWarning); $("round").addEventListener("change",clearWarning);
addEventListener("resize",drawLive);
Promise.all([["PopXB","ExtraBold"],["PopSB","SemiBold"]].map(([n,w])=>
  new FontFace(n,`url(data:font/woff;base64,${DATA.fonts[w]})`).load().then(f=>document.fonts.add(f)))).catch(()=>{}).then(refresh);
refresh();
