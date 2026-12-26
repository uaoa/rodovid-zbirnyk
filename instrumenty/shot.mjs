// Драйвер Chrome через DevTools без залежностей
import {spawn} from 'node:child_process';import {writeFileSync,mkdtempSync,existsSync} from 'node:fs';
const PORT=20000+process.pid%20000;const S=process.argv[2],url=process.argv[3],w=+process.argv[4]||1400,h=+process.argv[5]||1000,dark=process.argv[6]==='dark';
const CH=[process.env.CHROME,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge','C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe','C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'].find(f=>f&&existsSync(f));if(!CH)throw new Error('не знайдено Chrome чи Edge: вкажи шлях у змінній CHROME');
const p=spawn(CH,['--headless=new','--remote-debugging-port='+PORT,'--user-data-dir='+mkdtempSync(S+'/chr-'),`--window-size=${w},${h}`,'--allow-file-access-from-files','about:blank'],{stdio:'ignore'});
const zz=t=>new Promise(r=>setTimeout(r,t));let ws;
for(let i=0;i<40&&!ws;i++){await zz(250);try{const l=await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();ws=l.find(x=>x.type==='page')?.webSocketDebuggerUrl}catch{}}
const s=new WebSocket(ws);await new Promise(r=>s.onopen=r);let n=0;const W={},err=[];
s.onmessage=e=>{const m=JSON.parse(e.data);if(m.id)W[m.id]?.(m);if(m.method==='Runtime.exceptionThrown')err.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')err.push(m.params.args.map(a=>a.value).join(' '))};
const cmd=(method,params={})=>new Promise(r=>{const id=++n;W[id]=r;s.send(JSON.stringify({id,method,params}))});
await cmd('Runtime.enable');await cmd('Page.enable');await cmd('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:w<600});
if(dark)await cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'dark'}]});
await cmd('Page.navigate',{url});await zz(2500);
export const ev=async x=>{const r=await cmd('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true});return r.result.exceptionDetails?('ERR '+r.result.exceptionDetails.exception?.description):r.result.result.value};
export const shot=async f=>{const r=await cmd('Page.captureScreenshot',{format:'jpeg',quality:82});writeFileSync(S+'/'+f,Buffer.from(r.result.data,'base64'))};
export {zz,err};export const done=()=>{console.log('помилки:',err.length?err:'немає');s.close();p.kill()};
