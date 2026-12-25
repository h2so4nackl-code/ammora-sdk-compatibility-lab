import {readReferenceV10} from './reference.mjs';
import {readFile,lstat} from 'node:fs/promises';
import {join} from 'node:path';
import {sha} from '../../lab/artifact-provenance.mjs';
import {verifyFinal,escapeHtml} from '../v5/release-core.mjs';
import {verifyManifest} from '../v2/report-evidence.mjs';
import {testCounts,checkCounts} from '../../lab/qualification-controls.mjs';
import {deepStrictEqual} from 'node:assert';
export const TESTS=23;
export function summarize(previous,probe,counts){
 if(previous.sdkUpgrade!=='BLOCK_UPGRADE'||previous.totalTests!==168||previous.expectedFailures!==2)throw Error('Missing known blocked reference');
 checkCounts(counts,{tests:TESTS,pass:TESTS,fail:0});
 if(probe.version!=='10.0.0'||probe.v6.fileCounts.length!==2||probe.v7.counts.length!==2||probe.v9.cases!==31)throw Error('Incomplete stage coverage');
 return {version:'10.0.0',qualification:'PASS_REPRODUCED_REFERENCE',sdkUpgrade:'BLOCK_UPGRADE',exitCode:1,totalTests:previous.totalTests+TESTS,passed:previous.totalTests-2+TESTS,expectedFailures:2,unexpectedFailures:0,sourceRevision:probe.sourceRevision,probeSha256:sha(JSON.stringify(probe)),packageFiles:probe.v6.fileCounts,changedPackageEntries:probe.v6.files.length,abiExports:probe.v7.counts,removedABI:probe.v7.removed,changedABIExports:probe.v7.changed.length,sourceFiles:probe.v8.sourceFiles,importOccurrences:probe.v8.imports.length,removedRuntime:probe.v8.removedRuntime,behaviorCases:probe.v9.cases,behaviorChanges:probe.v9.changed,scope:'Pinned local package, static ABI/import and pure validator checks. No independent audit, onchain qualification, network calls, signing or transactions.'};
}
export function html(s){const e=escapeHtml;return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>Ammora Lab 10.0</title><style>body{font:16px system-ui;max-width:900px;margin:2rem auto;padding:1rem;background:#111b26;color:#e2eef9}pre{white-space:pre-wrap;overflow-wrap:anywhere}strong{color:#ffa86b}</style><h1>Ammora Lab 10.0</h1><a href="v5/dashboard.html">Prior stage dashboard</a><p><strong>'+e(s.sdkUpgrade)+'</strong> — '+e(s.qualification)+'</p><p>'+e(s.scope)+'</p><pre>'+e(JSON.stringify(s,null,2))+'</pre></html>\n';}
export async function derive(dir,kit){
 const previous=await verifyFinal(join(dir,'v5'),kit),fresh=await readFile(join(dir,'probe.json')),ref=await readReferenceV10(kit);
 if(sha(fresh)!==sha(ref))throw Error('New probe evidence differs from pinned reference');
 const probe=JSON.parse(fresh),counts=testCounts(await readFile(join(dir,'new-tests.log'),'utf8'));
 return summarize(previous,probe,counts);
}
export async function verify(dir,kit){
 const m=await verifyManifest(dir);
 const top=[...m.entries.keys()].filter(k=>!k.startsWith('v5/')).sort();
 deepStrictEqual(top,['dashboard.html','new-tests.log','probe.json','release.json','v5.log']);
 const s=await derive(dir,kit);
 deepStrictEqual(JSON.parse(await readFile(join(dir,'release.json'),'utf8')),s);
 if(await readFile(join(dir,'dashboard.html'),'utf8')!==html(s))throw Error('Dashboard differs');
 return {status:'VERIFIED_PINNED_REPORT',sdkUpgrade:s.sdkUpgrade,files:m.files,totalTests:s.totalTests,expectedFailures:s.expectedFailures,probeSha256:s.probeSha256};
}
