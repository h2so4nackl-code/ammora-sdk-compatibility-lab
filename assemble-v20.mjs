import {mkdir,cp,copyFile,writeFile} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {manifestText} from './stages/v5/release-core.mjs';
import {derive,html,verify} from './stages/v20/release.mjs';
import {csv} from './stages/v20/analysis.mjs';
const kit=dirname(fileURLToPath(import.meta.url));
try{
 if(process.argv.length!==6)throw Error('Usage: node assemble-v20.mjs VERIFIED_V10_DIR PROBE_JSON TEST_LOG NEW_OUTPUT_DIR');
 const [prior,probe,tests,out]=process.argv.slice(2).map(resolvePath=>resolve(resolvePath));
 await mkdir(out);
 await cp(prior,join(out,'v10'),{recursive:true,errorOnExist:true,force:false});
 await copyFile(probe,join(out,'probe.json'));
 await copyFile(tests,join(out,'tests.log'));
 await writeFile(join(out,'v10.log'),'Assembled from separately executed, independently verified complete v10 regression. No new tests executed by assembly.\n',{flag:'wx'});
 const s=await derive(out,kit);
 await writeFile(join(out,'release.json'),JSON.stringify(s,null,2)+'\n',{flag:'wx'});
 await writeFile(join(out,'dashboard.html'),html(s),{flag:'wx'});
 await writeFile(join(out,'review.csv'),csv(s.review),{flag:'wx'});
 await writeFile(join(out,'SHA256SUMS.txt'),await manifestText(out),{flag:'wx'});
 console.log(await verify(out,kit));process.exitCode=1;
}catch(e){console.error('INCONCLUSIVE: '+e.message);process.exitCode=2;}
