import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {manifestText} from './stages/v5/release-core.mjs';
import {derive,html,verify} from './stages/v20/release.mjs';
import {csv} from './stages/v20/analysis.mjs';
const kit=dirname(fileURLToPath(import.meta.url));
try{
 if(process.argv.length!==5)throw Error('Usage: node qualify-v20.mjs BASE_MODULES CANDIDATE_MODULES NEW_REPORT_DIR');
 const [base,candidate,out]=process.argv.slice(2).map(x=>resolve(x));
 await mkdir(out);
 const env={PATH:process.env.PATH??'',HOME:out,USERPROFILE:out,LANG:'C.UTF-8',TZ:'UTC',NO_COLOR:'1',AMMORA_TEST_BASE_MODULES:base};
 const scrub=s=>s.split(kit).join('<kit>').split(base).join('<baseline>').split(candidate).join('<candidate>').split(out).join('<report>');
 async function run(args,expected,file,raw=false){
  const r=spawnSync(process.execPath,args,{cwd:kit,env,encoding:'utf8',timeout:600000,maxBuffer:64*1024*1024});
  if(r.error||r.signal||r.status!==expected)throw Error('Stage failed: '+file+' status '+r.status+' '+scrub((r.stderr??'').slice(0,1000)));
  await writeFile(join(out,file),raw?r.stdout:scrub(r.stdout+r.stderr),{flag:'wx'});
 }
 await run(['--import','./lab/offline-guard-v1.mjs','stages/v20/probe.mjs',base,candidate],0,'probe.json',true);
 await run(['--test','--test-reporter=spec','stages/v20/analysis.test.mjs'],0,'tests.log');
 await run(['qualify-v10.mjs',base,candidate,join(out,'v10')],1,'v10.log');
 const s=await derive(out,kit);
 await writeFile(join(out,'release.json'),JSON.stringify(s,null,2)+'\n',{flag:'wx'});
 await writeFile(join(out,'dashboard.html'),html(s),{flag:'wx'});
 await writeFile(join(out,'review.csv'),csv(s.review),{flag:'wx'});
 await writeFile(join(out,'SHA256SUMS.txt'),await manifestText(out),{flag:'wx'});
 console.log(await verify(out,kit));process.exitCode=1;
}catch(e){console.error('INCONCLUSIVE: '+e.message);process.exitCode=2;}
