/* © 2026 David Sichynava Все права защищены. */
const C=require('../build/public/js/core.js');
let rs=3;const R=()=>(rs=(rs*16807)%2147483647)/2147483647-0.5;
// 5x3 комнат, внутренний контур каждой, стены 150..250
const cols=[0,4600,9300,13900,18700,23200],rows=[0,4300,8800,13000];const t=[180,200,150,250,170];
const rooms=[];for(let i=0;i<5;i++)for(let j=0;j<3;j++){const x0=cols[i]+(i?t[i%5]/2:0),x1=cols[i+1]-t[(i+1)%5]/2,y0=rows[j]+(j?100:0),y1=rows[j+1]-100;rooms.push({poly:[[x0,y0],[x1,y0],[x1,y1],[x0,y1]],H:2750+Math.round(R()*30)});}
const ang=0.33,sh=0.006;const T=(p,z)=>{const x=p[0]+p[1]*sh+R()*8,y=p[1]+R()*8,c=Math.cos(ang),s=Math.sin(ang);return[c*x-s*y+5000,s*x+c*y-2000,z-1400]};
const out=[];const line=(a,b)=>out.push(`0\nLINE\n8\n0\n10\n${a[0]}\n20\n${a[1]}\n30\n${a[2]}\n11\n${b[0]}\n21\n${b[1]}\n31\n${b[2]}`);
let doors=0,notches=0;
rooms.forEach((rm,ri)=>{const P=rm.poly,n=4,cz=rm.H;
 for(let k=0;k<n;k++){const A=P[k],B=P[(k+1)%n],a0=T(A,0),b0=T(B,0);line(T(A,cz),T(B,cz));line(T(A,0),T(A,cz));
  const L=Math.hypot(B[0]-A[0],B[1]-A[1]),u=[(B[0]-A[0])/L,(B[1]-A[1])/L],o=[u[1],-u[0]]; // наружу для CCW
  if(k===0&&ri%3!==0){ // дверь в нижней стене: половина комнат — карманом с откосом
   const s0=L/2-400,s1=L/2+400,at=(s,d=0)=>[A[0]+u[0]*s+o[0]*d,A[1]+u[1]*s+o[1]*d];doors++;
   if(ri%2){notches++;const d=200;line(a0,T(at(s0),0));line(T(at(s0),0),T(at(s0,d),0));line(T(at(s0,d),0),T(at(s1,d),0));line(T(at(s1,d),0),T(at(s1),0));line(T(at(s1),0),b0);}
   else{line(a0,T(at(s0),0));line(T(at(s1),0),b0);}
  } else line(a0,b0);
 }
 // мусорная линия у пола
 const c=[(P[0][0]+P[2][0])/2,(P[0][1]+P[2][1])/2];line(T([c[0]-700,c[1]+300],5),T([c[0]-300,c[1]+300],5));
 // коммуникации
 for(let q=0;q<4;q++){const k=q%4,A=P[k],B=P[(k+1)%4],f=0.2+0.6*Math.abs(R()),p=[A[0]+(B[0]-A[0])*f,A[1]+(B[1]-A[1])*f],z=[300,900,1100,2400][q];const pp=T(p,z);line([pp[0]-50,pp[1],pp[2]],[pp[0]+50,pp[1],pp[2]]);line([pp[0],pp[1],pp[2]-50],[pp[0],pp[1],pp[2]+50]);}
});
// колонна в комнате 7
{const r=rooms[7].poly,cx=(r[0][0]+r[2][0])/2+600,cy=(r[0][1]+r[2][1])/2-500,s=250,q=[[cx-s,cy-s],[cx+s,cy-s],[cx+s,cy+s],[cx-s,cy+s]];for(let k=0;k<4;k++){line(T(q[k],0),T(q[(k+1)%4],0));line(T(q[k],2750),T(q[(k+1)%4],2750));}}
const text=`0\nSECTION\n2\nENTITIES\n${out.join('\n')}\n0\nENDSEC\n0\nEOF\n`;
require('fs').writeFileSync(require('path').join(require('os').tmpdir(),'4meter-tests-big.dxf'),text);
let t0=Date.now();const f=C.makeFile('../big.dxf',text);C.assemble([f]);const m=C.build([f],{});
console.log('ms',Date.now()-t0,'area',m.loops.filter(l=>l.kind==='room').reduce((a,l)=>a+l.area,0).toFixed(1),'doors',doors,'notches',notches);
console.log(m.report.map(r=>r.t).join('\n'));
const k=m.loops.map(l=>l.kind+(l.closed?'':'(open)')+':'+l.walls.length);console.log(k.join(' '));
console.log('openings',m.openings.map(o=>o.kind[0]+Math.round(o.s1-o.s0)+(o.twinOf?'t':'')).join(' '));
const ts={};m.walls.forEach(w=>ts[w.tSrc+':'+w.t]=(ts[w.tSrc+':'+w.t]||0)+1);console.log(ts);
console.log('comms',m.comms.length,[...new Set(m.comms.map(c=>c.surface+':'+c.type))]);
console.log('notsnapped',m.walls.filter(w=>!w.snapped).map(w=>w.note));
