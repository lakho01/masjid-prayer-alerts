const fs=require('fs');require('../docs/parse.js');require('../docs/pdf.js');
const day=i=>({fajr:393-(i>>2),sunrise:498-Math.floor(i/3),dhuhr:732+(i>>2),asr:829+Math.floor(i*5/4),maghrib:965+Math.floor(i*3/2),isha:1040+Math.floor(i*5/4)});
const J={fajr_j:i=>i<16?420:415,dhuhr_j:()=>765,asr_j:i=>i<16?855:870,isha_j:i=>i<16?1080:1095};
(async()=>{const lib=await import('pdfjs-dist/legacy/build/pdf.mjs');let bad=0;for(const f of fs.readdirSync(__dirname+'/pdf')){const p=await readPdf(new Uint8Array(fs.readFileSync(__dirname+'/pdf/'+f)),lib);const r=Timetable.parse(p,f);
let e=[],c=0;const two=f[0]=='t',jam=['ditto.pdf','blanks.pdf','ramadan.pdf','two-months.pdf'].includes(f);
const want=two?59:f=='ramadan.pdf'?30:31;if(r.rows.length!=want)e.push('rows '+r.rows.length);
r.rows.forEach((x,k)=>{const i=two&&k>30?k-31:k,d0=f=='ramadan.pdf'?new Date(2027,1,8+k):new Date(2027,0,1+k);if(+new Date(x.y,x.m,x.d)!=+d0)e.push('date '+k+JSON.stringify([x.y,x.m,x.d]));
for(const[q,v]of Object.entries(day(i))){c++;if(Timetable.minutes(q,x.cells[q])!=v)e.push(k+q+x.cells[q])}
if(jam)for(const q in J){c++;const v=two?{fajr_j:420,dhuhr_j:765,asr_j:855,isha_j:1080}[q]:J[q](i);if(Timetable.minutes(q,x.cells[q])!=v)e.push(k+q+x.cells[q])}});
const fl=Timetable.check(r.rows);console.log(f,'rows',r.rows.length,'cells',c,'errors',e.length,e.slice(0,4),{filled:r.filled,guessed:r.guessed,sure:r.sure,mis:r.dayMismatch,flags:Object.keys(fl).length});bad+=e.length}
process.exitCode=bad?1:0})();
