import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,cp,readFile,writeFile,rm} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {readReferenceV10} from './reference.mjs';
const kit=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
async function fixture(fn){const d=await mkdtemp(join(tmpdir(),'ammora-publish-ref-'));try{const dest=join(d,'evidence/v10/reference-probe-gzip');await mkdir(join(d,'evidence/v10'),{recursive:true});await cp(join(kit,'evidence/v10/reference-probe-gzip'),dest,{recursive:true});await fn(d,dest);}finally{await rm(d,{recursive:true,force:true});}}
test('compressed reference reconstructs exact historical bytes',async()=>assert.equal((await readReferenceV10(kit)).length,5553151));
test('tampered reference fails closed',async()=>fixture(async(d,dest)=>{const p=join(dest,'005.b64'),s=await readFile(p,'ascii');await writeFile(p,s.slice(0,100)+(s[100]==='A'?'B':'A')+s.slice(101));await assert.rejects(readReferenceV10(d));}));
test('missing reference chunk fails closed',async()=>fixture(async(d,dest)=>{await rm(join(dest,'007.b64'));await assert.rejects(readReferenceV10(d),/coverage/);}));
