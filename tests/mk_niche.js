/* © 2026 David Sichynava Все права защищены. */
// помещение с короткими выступами 150/160/380/400 мм у углов — как на скриншоте
const poly=[[0,0],[2000,0],[2000,1110],[2160,1110],[2160,1260],[2160,3330+1260],[1780,4590],[1780,4440],[400,4440],[400,4590],[0,4590],[0,1260],[-150,1260],[-150,1070],[0,1070]];
const H=2700,out=[];const line=(a,b)=>out.push(`0\nLINE\n8\n0\n10\n${a[0]}\n20\n${a[1]}\n30\n${a[2]}\n11\n${b[0]}\n21\n${b[1]}\n31\n${b[2]}`);
poly.forEach((p,i)=>{const q=poly[(i+1)%poly.length];line([...p,0],[...q,0]);line([...p,H],[...q,H]);line([...p,0],[...p,H]);});
require('fs').writeFileSync('../niche.dxf',`0\nSECTION\n2\nENTITIES\n${out.join('\n')}\n0\nENDSEC\n0\nEOF\n`);
