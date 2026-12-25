import {readFile,readdir,lstat} from 'node:fs/promises';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {sha} from '../../lab/artifact-provenance.mjs';
// Public-kit packaging: reproduce the exact reference bytes from bounded text chunks.
export async function readReferenceV10(kit){
 const dir=join(kit,'evidence/v10/reference-probe-gzip');
 const names=Array.from({length:8},(_,i)=>String(i).padStart(3,'0')+'.b64');
 if(JSON.stringify((await readdir(dir)).sort())!==JSON.stringify(names))throw Error('Reference chunk coverage mismatch');
 let b64='';
 for(const name of names){const file=join(dir,name),s=await lstat(file);if(!s.isFile()||s.isSymbolicLink()||s.size>48001)throw Error('Invalid reference chunk');const chunk=(await readFile(file,'ascii')).trim();if(!/^[A-Za-z0-9+/]+={0,2}$/.test(chunk))throw Error('Invalid reference encoding');b64+=chunk;}
 const raw=gunzipSync(Buffer.from(b64,'base64'),{maxOutputLength:5553151});
 if(raw.length!==5553151||sha(raw)!=='46933dc4726d9d8a523ad36a901c50f502d6267daf65834737437b7ea62363cc')throw Error('Reference digest mismatch');
 return raw;
}
