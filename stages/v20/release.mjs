import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {deepStrictEqual} from 'node:assert';
import {sha} from '../../lab/artifact-provenance.mjs';
import {verify as verifyV10} from '../v10/release.mjs';
import {verifyManifest} from '../v2/report-evidence.mjs';
import {testCounts,checkCounts} from '../../lab/qualification-controls.mjs';
import {escapeHtml} from '../v5/release-core.mjs';
import {review,csv} from './analysis.mjs';
export const TESTS=30;
export function summarize(previous,probe,counts){
 if(previous.sdkUpgrade!=='BLOCK_UPGRADE'||previous.totalTests!==191||previous.expectedFailures!==2)throw Error('Missing prior blocked reference');
 checkCounts(counts,{tests:TESTS,pass:TESTS,fail:0});
 if(probe.version!=='20.0.0'||JSON.stringify(review(probe))!==JSON.stringify(probe.review))throw Error('Invalid review coverage');
 return {version:'20.0.0',qualification:'PASS_REPRODUCED_REFERENCE',sdkUpgrade:'BLOCK_UPGRADE',totalTests:previous.totalTests+TESTS,passed:previous.totalTests-2+TESTS,expectedFailures:2,unexpectedFailures:0,probeSha256:sha(JSON.stringify(probe)),review:probe.review,scope:'Pinned offline SDK evidence; local pure calldata codec fixtures only. No blockchain, wallet, signing or production qualification.'};
}
export function html(s){return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>Ammora Lab 20.0</title><style>body{font:16px system-ui;max-width:900px;margin:2rem auto;padding:1rem;background:#111b26;color:#e2eef9}pre{white-space:pre-wrap;overflow-wrap:anywhere}table{border-collapse:collapse;width:100%}td,th{padding:.5em;border:1px solid #53677d}</style><h1>Ammora Lab 20.0</h1><p>'+escapeHtml(s.sdkUpgrade)+'</p><p>'+escapeHtml(s.scope)+'</p><table><tr><th>Evidence</th><th>Status</th><th>Count</th></tr>'+s.review.map(r=>'<tr><td>'+escapeHtml(r.group)+'</td><td>'+escapeHtml(r.status)+'</td><td>'+r.count+'</td></tr>').join('')+'</table><pre>'+escapeHtml(JSON.stringify(s,null,2))+'</pre></html>\n';}
export async function derive(dir,kit){
 const previous=await verifyV10(join(dir,'v10'),kit),fresh=await readFile(join(dir,'probe.json')),reference=await readFile(join(kit,'evidence/v20/reference-probe.json'));
 if(sha(fresh)!==sha(reference))throw Error('Probe drift');
 const probe=JSON.parse(fresh),counts=testCounts(await readFile(join(dir,'tests.log'),'utf8'));
 return summarize(previous,probe,counts);
}
export async function verify(dir,kit){
 const m=await verifyManifest(dir),top=[...m.entries.keys()].filter(k=>!k.startsWith('v10/')).sort();
 deepStrictEqual(top,['dashboard.html','probe.json','release.json','review.csv','tests.log','v10.log']);
 const s=await derive(dir,kit);
 deepStrictEqual(JSON.parse(await readFile(join(dir,'release.json'),'utf8')),s);
 if(await readFile(join(dir,'dashboard.html'),'utf8')!==html(s)||await readFile(join(dir,'review.csv'),'utf8')!==csv(s.review))throw Error('Presentation differs');
 return {status:'VERIFIED_PINNED_REPORT',sdkUpgrade:s.sdkUpgrade,files:m.files,totalTests:s.totalTests,expectedFailures:s.expectedFailures};
}
