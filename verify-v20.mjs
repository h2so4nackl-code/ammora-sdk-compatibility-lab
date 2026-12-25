import {verify} from './stages/v20/release.mjs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
try{if(process.argv.length!==3)throw Error('Usage: node verify-v20.mjs REPORT_DIR');console.log(await verify(resolve(process.argv[2]),dirname(fileURLToPath(import.meta.url))));}catch(e){console.error('INCONCLUSIVE: '+e.message);process.exitCode=2;}
