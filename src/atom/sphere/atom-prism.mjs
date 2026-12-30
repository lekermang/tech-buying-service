/**
 * Атом • Световые образы. Один Canvas 2D, без внешних сервисов и захвата микрофона. Иллюстрации по команде.
 * Координаты в системе сферы радиусом 100. Рёбра и частицы проходят одну проекцию.
 */
import { NEBULA, nebulaForm, nebulaNouns } from "./nebula.mjs";

const PI=Math.PI, TAU=2*PI, {sin,cos,sqrt,exp,abs,pow,min,max}=Math;
const clamp=(x,a=0,b=1)=>max(a,min(b,x)), mix=(a,b,k)=>a+(b-a)*k;
function smooth(x) { x=clamp(x);return x*x*(3-2*x) }
function random(seed=734) {return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
const hues=['#57eaff','#779eff','#c590ff','#ff8fcc','#fff2ff','#60ffd8','#ffca78','#ff847e','#8af6ff','#f2e7ff','#ff9330','#2f6dff','#a34dff'];
const C=0,B=1,V=2,P=3,W=4,G=5,Y=6,R=7,I=8,L=9,O=10,D=11,U=12;
// Холст шире стекла: ореол целиком помещается в него и нигде не обрезается.
export const SPREAD=1.52;
const K=.5/SPREAD;
// Палитры ядра: покой, слушание, размышление, речь.
const TONES=[[C,I,B,V,U],[D,B,C,D,I],[V,U,L,U,P],[Y,O,O,R,L]];
const TINT=['#8fb8ff','#2f7dff','#9a4dff','#ff8a2a'];
const toneOf=s=>s==='listening'?1:s==='thinking'||s==='processing'?2:s==='speaking'?3:0;
function surface(n){
 const c=typeof document!=='undefined'?document.createElement('canvas'):new OffscreenCanvas(n,n);
 c.width=c.height=n;return c;
}
function path(g,p,closed=false){
 g.beginPath();g.moveTo(p[0],p[1]);for(let j=2;j<p.length;j+=2)g.lineTo(p[j],p[j+1]);if(closed)g.closePath();
}
function light(g,x,y,w,h,color,a,angle=0) {
 if(!(a>0&&w>0&&h>0))return;
 g.save();g.translate(x,y);if(angle)g.rotate(angle);g.scale(w,h);
 const q=g.createRadialGradient(0,0,0,0,0,1);
 q.addColorStop(0,color);q.addColorStop(.24,color+'9b');q.addColorStop(.55,color+'32');q.addColorStop(1,color+'00');
 g.globalAlpha=clamp(a);g.fillStyle=q;g.fillRect(-1,-1,2,2);g.restore();
}
function flare(g,x,y,s,c,a,r=0) {
 light(g,x,y,s,s,c,.52*a); light(g,x,y,s*.72,s*.045,'#c9eeff',.7*a,r);
 light(g,x,y,s*.045,s*.47,'#ffffff',.5*a,r);
 light(g,x,y,s*.16,s*.16,'#ffffff',a);
}
// Thin film iridescence, Fresnel bands, caustics and soft-box reflected in curved glass.
function glass(size,n){
 const back=surface(size),front=surface(size);
 const g=back.getContext('2d'),f=front.getContext('2d');
 const pixels=g.createImageData(size,size),data=pixels.data;
 const gauss=(x)=>exp(-x*x);
 for(let py=0,j=0;py<size;py++)for(let px=0;px<size;px++,j+=4){
   const x=(px+.5-size*.5)/n,y=(py+.5-size*.5)/n,d=sqrt(x*x+y*y),e=1-d;
   if(e<0)continue;
   if(e>.48){const h=gauss((x+.4)*1.6)*gauss((y+.4)*2.1);data[j]=5+9*d*d+6*h;data[j+1]=12+10*d*d+14*h;data[j+2]=36+22*d*d+27*h;data[j+3]=212;continue}const a=Math.atan2(y,x);
   const v=.5+.5*sin(a*2.85+.9+2*sin(2*a+.35)+e*27);
   const s=.5+.5*cos(a*5-1.6+e*16);
   const ca=.48+.31*sin(a*6.4+e*43)+.19*sin(a*13+1.6-e*37);
   const gl=(.58+.42*s)*(.65+.35*ca);
   const bright=gauss((e-.008)*245)*.89+gauss(e*87)*.37;
   const wall=gl*(.9*gauss((e-.009)*43)+.48*gauss((e-.04)*23)+.24*gauss((e-.06)*9));
   const b=gauss((e-.025-.012*sin(a*8))*280)*.63*max(0,sin(a*9+1.4));
   const caustic=(gauss((e-.079+.047*sin(a*4-.9))*65)*.34+gauss((e-.14-.05*sin(6*a))*127)*.16)*ca*ca;
   const ca2=(gauss((e-.12-.099*sin(5*a+2.6))*33)*.15+gauss((e-.148-.134*cos(a*5))*84)*.34)*max(0,cos(a*8));
   const k=wall+caustic+b+ca2;
   const r=44+114*v+31*ca,gr=110+97*(1-v)+35*s;
   const h=gauss((x+.4)*1.6)*gauss((y+.4)*2.1);
   if(e>=0){
    data[j]=5+9*d*d+6*h+r*k+bright*186;
    data[j+1]=12+10*d*d+14*h+gr*k+bright*211;
    data[j+2]=36+22*d*d+27*h+300*k+bright*264;
    data[j+3]=min(255,212+k*90+bright*60);
   }
 }
 g.putImageData(pixels,0,0);
 f.translate(size/2,size/2);f.scale(n/100,n/100);
 f.beginPath();f.arc(0,0,99.86,0,TAU);f.clip();
 // Window light, sky and floor bounce. The bands are intentionally asymmetric.
 function lens(p,x,y,x2,y2,stops){
  const q=f.createLinearGradient(x,y,x2,y2);for(let t of stops)q.addColorStop(...t);
  f.fillStyle=q;f.beginPath();f.moveTo(...p[0]);for(const a of p.slice(1))f.bezierCurveTo(...a);f.closePath();f.fill();
 }
 lens([[-86,-45],[-53,-97,-10,-105,30,-84],[3,-78,-8,-65,-15,-57],[-40,-60,-66,-55,-86,-45]],-63,-87,-7,-45,[[0,'#b5efff04'],[.24,'#fbfffffa'],[.41,'#daebffce'],[.7,'#a4baff51'],[1,'#5771f300']]);
 lens([[-80,-25],[-75,-41,-68,-51,-62,-53],[-61,-49,-59,-45,-56,-42],[-68,-37,-77,-24,-80,-16]],-74,-53,-69,-21,[[0,'#ffffffc0'],[.31,'#ccdfff7c'],[1,'#a6cfff00']]);
 lens([[-74,-54],[-60,-78,-27,-100,4,-94],[-26,-89,-54,-77,-74,-54]],-65,-61,-19,-96,[[0,'#8feeff22'],[.54,'#ffffffca'],[1,'#ffffff51']]);
 lens([[82,8],[91,35,67,72,37,85],[74,71,91,36,82,8]],65,75,90,25,[[0,'#7ae3ff11'],[.35,'#f9fcffb5'],[1,'#b4ceff08']]);
 lens([[3,92],[34,89,79,71,93,26],[86,69,39,94,3,92]],69,45,36,89,[[0,'#a1a0ff20'],[.64,'#e1fbff99'],[1,'#9bcdff04']]);
 f.globalCompositeOperation='lighter';
 light(f,-48,-80,45,13,'#87dfff',.47,-.54);
 light(f,-32,-93,19,1.3,'#ffffff',.8,-.25);
 light(f,64,-68,34,5,'#c4c6ff',.45,.76);
 light(f,59,76,34,4,'#c2faff',.52,-.7);
 light(f,-82,48,20,3,'#dcd5ff',.53,1.05);
 return {back,front};
}
const wheelStops=[[165,242,223],[53,222,214],[50,190,255],[76,122,255],[150,96,255],[222,86,240],[255,72,170],[255,122,120],[255,186,92],[228,240,120]];
// Радужное колесо секторами: одинаково на всех браузерах, без conic-gradient.
function wheel(g,c,r){
 const N=140;
 for(let i=0;i<N;i++){
  const u=i/N*wheelStops.length,a=wheelStops[u|0],b=wheelStops[((u|0)+1)%wheelStops.length],k=u%1;
  g.fillStyle='rgb('+a.map((v,j)=>Math.round(mix(v,b[j],k))).join(',')+')';
  g.beginPath();g.moveTo(c,c);g.arc(c,c,r,i/N*TAU-PI/2,(i+1.6)/N*TAU-PI/2);g.closePath();g.fill();
 }
}
/** Свечение наружу. Цвет в каждой точке тот же, что у обода рядом. */
function halo(color){
 const n=320,s=surface(n),g=s.getContext('2d'),c=n/2,q=g.createRadialGradient(c,c,0,c,c,c);
 if(color){g.fillStyle=color;g.fillRect(0,0,n,n)}else wheel(g,c,n);
 for(const [r,a] of [[0,0],[.8,0],[.93,.5],[1,1],[1.07,.86],[1.16,.6],[1.26,.36],[1.36,.17],[1.45,.05],[SPREAD,0]])q.addColorStop(r/SPREAD,'rgba(0,0,0,'+a+')');
 g.globalCompositeOperation='destination-in';g.fillStyle=q;g.fillRect(0,0,n,n);return s;
}
/** Тонкий непрерывный обод: цветное сияние, яркая линия и светлая сердцевина. */
function rimRing(size,n){
 const s=surface(size),f=s.getContext('2d'),c=size/2;
 for(const [w,a] of [[max(5,n*.085),.42],[max(3.2,n*.042),.78],[max(1.8,n*.02),1]]){
  const t=surface(size),g=t.getContext('2d');wheel(g,c,c);
  g.globalCompositeOperation='destination-in';g.lineWidth=w;g.beginPath();g.arc(c,c,n*.99,0,TAU);g.stroke();
  f.globalAlpha=a;f.drawImage(t,0,0);
 }
 f.globalAlpha=.62;f.strokeStyle='#ffffff';f.lineWidth=max(.7,n*.0065);f.beginPath();f.arc(c,c,n*.99,0,TAU);f.stroke();
 return s;
}
/** Точка объёмного ядра: вращение, наклон и упругая волна, которую раскачивает громкость. */
function core(s,t,level){
 const w=s.a0+t*s.spin,q=sqrt(1-s.uy*s.uy),ux=q*cos(w),uz=q*sin(w);
 const e=(.05+.17*level)*sin(s.uy*4.2+ux*2.3+t*2.2)+(.028+.13*level)*sin(ux*5.1-t*3.4+uz*2);
 const r=min(94,91*s.rr*(1+e*(.45+s.rr))),tx=.36+.17*sin(t*.43),tz=.24*sin(t*.31);
 let x=ux*r,y=s.uy*r*.95,z=uz*r;
 const cx=cos(tx),sx=sin(tx),v=y*cx-z*sx;z=y*sx+z*cx;y=v;
 const cz=cos(tz),sz=sin(tz),u=x*cz-y*sz;y=x*sz+y*cz;x=u;
 const p=1+z*.0024;
 return [x*p,y*p,z,sin(s.uy*3.1+ux*1.7-t*1.9)];
}
function sprite(i){
 const s=surface(32),c=s.getContext('2d'),h=typeof i==='string'?i:hues[i],p=c.createRadialGradient(16,16,0,16,16,16);
 p.addColorStop(0,'#ffffff');p.addColorStop(.125,h);p.addColorStop(.205,h+'e6');p.addColorStop(.32,h+'5c');p.addColorStop(.59,h+'14');p.addColorStop(1,h+'00');
 c.fillStyle=p;c.fillRect(0,0,32,32);return s;
}
// A current is a sequence of cubic space curves. Harmonics move the control points,
// while particles continue travelling along the curve independent of frame rate.
function fields(t,p){
 const s=sin(t*.72),f=cos(t*.53),q=sin(t*.41),u=cos(t*.87);
 const x=-4+8*s, y=12+8*f-7*p;
 return [
 [[-94,-18+6*u],[-71,-20+8*s],[-60,11+9*q],[x,y],[18+6*f,41+4*s],[73,35+8*q],[52+5*u,73],[42,85],[21+4*s,92],[6,97]],
 [[-86,47+3*q],[-87,19+7*u],[-59,54+5*s],[x,y],[26,-4],[91,-47+3*f],[55+7*s,-72],[43,-83],[18,-88],[-6,-94]],
 [[-61+5*s,74],[-68,47],[-38,53],[-32+6*q,16+6*f],[-25,-33-6*s],[54,-7+8*u],[64+4*s,-41],[75,-58],[56,-69],[47,-76]],
 [[-86,45],[-58,28+7*s],[-23,58],[x,y],[23,1+7*u],[38,-42+9*s],[76,-29+9*q],[86,-26],[95,-23],[98,-5]],
 [[-91,-21],[-75,-68],[-29,-83+12*f],[-2,-60], [36,-32+8*q],[-39,1],[x,y],[32,29],[30+12*s,77],[-7,88]],
 ];
}
function cubic(k,v,side,t,band){
 const m=(k.length-1)/3,d=clamp(v)*m,a=min(m-1,d|0)*3,f=d-a/3,g=1-f,A=g*g*g,B=3*g*g*f,C=3*g*f*f,D=f*f*f;
 const h=k[a],i=k[a+1],j=k[a+2],l=k[a+3],x=h[0]*A+i[0]*B+j[0]*C+l[0]*D,y=h[1]*A+i[1]*B+j[1]*C+l[1]*D;
 const phase=v*13+band*2.9+t*.52;
 const wave=sin(v*PI)*side*(15+9.6*cos(v*9+band+t*.36))*(.81+.32*cos(side*4+v*13+t*.61));
 return [x+wave*cos(phase+side*.66),y+wave*sin(phase+side*.66),22*sin(v*9+band*2.8+t*.38)+wave];
}
function ribbons(g,k,t,a,level,lite){
 if(a<=.001)return;
 g.lineCap='round';g.lineJoin='round';
 const n=lite?2:15,glowing=lite?[[14,.05],[5,.13],[1.35,.24],[.48,.54]]:[[27,.014],[21,.016],[16,.024],[12,.035],[9,.04],[6,.06],[3.3,.11],[1.35,.22],[.48,.54]];
 for(let b=4;b>=0;b--){
  const color=['#1dc4ff','#9e5aff','#36b5ff','#b44dff','#3967ec'][b];
  const gain=a*[1,.96,.96,.63,.24][b];
  const grad=g.createLinearGradient(k[b][0][0],k[b][0][1],k[b][6][0],k[b][6][1]);
  grad.addColorStop(0,color);grad.addColorStop(.52,['#229bff','#9891ff','#21ecff','#955cff','#4187ff'][b]);grad.addColorStop(1,b===2?'#965aff':color);
  g.strokeStyle=grad;
  for(let j=0;j<=n*2;j++){
    const side=(j-n)/n, thin=exp(-abs(side)*1.8);
    const points=[];
    const steps=lite?40:72;for(let i=0;i<=steps;i++){const p=cubic(k[b],i/steps,side,t,b);points.push(p[0],p[1])}
    path(g,points);
    if(j===n){
      for(const [w,alpha] of glowing){
        g.lineWidth=w*(1+level*.24);g.globalAlpha=gain*alpha;g.stroke();
      }
    } else {
      g.lineWidth=.13+(j%3)*.07;g.globalAlpha=(.07+.36*thin)*gain*(.74+.24*sin(j*77+t+b));g.stroke();
    }
  }
  for(const [n,u] of [[0,12],[3,15],[6,19]]){
    const p=k[b][n];if(n===3&&b!==2)continue;light(g,p[0],p[1],u*1.6,u*1.6,color,.6*gain);light(g,p[0],p[1],u,u,color,.56*gain);
    light(g,p[0],p[1],u*.28,u*.28,color,.62*gain);
  }
  for(let i=0;i<2;i++){
   const v=(t*(.107+.02*b)+i*.5+b*.235)%1, p=cubic(k[b],v,0,t,b);
   flare(g,p[0],p[1],7+3*sin(t+b),color,gain*sin(v*PI)*.91,t*.31+b);
  }
 }
 const [x,y]=k[0][3];
 light(g,x,y,44,40,'#22b1ff',a*.44);light(g,x,y,22,22,'#60d6ff',a*.47);
 flare(g,x,y,32+4*sin(2*t)+level*11,'#57dfff',a*.81,-.6+t*.07);
 flare(g,x,y,15,'#97e0ff',a*.83,.2-t*.06);
}

export const FORMS = {
 ...NEBULA,
 dog:"Собака",car:"Машина",run:"Бег",sport:"Баскетбол",read:"Чтение",movie:"Кино",gaming:"Игра",bed:"Сон на кровати",tree:"Ёлка",drone:"Дрон",cloud:"Облака",rain:"Дождь",snow:"Снег",storm:"Гроза",
 idle:'Сфера',listen:'Слушаю',think:'Думаю',talk:'Говорю',robot:'Робот',face:'Лицо',smile:'Улыбка',wink:'Подмигивание',wow:'Удивление',joy:'Смех',sad:'Грусть',love:'Влюблённость',sleep:'Сон',
 cat:'Кот',fox:'Лиса',owl:'Сова',bunny:'Кролик',panda:'Панда',butterfly:'Бабочка',whale:'Кит',
 heart:'Сердце',star:'Звезда',planet:'Сатурн',galaxy:'Галактика',infinity:'Бесконечность',flower:'Цветок',dna:'ДНК',sun:'Солнце',
 photo:'Изображение',video:'Видео',music:'Музыка',code:'Код',text:'Текст',search:'Поиск',site:'Сайт',idea:'Идея',rocket:'Запуск',working:'Выполняю',confirm:'Подтверждение',done:'Готово',error:'Ошибка',stop:'Пауза',point:'Подсказка',up:'Вверх',down:'Вниз',left:'Влево',right:'Вправо',picture:'Ваше фото'
};
const portraits=['talk','robot','smile','wink','wow','joy','sad','love','sleep'];
function curve(a){
 const p=a.slice(0,2);
 for(const seg of a.slice(2)){
  const [x,y]=p.slice(-2);
  if(seg.length===2)p.push(...seg);
  else if(seg.length===4)for(let k=1;k<=15;k++){
   let f=k/15,g=1-f;p.push(g*g*x+2*f*g*seg[0]+f*f*seg[2],g*g*y+2*f*g*seg[1]+f*f*seg[3])
  }else if(seg.length===6)for(let k=1;k<=24;k++){
   let t=k/24,u=1-t;p.push(x*u**3+3*u*u*t*seg[0]+3*u*t*t*seg[2]+t**3*seg[4],y*u**3+3*u*u*t*seg[1]+3*u*t*t*seg[3]+t**3*seg[5])
  }
 }
 return p;
}
function form(key,n){
 const lines=[],seed=random(77);
 const line=(pts,c=C,w=1,b='',fill=0,z=0)=>{lines.push({p:new Float32Array(pts),c,w,b,fill,z})};
 const arc=(a,...rest)=>line(curve(a),...rest);
 const mirror=(a,c,w,b,fill,z)=>{
  const p=curve(a);line(p,c,w,b,fill,z);
  line(p.map((q,i)=>i%2?q:-q),c,w,b&&b.startsWith('e')?'eR':b,fill,z);
 };
 const param=(fn,m,...args)=>{const a=[];for(let i=0;i<=m;i++)a.push(...fn(i/m*TAU));line(a,...args)};
 const oval=(x,y,r,s,c,w=1,b='',fill=0,rot=0,z=0)=>param(a=>[x+r*cos(a)*cos(rot)-s*sin(a)*sin(rot),y+s*sin(a)*cos(rot)+r*cos(a)*sin(rot)],54,c,w,b,fill,z);
 const disk=(x,y,r,c,b='',z=5)=>oval(x,y,r,r,c,1,b,.86,0,z);
 const box=(x,y,w,h,r,...args)=>arc([x+r,y,[x+w-r,y],[x+w,y,x+w,y+r],[x+w,y+h-r],[x+w,y+h,x+w-r,y+h],[x+r,y+h],[x,y+h,x,y+h-r],[x,y+r],[x,y,x+r,y]],...args);
 const heart=(x,y,s,c,w,b)=>param(a=>[x+s*16*pow(sin(a),3),y-s*(13*cos(a)-5*cos(2*a)-2*cos(3*a)-cos(4*a))],120,c,w,b,.15);
 const eyes=(x,y,r=6,col=I)=>{
  for(let d of [-1,1]){
   const b=d===-1?'eL':'eR',u=x*d;oval(u,y,r,r*1.35,col,1.3,b,.25,0,9);
   oval(u,y,r*.54,r*.85,col,.7,b,.48,0,11);disk(u-r*.23,y-r*.49,r*.21,W,b,13);
  }
 };
 const cheeks=(x,y)=>{for(let d of [-1,1])oval(d*x,y,6,2.1,P,.76,'',.32,0,7)};
 const whiskers=()=>{for(const d of [-1,1])for(let i=-1;i<2;i++)arc([d*27,19+i*4,[d*49,17+i*7,d*70,19+i*12]],i?B:I,.72)};
 const nose=(y=15)=>{arc([-5,y,[-5,y-3,5,y-3,5,y],[0,y+6],[-5,y]],P,1.1,'',.72,12);mirror([0,y+5,[-1,y+13,-9,y+15,-13,y+8]],L,1.5,'m',0,10)};
 if(key==='firebird'){
  mirror([0,-10,[-24,-18,-46,-26,-55,-54],[-65,-25,-57,-1,-18,8],[-16,22,-9,30,0,35]],Y,1.55,'wing',.18);
  for(let i=0;i<4;i++)mirror([-4,-2,[-28,-7,-45+i*3,-18,-54+i*4,-38+i*6]],i%2?P:R,1.27,'wing');
  arc([-7,3,[-17,-24,-10,-42,10,-32],[17,-27],[8,-27],[1,-10,20,7,-4,33],[-26,59,3,60,14,43]],Y,1.76,'float',.08);
  disk(6,-30,1.6,W,'float');
 }else if(key==='dog'){
 mirror([0,-40,[-20,-44,-34,-33,-43,-15],[-52,21,-40,43,0,46]],C,1.8,'',.1);
 mirror([-26,-33,[-48,-43,-65,-29,-65,-5],[-63,23,-54,32,-42,18],[-37,-2,-37,-20,-26,-33]],Y,1.65,'ear',.18);
 eyes(20,-4,5);cheeks(31,11);
 oval(0,20,22,14,V,1.14,'',.12);
 arc([-9,10,[-7,5,7,5,9,10],[4,21,-4,21,-9,10]],I,1.6,'',.6);
 mirror([0,17,[0,27,-10,28,-14,22]],L,1.42);
 arc([-7,26,[-9,48,9,48,7,26]],P,2,'tongue',.52);line([0,26,0,34],R,.7,'tongue');
}else if(key==='car'){
 arc([-58,22,[-68,20,-68,-6,-57,-11],[-40,-15],[-29,-34,-24,-35,-5,-35],[19,-35,31,-12],[54,-7,65,2,63,18],[46,22]],I,2,'',.1);
 line([-30,-12,-21,-28,1,-28,2,-12,-30,-12],B,1.55,'',.18);
 line([8,-28,15,-26,24,-12,8,-12,8,-28],C,1.2,'',.19);
 line([-22,23,20,23],V,2.4);arc([-20,15,[2,16,19,4,43,2]],P,1.1);line([50,0,60,3],Y,3,'beat');
 for(const d of [-1,1]){const x=d*35; oval(x,23,13,13,C,2,'',.15);disk(x,23,2,W);for(let i=0;i<5;i++)line([x,23,x+10*cos(i*TAU/5),23+10*sin(i*TAU/5)],V,1,d<0?'whL':'whR')}
 for(let i=0;i<3;i++)line([-43+i*33,44,-26+i*33,44],B,1,'road');
}else if(key==='run'||key==='sport'){
 oval(11,-48,11,12,I,1.9,'',.23);arc([16,-44,[17,-41,19,-44]],Y,.9);
 line([8,-33,-4,6],V,3.8);line([-11,5,3,7],P,2.2);
 for(let d of [-1,1]){
  const c=d<0?B:I, f=d<0?'L':'R';
  line([6,-27,6,-6,26,-6],c,2.6,'arm'+f);
  line([-4,6,-4,31,-4,56,7,56],c,3,'leg'+f);
 }
 line([-42,62,52,62],B,.85); if(key==='sport'){oval(44,-5,13,13,Y,1.8,'basket',.2);line([31,-5,57,-5],Y,1,'basket');arc([44,-18,[35,-14,35,3,44,8]],Y,.9,'basket');arc([44,-18,[53,-14,53,3,44,8]],Y,.9,'basket')}
}else if(key==='read'||key==='movie'||key==='gaming'){
 const read=key==='read', game=key==='gaming';
 oval(0,-29,21,23,C,1.55,'',.1);arc([-21,-32,[-8,-29,4,-47,8,-43],[11,-36,18,-34,21,-34]],V,1.75);
 for(let d of [-1,1])disk(8*d,-28,2,I,'pupil');
 arc([-5,-19,[0,-14,6,-20]],P,1.4);
 mirror([-7,-7,[-23,-5,-34,-2,-34,25]],B,1.4);
 if(read){mirror([0,10,[-21,-1,-43,4],[-43,39],[-20,35,0,48]],I,2,'',.15);
 line([0,11,0,48],Y,1.7);for(let i=0;i<4;i++)mirror([-35,12+i*6,[-20,10+i*6,-7,17+i*6]],V,.8,'page');
 }else{
 box(-48,5,96,44,6,C,1.9,'',.16);line([-48,44,48,44],B,.85);line([0,49,0,56,-19,56,19,56],I,1.8);
 if(game){mirror([0,16,[-22,10,-23,18,-24,31],[-24,41,-17,40,-9,30],[0,30]],V,1.75);line([-17,23,-6,23,-11,23,-11,18,-11,28],I,1.8);disk(9,24,2,P,'beat');disk(16,21,2,Y,'beat');mirror([-20,-30,[-30,-33,-26,-17,-21,-18]],P,2)}
 else line([-7,14,13,24,-7,35,-7,14],Y,1.9,'beat',.17);
 }
}else if(key==='bed'){
 box(-63,10,126,22,6,C,2,'',.14);line([-63,-20,-63,42],V,2.1);line([62,2,62,42],V,2.1);
 oval(-37,-6,15,14,I,1.5,'',.15);arc([-45,-6,[-41,0,-36,-6]],P,1.6);arc([-21,8,[-19,-19,3,-23,37,-9],[56,-5,59,9]],B,2,'blanket',.15);
 for(let i=0;i<3;i++){let x=-34+17*i,y=-38-i*9;line([x,y,x+10,y,x,y+10,x+10,y+10],I,1.4,'float')}
}else if(['cloud','rain','snow','storm'].includes(key)){
 oval(24,-28,16,16,Y,1.3,'',.23);
 arc([-36,9,[-65,9,-62,-27,-34,-25],[-25,-56,13,-44,17,-22],[49,-31,65,5,35,9],[-36,9]],I,2,'float',.21);
 if(key==='storm')line([4,12,-13,36,0,36,-6,56,15,26,4,26,10,12],Y,2,'beat',.25);
 else if(key!=='cloud')for(let j=0;j<7;j++){
 let x=j*12-36,y=20+j%2*11;
 if(key==='snow'){
  for(let k=0;k<3;k++){
   const dx=4*cos(k*PI/3),dy=4*sin(k*PI/3);
   line([x-dx,y-dy,x+dx,y+dy],L,1.22,'flakes'+j)
  }
 }
 else line([x,y,x-5,y+11],C,1.85,'drops'+j);
 }
}else if(key==='tree'){
 line([0,-46,-26,-15,-15,-15,-42,14,-24,14,-52,42,52,42,24,14,42,14,15,-15,26,-15,0,-46],G,1.95,'',.12);
 line([0,44,0,55],Y,4);for(let i=0;i<9;i++)disk(-26+i%3*21+i%2*8,32-Math.floor(i/3)*17,2.4,[P,Y,L][i%3],'beat');
 const points=[];
 for(let i=0;i<=10;i++){const a=i*PI/5,r=i%2?5:12;points.push(r*sin(a),-56-r*cos(a))}
 line(points,Y,1.5,'beat',.39)
}else if(key==='drone'){
 box(-17,-3,34,15,6,C,1.8,'',.25);oval(0,16,8,8,I,1.3);disk(0,16,3,P,'beat');
 mirror([-14,1,[-45,-9],[-45,-19]],V,2.4);
 for(let d of [-1,1]){oval(d*45,-20,22,4,I,1.2,d<0?'propL':'propR');disk(d*45,-20,3,Y)}
 mirror([-16,9,[-25,27],[-33,27]],B,1.3)
}else if(portraits.includes(key)){
  // Curved front shield, side panels, antenna and articulated features.
  box(-54,-33,108,77,29,B,1.25,'',.115,-1);
  box(-48,-27,96,63,24,C,.58,'',.042,3);
  mirror([-52,15,[-57,11,-57,-9,-50,-15]],I,1.1);
  mirror([-54,24,[-63,4,-47,-30,-24,-31]],V,.45);
  mirror([-54,-7,[-67,-11,-66,23,-54,19]],V,2,'',.24,-3);
  mirror([-64,0,[-65,10]],I,2);
  arc([-24,42,[2,49,26,41]],V,1);
  arc([0,-34,[0,-52]],I,1.15,'antenna');oval(0,-57,5,5,P,1.5,'antenna',.4);disk(0,-57,1.7,W,'antenna');
  for(const d of [-1,1]){
   const x=d*21,y=1,b=d===-1?'eL':'eR';
   if(key==='love')heart(x,y,.58,P,1.64,b);
   else if(key==='joy'||key==='smile'||(key==='wink'&&d>0))arc([x-9,y+1,[x-5,y-10,x+6,y-10,x+9,y+1]],I,2.55,b,0,11);
   else if(key==='sleep')arc([x-9,y,[x,y+8,x+9,y]],I,2,b,0,11);
   else {
    oval(x,y,key==='wow'?8:5.7,key==='wow'?11:9,I,1.42,b,.64,0,11);
    disk(x-1,y-3,2.3,W,b,12);
   }
   if(key==='sad'||key==='wow')arc([x-7*d,-16,[x,-15,x+7*d,key==='sad'?-11:-16]],I,1.4);
  }
  if(key==='wow'||key==='sleep')oval(0,20,5.6,key==='wow'?7:3,P,1.9,'m',.1,0,9);
  else if(key==='sad')arc([-12,24,[0,12,12,24]],P,2,'m',0,9);
  else {
   const wide=['joy','love'].includes(key);
   arc([-14,16,[0,wide?30:24,14,16]],L,1.7,'m',0,11);
   if(wide||key==='talk')arc([-14,16,[-6,wide?34:27,6,wide?34:27,14,16]],P,1.38,'mouth',.22,10)
  }
  if(!['sleep','sad','robot'].includes(key))cheeks(32,14);
  if(key==='sleep') {line([39,-35,49,-35,39,-24,49,-24],V,1.25,'float');line([49,-53,63,-53,49,-39,63,-39],I,1.25,'float')}
 } else if(key==='face'){
  mirror([0,-67,[-39,-67,-52,-42,-48,-8],[-46,29,-23,61,-6,64],[0,65]],B,1.15,'',.05);
  mirror([-47,-16,[-38,-35,-24,-35,-9,-23]],V,.65);
  mirror([-35,-14,[-27,-23,-13,-21,-8,-14],[-16,-9,-26,-8,-35,-14]],I,1.1,'eL',.12,8);
  mirror([-38,-28,[-29,-34,-16,-33,-8,-28]],L,1.34);
  for(let x of [-21,21]){oval(x,-15,4,4,C,1.2,x<0?'eL':'eR',.6,0,11);disk(x-1,-16,1.1,W,x<0?'eL':'eR',13)}
  mirror([-8,-15,[-7,1,-17,9,-7,10],[-5,10,-3,13,0,13]],C,.69,'',0,18);
  mirror([0,24,[-5,20,-11,27,-21,23],[-11,36,-5,37,0,37]],P,1.37,'m',.2,12);
  arc([-20,23,[-9,31,9,31,20,23]],L,1.25,'m',0,13);
  for(let i=0;i<6;i++)mirror([-43+i,-30-i*2,[-51+i*3,11,-33+i*3,39,-16+i,55]],i%2?C:B,.27);
  mirror([-43,-1,[-35,3,-22,4,-12,1]],B,.51);
  mirror([-38,11,[-31,18,-28,17,-24,22]],V,.45);
  arc([-9,47,[0,49,9,47]],C,.55);
 } else if(key==='cat'){
  mirror([0,-35,[-12,-35,-16,-33,-23,-32],[-42,-45,-52,-58,-53,-52],[-56,-35,-52,-16,-48,-9],[-64,25,-35,51,0,51]],C,1.6,'',.11);
  mirror([-43,-14,[-48,-30,-46,-42],[-37,-35,-30,-28]],P,1.32,'',.2);
  mirror([-30,-1,[-22,-10,-14,-8,-12,0],[-13,10,-24,11,-30,-1]],I,1.4,'eL',.2,9);
  for(let x of [-21,21])oval(x,1,1.7,5,G,.93,x<0?'eL':'eR',.9,0,12);
  mirror([-23,-24,[-19,-19,-17,-18]],B,.81);
  line([-7,-32,0,-19,7,-32],V,1.15);
  whiskers();nose(13);cheeks(33,12);
 } else if(key==='fox'){
  mirror([0,-29,[-23,-24],[-53,-52],[-48,-8],[-60,7],[-48,8],[-55,18],[-38,19,-9,45,-4,52],[0,54]],Y,1.7,'',.15);
  mirror([-44,-10,[-46,-37],[-29,-19]],R,1.3,'',.23);
  mirror([-49,10,[-21,9,-11,26,0,48]],I,1.31,'',.11);
  mirror([-31,-1,[-23,0,-9,4,-13,10],[-20,12,-27,6,-31,-1]],I,1.58,'eL',.3,8);
  mirror([-23,-23,[-15,-14,0,24]],R,.81);oval(0,43,6,4,W,1.33,'',.5);
 } else if(key==='bunny'){
  mirror([0,-22,[-11,-22],[-13,-74,-33,-81,-35,-61],[-38,-45,-30,-22,-25,-14],[-58,10,-46,56,0,55]],I,1.55,'',.1);
  mirror([-19,-24,[-21,-51,-32,-70,-29,-48],[-28,-36,-23,-25]],P,1.31,'',.15);
  eyes(20,12,4.7);nose(23);cheeks(30,26);
 } else if(key==='panda'){
  for(let d of [-1,1]){
   oval(d*38,-30,17,17,V,1.6,'',.19);
   oval(d*22,2,12,17,V,1.35,'',.19,-d*.5);
  }
  oval(0,6,49,45,I,1.7,'',.07);
  eyes(20,1,4.6);nose(17);cheeks(32,20);
 } else if(key==='owl'){
  mirror([0,-32,[-29,-28,-42,-41,-49,-46],[-50,-24,-47,-19,-46,-15],[-68,17,-22,53,0,60]],V,1.7,'',.13);
  for(let d of [-1,1]){oval(d*23,0,21,21,C,1.32,'',.09);oval(d*23,0,16,16,I,.71);arc([d*3,-14,[d*17,-7,d*31,-33,d*42,-28]],Y,1.16)}
  eyes(23,0,7.3,Y);line([-7,16,0,28,7,16,0,13,-7,16],Y,1.21,'',.38);
  for(let i of [-15,0,15])arc([i-6,32,[i,42,i+6,32]],I,1.12);
 } else if(key==='whale'){
  arc([-60,0,[-49,-33,-9,-36,10,-12],[35,14,45,-2,49,-20],[41,-20,32,-40,34,-47],[44,-44,55,-38,55,-30],[61,-43,75,-40,79,-39],[75,-29,66,-21,59,-19],[56,25,26,45,-16,39],[-50,35,-64,21,-60,0]],C,1.81,'',.14);
  arc([-59,11,[-18,34,-6,0]],I,1.43);arc([-8,12,[11,36,26,34],[21,16,10,11]],V,1.31,'',.23);
  disk(-32,-2,3.8,W,'eL');oval(-23,-46,4,4,I,1,'float');oval(-11,-60,6,6,C,1,'float');
 } else if(key==='butterfly'){
  mirror([-3,6,[-21,-49,-78,-71,-68,-37],[-55,2,-44,3,-31,6],[-68,18,-31,77,-14,43],[-8,33,-4,18,-3,6]],V,1.67,'wing',.13);
  mirror([-4,5,[-34,-38,-72,-58,-57,-29],[-41,-9,-37,-2,-4,5]],C,1.21,'wing',.09);
  mirror([-3,10,[-34,14,-38,27,-26,40],[-17,47,-9,28,-3,10]],P,1.21,'wing',.06);
  for(let i=0;i<4;i++)mirror([-4,5,[-35,-6-i*5,-43-i*6,-15-i*7]],C,.6,'wing');
  mirror([0,-14,[-4,-27,-13,-34]],I,1.08);oval(0,4,2,21,W,1.3,'',.3);
 } else if(key==='heart')heart(0,-6,3.65,P,2.2,'beat');
 else if(key==='star'){
  const corners=Array.from({length:10},(_,i)=>{const a=i*PI/5-PI/2;return [cos(a)*(i%2?35:70),sin(a)*(i%2?35:70)]});
  const edge=(u,v)=>corners[u%10].map((x,i)=>mix(x,corners[v%10][i],.2));
  let pts=[...edge(0,9)];for(let j=0;j<10;j++){pts.push([...corners[j],...edge(j,j+1)],edge(j+1,j))}arc(pts,Y,2.18,'beat',.1);
 } else if(key==='infinity'){
  param(t=>[64*cos(t),28*sin(2*t)],146,I,2.45,'beat');
  param(t=>[58*cos(t),24*sin(2*t)],146,V,.9,'beat');
 } else if(key==='planet'){
  oval(0,0,39,39,V,1.41,'',.13);
  for(let i=-2;i<=2;i++){let y=i*13,r=sqrt(39**2-y*y);arc([-r,y,[0,y+10,r,y]],i%2?B:P,.81)}
  for(let i=0;i<4;i++)oval(0,0,72-i*3,16-i*1.5,i%2?B:I,i?1.06:1.75,'ring',0,-.4,9);
  disk(46,-43,4,I,'float');
 } else if(key==='galaxy'){
  for(let i=0;i<6;i++)param(t=>{const r=10.4*t,a=t*1.08+i*PI/3;return[r*cos(a),r*sin(a)]},105,i%2?V:C,1,'galaxy');
  disk(0,0,5,L);
 } else if(key==='flower'){
  for(let i=0;i<10;i++){let t=i*PI/5;oval(cos(t)*33,sin(t)*33,25,10,i%2?V:P,1.22,'spin',.1,t)}disk(0,0,11,Y);
 } else if(key==='sun'){
  oval(0,0,35,35,Y,1.96,'',.13);
  for(let i=0;i<12;i++){let t=TAU*i/12;line([45*cos(t),45*sin(t),59*cos(t),59*sin(t)],i%2?Y:R,2.2,'spin')}
 } else if(key==='dna'){
  for(let d of [-1,1])param(t=>[d*27*sin(t*1.5),t*20-63],106,d<0?C:P,1.71,'helix');
  for(let i=0;i<=16;i++){let x=27*sin(i*3*PI/16);line([-x,i*7.85-63,x,i*7.85-63],V,1,'helix')}
 } else if(key==='listen'){
  for(let j=-7;j<=7;j++){const v=6+28*pow(cos(.61*j),2)*(1-.078*abs(j));line([j*8,-v,j*8,v],abs(j)<3?I:abs(j)<5?C:V,3.3,'bar'+j)}
 } else if(key==='think'){
  for(let i=0;i<3;i++){oval(0,0,62,20,[V,C,I][i],1.28,'spin',0,PI*i/3);disk(62*cos(i*PI/3),62*sin(i*PI/3),3.7,W,'spin')}
  disk(0,0,7,I,'beat');
 } else if(key==='photo'){
  box(-53,-29,106,69,12,C,1.92,'',.09);
  line([-25,-29,-17,-42,17,-42,25,-29],I,1.75);
  oval(0,5,23,23,V,1.41);oval(0,5,17,17,I,1.3,'beat',.18);disk(37,-16,3,P);
  arc([-9,3,[-7,-3,-1,-5]],W,1.55);
 } else if(key==='video'){
  box(-56,-33,75,66,13,C,1.85,'',.09);
  line([19,-12,51,-29,51,29,19,12,19,-12],V,1.87,'',.16);
  line([-28,-14,-5,0,-28,14,-28,-14],I,1.55,'beat',.35);
 } else if(key==='music'){
  line([-24,27,-24,-28,40,-43,40,13],I,2.45);
  line([-24,-12,40,-27],V,2.32);
  oval(-37,31,14,10,V,1.97,'beat',.43,-.33);oval(27,18,14,10,P,1.97,'beat',.43,-.33);
 } else if(key==='code'){
  mirror([-29,-25,[-54,0],[-29,25]],C,2.58);
  line([14,-45,-14,45],P,2.6);
 } else if(key==='text'){
  box(-36,-49,72,98,10,V,1.7,'',.1);
  for(let i=0;i<4;i++)line([-21,-26+i*16,i===3?4:21,-26+i*16],i===0?I:C,2.08);
 } else if(key==='site'){
  box(-57,-40,114,80,10,C,1.93,'',.08);line([-57,-20,57,-20],V,1.41);
  for(let i=0;i<3;i++)disk(-45+i*9,-30,1.7,[P,Y,G][i]);
  box(-44,-8,32,34,4,I,1.31,'',.27);
  for(let i=0;i<3;i++)line([1,-3+i*11,i===2?27:43,-3+i*11],I,1.65);
 } else if(key==='search'){
  oval(-10,-10,36,36,C,2,'',.13);line([16,16,46,46],V,3.65);
  arc([-34,-10,[-31,-29,-13,-34]],I,1.52);
 } else if(key==='idea'){
  mirror([0,-50,[-36,-50,-47,-18,-27,6],[-20,13,-16,16,-16,26],[0,26]],Y,1.83,'',.15);
  line([-13,35,13,35],I,2.03);line([-7,44,7,44],V,2);
  mirror([-5,25,[-7,0],[-17,-10],[-10,-14],[0,-4]],I,1.22);
  for(let i=0;i<=6;i++)line([49*cos(i*PI/6),-10-49*sin(i*PI/6),59*cos(i*PI/6),-10-59*sin(i*PI/6)],Y,1.41,'beat');
 } else if(key==='rocket'){
  mirror([0,-58,[-28,-38,-25,4,-14,28],[0,28]],I,1.87,'rocket',.13);
  mirror([-20,-1,[-33,8,-40,18,-37,37],[-14,21]],V,1.69,'rocket',.17);
  oval(0,-15,10,10,C,1.7,'rocket',.26);
  arc([-9,34,[0,61],[9,34]],Y,2,'flame',.21);
 } else if(key==='working'){
  for(let i=0;i<3;i++)param(t=>[50*cos(t*.257+i*TAU/3),50*sin(t*.257+i*TAU/3)],45,[C,V,P][i],2.35,'spin');
  for(let j=-1;j<2;j++)disk(j*15,0,3.3,I,'beat');
 } else if(['done','stop','error','confirm'].includes(key)){
  const h=key==='done'?G:key==='error'?R:key==='confirm'?Y:V;
  oval(0,0,50,50,h,1.42,'',.095);
  if(key==='done')line([-30,-1,-9,19,31,-22],G,3.35);
  if(key==='error'){line([0,-25,0,6],R,3.5);disk(0,22,3.6,Y)}
  if(key==='stop'){for(let x of [-12,12])line([x,-19,x,19],V,4)}
  if(key==='confirm'){arc([-16,-13,[-13,-35,19,-35,17,-14],[16,-3,0,-3,0,9]],Y,2.82);disk(0,25,3,Y)}
 } else if(['point','up','down','left','right'].includes(key)){
  line([-50,0,53,0,20,-32],I,2.8,'arrow');line([53,0,20,32],C,2.8,'arrow');
  line([-38,-13,-23,0,-38,13],V,1.6,'arrow');
 }
 // Allocate arc-length weighted samples; the same particle IDs move between all forms.
 const segments=[];let total=0;
 for(const item of lines){
  const p=item.p;
  for(let j=2;j<p.length;j+=2){
    let u=p[j]-p[j-2],v=p[j+1]-p[j-1];total+=sqrt(u*u+v*v)*item.w;segments.push({item,j,total});
  }
 }
 const dots=[];
 if(total)for(let i=0;i<n;i++){
  const k=seed()*total;let l=0,h=segments.length-1;
  while(l<h){const a=(l+h)>>1;if(segments[a].total<k)l=a+1;else h=a}
  const {item:{p,w,c,b,z,fill},j}=segments[l],v=seed(),halo=seed()<.32;
  const r=(seed()+seed()-1)*(halo?7:1.28)*sqrt(w);
  let x=mix(p[j-2],p[j],v)+r,y=mix(p[j-1],p[j+1],v)+(seed()+seed()-1)*(halo?7:1.36)*sqrt(w);
  const inward=fill&&seed()<.19&&!b;
  if(inward){const q=sqrt(seed());x*=q;y*=q}
  const depth=10*(1-(x*x+y*y)/5100)+z+(seed()-.5)*(halo?12:5);
  dots.push({x,y,z:depth,c:i%8===0?(x>0?V:C):c,b,alpha:inward?.25:halo?.47:.87})
 }
 return {key,lines,dots};
}

function motion(key,t,level,angle){
 const face=portraits.includes(key)||['face','cat','dog','owl','fox','panda','bunny','whale'].includes(key);
 const blinking=face&& !['smile','joy','sleep','love'].includes(key);
 const eye=blinking?1-.94*exp(-((((t+.28)%3.92-3.53)/.071)**2)):1;
 const close=.12;
 const ey=key==='dog'?-4:key==='face'?-14:key==='bunny'?12:key==='whale'?-2:1;
 const yaw=(face?.095:.15)*sin(.98*t),pitch=.05*cos(.87*t);
 const tilt=key==='rocket'?-0.01+.51:face?.049*sin(.79*t):.04*sin(.76*t);
 const cy=cos(yaw),sy=sin(yaw),sp=sin(pitch),cp=cos(pitch),ct=cos(tilt),st=sin(tilt);
 const beat=1+.045*sin(t*3.1)+level*.12;
 const move=sin(t*1.52)*1.76,wing=.84+.16*cos(t*6.4);
 const spin=key==='working'?t*2.15:key==='think'?t*.92:t*.23;
 const ang={up:-PI/2,right:0,left:PI,down:PI/2,point:angle}[key]??0;
 const sr=sin(spin),cr=cos(spin),ca=cos(ang),sa=sin(ang);
 const image=key==='picture';
 // Free flight between ground impacts. Keep both seams and the ball on the same path.
 const u=(t*1.35)%1,bounce=4*u*(1-u);
 return function transform(x,y,z,b){
  switch(b){
case 'ear':x+=sin(7*t)*(y+29)*.11;break;
case 'tongue':y=26+(y-26)*(.76+.22*sin(t*9)+.13*level);break;
case 'whL':case 'whR':{let dx=x-(b==='whL'?-35:35),dy=y-23,a=t*6;x=x-dx+dx*cos(a)-dy*sin(a);y=23+dy*cos(a)+dx*sin(a);break}
case 'road':x-=sin(t*8)*11;break;
case 'armL':case 'armR':case 'legL':case 'legR':{
 if(key==='sport'){
   if(b==='armR'){const u=clamp((y+27)/21),v=clamp((x-6)/20);x+=4*u+9*v;y-=u*9+v*5*(1-bounce);break}
   if(b==='armL'){x=6-(x-6)*.68+(y+27)*-.53;y+=5;break}
   const side=b==='legL'?-1:1;
   x+=side*(y-6)*.42+max(0,1-abs(y-31)/25)*9;
   y+=6*clamp((y-6)/50);break
 }
 const arm=b[0]==='a', phase=6.9*t+(b.endsWith('R')?PI:0), ox=arm?6:-4,oy=arm?-27:6;
 let a=(arm?-1:1)*.86*sin(phase),dx=x-ox,dy=y-oy;
 if(!arm&&dy>25){
   let bend=.65+.65*cos(phase),h=dy-25;
   dy=25+h*cos(bend)+dx*sin(bend);dx=dx*cos(bend)-h*sin(bend)
 }
 x=ox+dx*cos(a)+dy*sin(a);y=oy+dy*cos(a)-dx*sin(a);break}
case 'basket':x-=5;y+=54-49*bounce;break;
case 'pupil':x+=sin(2.4*t)*2.5;break;
case 'page':y+=1.8*sin(t*2.6+x*.1);break;
case 'blanket':y+=2.2*sin(2*t);break;
case 'drops0':case 'drops1':case 'drops2':case 'drops3':case 'drops4':case 'drops5':case 'drops6':
case 'flakes0':case 'flakes1':case 'flakes2':case 'flakes3':case 'flakes4':case 'flakes5':case 'flakes6':{
 const j=+b.slice(-1),rain=b[0]==='d',d=(t*(rain?1.5:.65)+j*.371)%1;
 y+=d*23-(j%2)*11;x+=rain?-d*8:sin(t*3+j)*3;break
}
case 'propL':case 'propR':{const o=b==='propL'?-45:45;x=o+(x-o)*(.7+.3*sin(t*18));break}
   case 'eL':case 'eR':y=ey+(y-ey)*(b==='eR'&&key==='wink'?close:eye);x+=sin(1.43*t)*1.06;y-=level*1.2;break;
   case 'm': y+=(key==='face'?level*1.8:0);break;
   case 'mouth':y+=max(0,y-16)*level*1.35;break;
   case 'antenna':x+=sin(t*3.2)*(y+34)*.084;break;
   case 'wing':z+=abs(x)*sqrt(max(0,1-wing*wing))*.73;x*=wing;break;
   case 'float':y+=sin(t*2.4)*3.2;break;
   case 'beat':x*=beat;y*=beat;break;
   case 'flame':y=34+(y-34)*(.87+.25*cos(t*19));break;
   case 'spin':{const q=x*cr-y*sr;y=x*sr+y*cr;x=q;break}
   case 'arrow':{x+=4*sin(t*3);const q=x*ca-y*sa;y=x*sa+y*ca;x=q;break}
   case 'helix':z=23*cos(y*.074+t);x=x*cos(t*.9)+y*.3;break;
   case 'galaxy':{let a=t*.49,xx=x*cos(a)-y*sin(a),yy=x*sin(a)+y*cos(a);z=yy*.78;y=yy*.46-xx*.25;x=xx;break}
   case 'ring':y+=x*.13*sin(t*.71);break;
   default: if(b&&b.slice(0,3)==='bar'){const i=+b.slice(3);y*=.12+level*(1.08+.28*cos(i*.8))}
  }
  if(image)return [x,y,z];
  if(key==='run'&&y<61)y+=3+3*cos(t*13.8);
  const u=x*cy+z*sy, zz=z*cy-x*sy, v=y*cp-zz*sp, depth=y*sp+zz*cp;
  const scale=345/(345-depth)*((key==='face'||key==='bunny'||key==='whale'||key==='butterfly')?.99:1.04);
  return [(u*ct-v*st)*scale,(u*st+v*ct)*scale+move,depth];
 }
}
function drawLines(g,form,tr,alpha,level){
 g.save();g.lineJoin='round';g.lineCap='round';
 for(const {p,c,w,b,fill,z} of form.lines){
  const q=[];for(let i=0;i<p.length;i+=2){const [x,y]=tr(p[i],p[i+1],z+10*(1-(p[i]*p[i]+p[i+1]*p[i+1])/5100),b);q.push(x,y)}
  path(g,q);g.strokeStyle=hues[c];g.fillStyle=hues[c];
  if(fill){g.globalAlpha=clamp(fill*alpha);g.fill()}
  for(const [width,opacity] of [[5.9,.033],[2.65,.092],[.82,.48],[.33,.75]]){
   g.lineWidth=w*width;g.globalAlpha=alpha*opacity;g.stroke();
  }
 }
 if(form.key==='robot'||portraits.includes(form.key)){
  const [u,v]=tr(0,-57,5,'antenna');flare(g,u,v,14+level*8,hues[P],alpha);
  for(const d of [-1,1]){const [x,y]=tr(d*21,1,11,d<0?'eL':'eR');light(g,x,y,18,16,form.key==='love'?hues[P]:hues[C],.34*alpha)}
 }
 if(form.key==='think'||form.key==='galaxy')flare(g,0,0,27,'#58eeff',alpha);
 g.restore();
}
export class Prism {
 constructor(canvas,{lite=false,density=1}={}){
  this.canvas=canvas;this.g=canvas.getContext('2d',{alpha:true});
  if(!this.g)throw new Error('Canvas 2D недоступен');
  this.lite=lite;this.n=Math.round((lite?1360:3200)*clamp(density,.5,1.5));
  this.sprites=hues.map((_,i)=>sprite(i));
  this.halos=[halo(),halo(TINT[1]),halo(TINT[2]),halo(TINT[3])];
  this.tone=[1,0,0,0];this.live=true;this.fx={glow:1,motion:1,react:1};
  this.key='idle';this.t=0;this.level=0;this.angle=PI*.5;this.blend=1;this.originIdle=1;this.idle=1;
  this.art={key:'idle',dots:[],lines:[]};
  this.coords=new Float32Array(this.n*4);this.prev=new Float32Array(this.n*4);
  this.palette=new Uint8Array(this.n);this.oldColor=new Uint8Array(this.n);
  this.timing=1;this.hasFrame=false;this.size=0;
  const rand=random(721);this.star=[];
  for(let i=0;i<this.n;i++){
   const k=rand()*TAU,r=93*sqrt(rand()),curl=rand()<.72;
   this.star.push({x:r*cos(k),y:r*sin(k),z:(rand()-.5)*95,v:rand(),phase:rand()*TAU,
    spd:(.038+rand()*.068)*(i%3?-1:1),rad:.79+rand()**3*1.18,b:i%5,side:(rand()+rand()-1)*(curl?1.66:3.3),curl,wx:(rand()*2-1),wy:(rand()*2-1),lag:rand()*.27});
   const deep=rand()<.6,rr=deep?.1+.5*rand()**.72:.6+.37*rand();
   Object.assign(this.star[i],{rr,uy:(rand()*2-1)*(deep?.82:.97),a0:(i%3)*TAU/3+rr*2.7+(rand()+rand()-1)*(rand()<.66?.62:3),spin:.42+.62*(1-rr),pick:rand(),tint:rand()});
  }
 }
 resize(px){
  px=clamp(Math.round(px)||360,96,this.lite?760:1500);
  if(this.size===px)return;
  this.size=this.canvas.width=this.canvas.height=px;this.r=px*K;const q=min(px,900);this.shell=glass(q,q*K);this.rim=rimRing(q,q*K);
 }
 set(key,{instant=false,duration,angle}={}){
  if(Number.isFinite(angle))this.angle=angle;
  if(!Object.hasOwn(FORMS,key)||key==='picture'&&!this.photo)return false;
  // Во время разговора работает само ядро. Явные «эквалайзер» и «орбиты» остаются фигурами.
  const tone=toneOf(this.technical),live=key==='idle'||key==='listen'&&tone===1||key==='think'&&tone===2;
  if(live&&this.live){this.key=key;this.art={key,dots:[],lines:[]};if(instant){this.blend=1;this.echo=null}return true}
  if(key===this.key&&live===this.live&&key!=='picture'){if(instant){this.blend=1;this.echo=null}return true}
  this.outgoing=!instant&&this.blend>.42?this.art.scene:null;
  if(!instant&&this.art.lines.length&&this.blend>.42){
   this.echo={lines:this.art.lines,key:this.key,strength:smooth((this.blend-.42)/.55),angle:this.angle};
  }else if(instant||this.blend>.4)this.echo=null;
  else if(this.echo)this.echo.strength*=1-smooth(this.blend/.4);
  this.key=key;this.originIdle=this.idle;this.prev.set(this.coords);this.oldColor.set(this.palette);
  this.live=live;
  this.art.release?.();
  this.art=key==='picture' ? this.photo : live ? {key,dots:[],lines:[]} :
   nebulaForm(key,this.n,form,ready=>{if(this.art===ready)this.invalidate?.()}) ?? form(key,this.n);
  this.blend=(instant||!this.hasFrame)?1:0;
  this.timing=clamp(duration??(key==='idle'?1.16:.97),.12,3);
  return true;
 }
 // Only sample a local decoded image. No storage, upload or request.
 setImage(image,opts={}){
  const sz=132,s=surface(sz),g=s.getContext('2d',{willReadFrequently:true});
  const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height;
  if(!(w>0&&h>0))return false;
  const k=sz/min(w,h);g.drawImage(image,(sz-w*k)/2,(sz-h*k)/2,w*k,h*k);
  const a=g.getImageData(0,0,sz,sz).data,dots=[],rnd=random(89);let count=0;
  while(dots.length<this.n&&count++<this.n*36){
   const i=rnd()*sz|0,j=rnd()*sz|0,p=4*(i+j*sz),x=i-66,y=j-66;
   if(x*x+y*y>4230||a[p+3]<45)continue;
   const v=(.25*a[p]+.65*a[p+1]+.1*a[p+2])/255;
   if(rnd()>v*.84+.16)continue;
   const c=v>.8?W:a[p]>a[p+2]*1.3?P:a[p+2]>a[p+1]*1.28?V:v>.48?I:C;
   dots.push({x:x*1.19,y:y*1.19,z:v*11,b:'',alpha:.12+v*.85,c});
  }
  if(dots.length<10)return false;
  const used=dots.length;while(dots.length<this.n)dots.push(dots[dots.length%used]);
  this.photo={key:'picture',lines:[],dots};
  return this.set('picture',opts)
 }
 clearImage(){if(this.key==='picture')this.set('idle');this.photo=undefined}
 /** flow — темп движения. Превращения и отклик на звук идут в реальном времени. */
 frame(dt=0,input=0,flow=1){
  if(!this.size)this.resize(this.canvas.width);
  dt=Number.isFinite(dt)?clamp(dt,0,.1):0;this.t+=dt*clamp(flow,0,5);
  const near=dt?1-exp(-dt*6):1,tone=toneOf(this.technical),W=this.tone;
  for(let i=0;i<4;i++)W[i]+=((i===tone?1:0)-W[i])*near;
  const t=this.t,level=this.level=mix(this.level,clamp((Number(input)||0)*this.fx.react),1-exp(-dt*(input>this.level?22:11)));
  this.blend=min(1,this.blend+dt/this.timing);
  const phase=this.blend,alpha=smooth(phase),idle=this.idle=mix(this.originIdle,this.live?1:0,alpha);
  const pal=s=>TONES[s.pick<W[1]?1:s.pick<W[1]+W[2]?2:s.pick<W[1]+W[2]+W[3]?3:0];
  const {g,r,size}=this;
  g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.globalCompositeOperation='source-over';g.clearRect(0,0,size,size);
  g.save();g.translate(size/2,size/2);
  const breath=1+.009*sin(t*1.61)+.022*level,spinRim=t*.34;
  g.scale(breath,breath);
  // Ореол: радуга обода и цвет состояния, сила следует громкости.
  const power=this.fx.glow*(.86+.1*sin(t*1.3)+.75*level),full=size;
  const spill=(img,a,angle)=>{for(let v=a;v>.004;v-=1){g.save();g.rotate(angle);g.globalAlpha=min(1,v);g.drawImage(img,-full/2,-full/2,full,full);g.restore()}};
  spill(this.halos[0],power*(1-.5*(1-W[0])),spinRim);
  g.globalCompositeOperation='lighter';
  for(let i=1;i<4;i++)spill(this.halos[i],power*W[i]*.8,0);
  // Нижний блик ложится под шаром и медленно перекатывается.
  const drift=sin(t*.7)*26;g.save();g.scale(r/100,r/100);
  light(g,drift,111,62,15,W[3]>.5?'#ffb066':'#9fd4ff',.62*min(1.3,power));light(g,drift*.6,119,88,24,W[3]>.5?'#ff8a3a':W[2]>.5?'#9a5cff':'#7a7dff',.4*min(1.4,power));
  g.restore();g.globalCompositeOperation='source-over';
  g.drawImage(this.shell.back,-size/2,-size/2,size,size);g.scale(r/100,r/100);g.globalCompositeOperation='lighter';
  const technical=this.technical||this.key;
  const aura=({done:'#f5c96b',success:'#f5c96b',error:'#ff5664',confirm:'#ffbb4b',love:'#56d8c4',heart:'#56d8c4',listen:level>.17?'#367eff':'#80dfff',listening:level>.17?'#367eff':'#80dfff',talk:'#ff8a42',speaking:'#ff8a42',think:'#9564f4',thinking:'#9564f4',processing:'#9564f4',idle:'#b9d7ff'})[technical]||'#546eff';
  light(g,-15,-40,122,105,aura,.082+.085*level);
  for(let i=0;i<4;i++){const a=i*PI/2+t*.25+.62;light(g,98*cos(a),98*sin(a),26,5,i%2?'#7ea8ff':aura,.43+.15*level,a+PI/2)}
  g.save();g.beginPath();g.arc(0,0,99.77,0,TAU);g.clip();
  const tr=motion(this.key,t,level,this.angle);
  if(idle>.015){
   ribbons(g,fields(t,level),t,idle**1.67*(.34+.2*W[0]),level,true);
   const hot=1+.55*level,ox=9*sin(t*.9),oy=7*cos(t*.7);
   for(let i=0;i<4;i++)if(W[i]>.02){light(g,ox,oy,74*hot,68*hot,TINT[i],idle*W[i]*(.42+.4*level));light(g,-ox,-oy,34*hot,32*hot,hues[TONES[i][0]],idle*W[i]*(.6+.4*level))}
   light(g,-ox*1.8,oy*1.5,48,44,'#8a4dff',idle*W[0]*.4);
  }
  // Упругая плёнка у стекла: в покое едва дышит, от голоса идёт волнами.
  const skin=idle*.5+.5*(1-W[0]);
  if(skin>.02)for(let b=0;b<3;b++){
   const pts=[],m=[5,7,4][b],amp=(1.1+b*.5)+level*(11+b*3);
   for(let i=0;i<96;i++){const a=i/96*TAU,q=88-b*5+amp*(.62*sin(m*a+t*(2.3+b*.7))+.38*sin((m+3)*a-t*(3.1-b*.6)));pts.push(q*cos(a),q*sin(a))}
   path(g,pts,true);g.strokeStyle=W[0]>.6?['#57eaff','#7a8cff','#c77bff'][b]:hues[TONES[W[1]>.4?1:W[2]>.4?2:3][b]];
   for(const [w,o] of this.lite?[[4,.16],[.9,.66]]:[[7,.07],[2.4,.2],[.8,.62]]){g.lineWidth=w*(1+level*.7);g.globalAlpha=clamp(skin*o*(.55+level*.9));g.stroke()}
  }
  if(idle<.985){
   const h=1-idle;
   light(g,0,0,101,101,aura,.14*h+.2*level);
   light(g,0,12,86,80,aura,h*(.12+level*.24));
   const step=W[0]>.6?5:3;
   for(let j=0;j<this.n;j+=step){
    const s=this.star[j];if(s.rr<.5)continue;
    const [x,y,z,w]=core(s,t,level),d=s.rad*(3+.012*z+2*level);
    g.globalAlpha=clamp(h*(.34+.0024*z+.24*w)*(1+level));g.drawImage(this.sprites[pal(s)[s.tint*5|0]],x-d/2,y-d/2,d,d);
   }
  }
  if(this.echo){
   if(phase<.4)drawLines(g,this.echo,motion(this.echo.key,t,level,this.echo.angle),this.echo.strength*(1-smooth(phase/.4)),level);
   else this.echo=null;
  }
  if(this.art.lines.length&&phase>.42)drawLines(g,this.art,tr,smooth((phase-.42)/.55),level);
  if(this.outgoing){
   if(phase<.42)this.outgoing(g,t,level,1-smooth(phase/.42),this.lite);
   else this.outgoing=null;
  }
  const scene=this.art.scene?.(g,t,level,smooth((phase-.15)/.85),this.lite);
  const flying=phase<1,fade=sin(PI*phase);
  for(let i=0;i<this.n;i++){
   const s=this.star[i],j=i*4;
   let x,y,z,c,a,glint=0;
   if(this.live){
    const q=core(s,t,level);x=q[0];y=q[1];z=q[2];glint=max(0,q[3]);
    a=clamp((.5+z*.0052)*(.62+.75*glint*glint)+.3*level,.06,1);
    c=i%19===0?4:pal(s)[clamp(s.tint*.7+.3*(q[3]*.5+.5),0,.999)*5|0];
   }else if(scene){
    const q=scene(i);x=q[0];y=q[1];z=q[2];c=q[3];a=q[4];
   }else{
    const p=this.art.dots[i],q=tr(p.x,p.y,p.z,p.b);
    x=q[0];y=q[1];z=q[2];c=W[3]>.05&&this.key==='talk'&&s.pick<W[3]*.72?TONES[3][s.tint*5|0]:p.c;a=p.alpha;
   }
   if(flying){
    const f=smooth((phase-s.lag)/.73),u=sin(f*PI);
    const xx=mix(this.prev[j],x,f),yy=mix(this.prev[j+1],y,f),spin=u*(.44+.48*s.wx);
    x=xx*cos(spin)-yy*sin(spin)+u*21*s.wx;
    y=xx*sin(spin)+yy*cos(spin)+u*21*s.wy;
    z=mix(this.prev[j+2],z,f)+u*35*sin(s.phase);
    a=mix(this.prev[j+3],a,f);if(f<s.v)c=this.oldColor[i];
   }
   this.coords[j]=x;this.coords[j+1]=y;this.coords[j+2]=z;this.coords[j+3]=a;this.palette[i]=c;
   let sizeDot=s.rad*(this.live?2.75+.016*z+1.5*glint+1.7*level:2.3+.006*z+.46*fade+.5*level);
   if(this.key==='picture')sizeDot*=1+.85*alpha;
   if(scene&&this.key==='fireworks')sizeDot*=1.24;
   const shining=.7+.3*sin(s.phase+t*(2+s.v*3.4));
   g.globalAlpha=clamp(a*shining*(this.lite?1.12:.9));
   g.drawImage(this.sprites[c],x-sizeDot/2,y-sizeDot/2,sizeDot,sizeDot);
   if(i%47===0&&shining>.9)flare(g,x,y,this.live?6.5+3*level:4.2,hues[c],(shining-.9)*10*a);
  }
  g.restore();g.restore();
  g.globalAlpha=1;g.save();g.globalAlpha=.7+.3*idle;g.translate(size/2,size/2);g.scale(breath,breath);g.drawImage(this.shell.front,-size/2,-size/2,size,size);
  g.globalAlpha=1;g.save();g.rotate(spinRim);g.drawImage(this.rim,-size/2,-size/2,size,size);
  if(level>.12){g.globalCompositeOperation='lighter';g.globalAlpha=clamp(this.fx.glow*level*.9);g.drawImage(this.rim,-size/2,-size/2,size,size)}g.restore();
  g.scale(r/100,r/100);g.globalCompositeOperation='lighter';
  light(g,drift*.8,92,40,5,'#ffffff',.5*min(1.2,power));
  for(let i=0;i<3;i++){const a=2.09*i-.93+t*.21+.095*sin(t+i);flare(g,98.8*cos(a),98.8*sin(a),i?9:14,i===2?'#b9a7ff':'#8de6ff',.88,a+PI/2)}
  g.restore();this.hasFrame=true;
 }
}


// Deliberately narrow grammar. Task descriptions must stay on the normal task route.
const direct=[
 ['cosmicCat',/^(?:стань котиком|превратись в котика)$/],
 ['husky',/^(?:стань собачкой|превратись в собачку)$/],
 ['supercar',/^(?:стань машинкой|превратись в машинку)$/],
 ['run',/^(?:побежали|беги|пробегись|покажи как ты бежишь)$/],
 ['sport',/^(?:поиграй в баскетбол|займись спортом)$/],
 ['gaming',/^покажи как ты играешь(?: в игры)? на (?:пк|компьютере)$/],
 ['read',/^покажи как ты читаешь(?: книгу)?$/],
 ['movie',/^покажи как ты смотришь (?:кино|фильм)$/],
 ['bed',/^покажи как ты (?:спишь|ложишься спать)$/],
 ['fireworks',/^запусти (?:фейерверк|салют)$/],
 ['idle',/^(?:вернись|верни (?:сферу|шар)|вернись (?:в (?:шар|сферу)|к (?:сфере|шару))|стань собой|исходный вид|обычный вид)$/],
 ['smile',/^(?:улыбнись|улыбайся|улыбнись мне)$/],
 ['joy',/^(?:рассмейся|посмейся|смейся|хохочи|обрадуйся)$/],
 ['wow',/^(?:удивись|удивляйся)$/],
 ['sad',/^(?:погрусти|загрусти|грусти)$/],
 ['sleep',/^(?:усни|спи|засыпай|засни|отдохни)$/],
 ['wink',/^(?:подмигни(?: мне)?|моргни)$/],
 ['love',/^(?:влюбись|покажи любовь)$/],
 ['heart',/^(?:спасибо|благодарю)(?: тебя)?(?: атом)?$/],
 ['up',/^(?:укажи|покажи) (?:стрелкой )?вверх$/],
 ['left',/^(?:укажи|покажи) (?:стрелкой )?(?:влево|налево)$/],
 ['right',/^(?:укажи|покажи) (?:стрелкой )?(?:вправо|направо)$/],
 ['down',/^(?:укажи|покажи) (?:стрелкой )?вниз$/],
];
const nouns=[
 ...nebulaNouns,
 ['dog',/^(?:пес|пса|песик(?:а|ом)?|псом|собак(?:а|у|ой|и)|собачк(?:а|у|ой)|щен(?:ок|ка|ком))$/],
 ['car',/^(?:машин(?:к)?(?:у|а|ой)|авто|автомобил(?:ь|ем))$/],
 ['run',/^(?:бег|бегун(?:ом|а)?|бегущего человека|как человек бежит|человек бежит)$/],
 ['sport',/^(?:спорт|баскетбол|спортсмен(?:ом|а)?|как человек занимается спортом)$/],
 ['read',/^(?:чтение|(?:как )?человек читает(?: книгу)?|читающего человека)$/],
 ['bed',/^(?:как человек (?:спит|ложится спать)|спящего человека)$/],
 ['movie',/^(?:кино|(?:как )?человек смотрит (?:фильм|кино))$/],
 ['gaming',/^(?:геймер(?:а|ом)?|(?:как )?человек играет(?: в игры)? на (?:пк|компьютере))$/],
 ['tree',/^ел(?:к|очк)(?:а|ой|у)$/],
 ['drone',/^дрон(?:ом|ы|а)?$/],
 ['cloud',/^облак(?:а|о|ом)$/],
 ['rain',/^дожд(?:ь|ем)$/],
 ['snow',/^снег(?:ом)?$/],
 ['storm',/^гроз(?:а|ой|у)$/],
 ['idle',/^(?:шар|шаром|сфера|сферой|сферу|атомом|стеклянный шар|стеклянную сферу)$/],
 ['robot',/^(?:робот(?:а|ом)?|роботик(?:а|ом)?)$/],
 ['face',/^(?:лицо|лицом|человеком|человеческое лицо)$/],
 ['cat',/^(?:кот(?:а|ом)?|котик(?:а|ом)?|кошк(?:у|ой|а)|котен(?:ок|ка|ком))$/],
 ['fox',/^лис(?:а|ой|у|ичка|ичкой|ичку)$/],
 ['owl',/^(?:сов(?:а|у|ой)|совушк(?:а|у|ой))$/],
 ['bunny',/^(?:заяц|зай(?:ца|цем|чик|чиком|чика)|кролик(?:а|ом)?)$/],
 ['panda',/^панд(?:а|ой|у)$/],
 ['whale',/^кит(?:ом|а)?$/],
 ['butterfly',/^бабочк(?:а|ой|у)$/],
 ['heart',/^(?:серд(?:це|цем|ечко|ечком))$/],
 ['star',/^звезд(?:а|ой|у|очку)$/],
 ['sun',/^солнц(?:е|ем)$/],
 ['planet',/^(?:сатурн(?:ом)?|планет(?:а|ой|у))$/],
 ['galaxy',/^галактик(?:а|у|ой)$/],
 ['infinity',/^(?:знак )?бесконечност(?:ь|и|ью)$/],
 ['flower',/^цвет(?:ок|ком)$/],
 ['dna',/^днк$/],
 ['think',/^(?:атом с орбитами|орбиты)$/],
 ['photo',/^(?:фотоаппарат(?:ом)?|камер(?:у|ой|а))$/],
 ['video',/^видеокамер(?:у|ой|а)$/],
 ['music',/^(?:нот(?:у|а|ой|ы)|музыкальную ноту)$/],
 ['search',/^луп(?:у|ой|а)$/],
 ['idea',/^лампочк(?:у|ой|а)$/],
 ['rocket',/^ракет(?:а|у|ой)$/],
 ['smile',/^улыбк(?:а|у)$/],
 ['sad',/^грусть$/],
 ['wow',/^удивление$/],
 ['love',/^влюбленность$/],
 ['listen',/^(?:звуковую волну|эквалайзер)$/],
 ['code',/^значок кода$/],
 ['site',/^значок сайта$/],
 ['text',/^значок текста$/],
 ['point',/^стрелк(?:у|ой|а)$/]
];
function clean(text){return String(text??'').toLowerCase().replace(/ё/g,'е').replace(/[,!.?…«»]/g,' ').replace(/\s+/g,' ').trim().replace(/^(?:атом|atom) /,'').replace(/^(?:а )?теперь /,'').replace(/^пожалуйста /,'').replace(/ пожалуйста$/,'')}
export function prismCommand(text,loose=false){
 const q=clean(text);if(!q||q.length>76)return null;
 for(const [key,re] of direct)if(re.test(q))return key;
 const m=q.match(/^(?:стань|сделайся|превратись (?:в|во)|покажи(?: мне)?|будь|изобрази|прими форму) (.+)$/);
 if(m||loose){const requested=m?.[1]??q;for(const [key,re] of nouns)if(re.test(requested))return key}
 if(loose)for(const [key,label] of Object.entries(FORMS))if(key!=='picture'&&clean(label)===q)return key;
 return null;
}
export function statusForm(state='idle',phase='',answer='',kind=''){
 const important={photo:'photo',quote:'confirm',wait:({image:'photo',video:'video',music:'music',tts:'listen',text:'text',site:'site',code:'code'})[kind]||'working',result:'done',error:'error'}[phase]||
  {quoting:'think',confirm:'confirm',sending:'think',error:'error'}[answer];
 if(important)return important;
 const status=String(state).toLowerCase();
 if(status==='executing'||status==='working')return ({image:'photo',video:'video',site:'site',music:'music',tts:'listen',text:'text',code:'code'})[kind]||'working';
 return ({idle:'idle',listening:'listen',speaking:'talk',transcribing:'think',thinking:'think',processing:'think',success:'done',interrupted:'stop',error:'error'})[status]||'idle';
}
export function angleTo(origin,destination){
 const a=origin.getBoundingClientRect(),b=destination.getBoundingClientRect();
 return Math.atan2(b.top+(b.height-a.height)/2-a.top,b.left+(b.width-a.width)/2-a.left)
}
/** Browser host. One loop per canvas, no RAF when hidden, frozen or offscreen. */
export function mountPrism(canvas,settings={}){
 const mq=window.matchMedia('(prefers-reduced-motion: reduce)');
 const lite=settings.lite??(window.matchMedia('(max-width: 720px)').matches||navigator.hardwareConcurrency<=4);
 const player=new Prism(canvas,{lite,density:settings.density});
 let raf=0,dead=false,visible=true,last=0,frozen=false,rate=1,level=0,slow=0,cost=0,pace=0,half=false,weak=0;
 const calm=()=>frozen||mq.matches;
 function enabled(){return !dead&&visible&&!document.hidden}
 function cancel(){cancelAnimationFrame(raf);raf=0;last=0}
 function draw(now){
   raf=0;if(!enabled()||calm())return;
   const gap=last?now-last:16.67,limit=half?1000/30-1:1000/60-1;
   if(!last||gap>=limit){
     last=now;let amp=settings.getLevel?.()??level;
     const dt=min(.08,gap/1000);
     const began=performance.now();
     player.frame(dt,amp,rate*player.fx.motion);
     // Телефон рисует 60 кадров, пока успевает; иначе 30 ровных вместо рывков.
     cost+=(performance.now()-began-cost)*.08;
     pace+=(gap-pace)*.05;
     if(!half&&(cost>9||pace>25)){half=true;pace=33;weak++}else if(half&&weak<2&&cost<3.5&&pace<35)half=false;
     if(gap>58&&gap<180)slow++;else slow=max(0,slow-.2);
     if(slow>14&&player.n>1200&&player.blend>=1&&player.key!=='picture'){
       slow=0;player.lite=true;player.n=Math.floor(player.n*.73);
     }
   }
   if(enabled()&&!calm())raf=requestAnimationFrame(draw);
 }
 function wake(){
   cancel();if(!enabled())return;
   if(calm()){player.blend=1;player.frame(0,0)}
   else raf=requestAnimationFrame(draw)
 }
 function resize(){
   const w=canvas.getBoundingClientRect().width||canvas.clientWidth;
   if(!w||dead)return;
   const size=Math.round(Math.max(144,w*min(lite?2:2.4,window.devicePixelRatio||1)));
   player.resize(size);if(calm())player.blend=1;player.frame(0,level);wake();
 }
 player.invalidate=()=>{if(calm()&&enabled())player.frame(0,0)};
 function watch(){wake()}
 let ro,io;
 if(typeof ResizeObserver!=='undefined'){ro=new ResizeObserver(resize);ro.observe(canvas)}
 else window.addEventListener('resize',resize);
 if(typeof IntersectionObserver!=='undefined'){
  io=new IntersectionObserver(entries=>{visible=!!entries[entries.length-1]?.isIntersecting;wake()});io.observe(canvas);
 }
 document.addEventListener('visibilitychange',watch);mq.addEventListener?.('change',watch);resize();
 return {
  set(key,opts={}){
   if(dead)return false;
   const ok=player.set(key,{...opts,instant:calm()||opts.instant});
   if(calm()&&enabled())player.frame(0,0);
   return ok;
  },
  state(value){player.technical=value==='idle'?'':value},
  level(n){level=clamp(Number(n)||0)},
  speed(n){rate=clamp(Number(n)||1,.25,2.5)},
  tune(fx){Object.assign(player.fx,fx);if(calm()&&enabled())player.frame(0,0)},
  freeze(value){if(frozen!==!!value){frozen=!!value;wake()}},
  image(image){const ok=player.setImage(image,{instant:calm()});if(calm())player.frame(0,0);return ok},
  forget(){player.clearImage();if(calm())wake()},
  pointTo(target){return this.set('point',{angle:angleTo(canvas,target)})},
  resize,
  destroy(){if(dead)return;dead=true;cancel();ro?.disconnect();io?.disconnect();window.removeEventListener('resize',resize);
    document.removeEventListener('visibilitychange',watch);mq.removeEventListener?.('change',watch);
    player.invalidate=undefined;player.outgoing=null;player.art.release?.();
    player.photo=undefined;player.art={key:'idle',dots:[],lines:[]};player.shell=player.rim=null;player.sprites=[];player.halos=[];}
 };
}
