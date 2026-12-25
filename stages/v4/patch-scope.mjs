import {readFile,readdir,lstat} from "node:fs/promises";
import {join,relative,sep} from "node:path";
import {sha} from "../../lab/artifact-provenance.mjs";
const fail=message=>{throw Error(message)};
export const allowed=["src/launch/team/policy.ts","tests/atomic-team.test.ts","tests/team-recipients.test.ts"];
export function verifyHeaders(patch,pinnedSha){
 if(typeof patch!=="string"||sha(patch)!==pinnedSha)fail("Patch digest mismatch");
 const seen=[];
 for(const line of patch.split("\n")){
  if(line.startsWith("diff --git ")){
   const m=/^diff --git a\/([^ ]+) b\/([^ ]+)$/.exec(line);if(!m||m[1]!==m[2]||!allowed.includes(m[1])||seen.includes(m[1]))fail("Unexpected patch target");
   seen.push(m[1]);
  }
  if(/^(new file mode|deleted file mode|old mode|new mode|rename from|rename to|copy from|copy to|GIT binary patch|Binary files)/.test(line))fail("Unsupported patch operation");
  if(/^--- /.test(line)&&!allowed.some(x=>line==="--- a/"+x))fail("Unexpected old patch path");
  if(/^\+\+\+ /.test(line)&&!allowed.some(x=>line==="+++ b/"+x))fail("Unexpected new patch path");
 }
 if(JSON.stringify(seen.sort())!==JSON.stringify([...allowed].sort()))fail("Incomplete patch coverage");
 return seen;
}
export async function fileInventory(root){
 const out={};
 async function walk(dir){
  for(const name of (await readdir(dir)).sort()){
   const f=join(dir,name),s=await lstat(f),key=relative(root,f).split(sep).join("/");
   if(s.isSymbolicLink())fail("Unexpected link in source review");
   if(s.isDirectory())await walk(f);
   else if(s.isFile())out[key]={sha256:sha(await readFile(f)),bytes:s.size};
   else fail("Unexpected special source entry");
  }
 }
 await walk(root);return out;
}
export function checkScope(before,after){
 const keys=[...new Set([...Object.keys(before),...Object.keys(after)])].sort(),changes=[];
 for(const k of keys){
  const a=before[k],b=after[k];
  if(!a||!b)fail("Source file added or deleted: "+k);
  if(a.sha256!==b.sha256||a.bytes!==b.bytes)changes.push({path:k,before:a,after:b});
 }
 if(JSON.stringify(changes.map(r=>r.path))!==JSON.stringify([...allowed].sort()))fail("Patch changed unexpected source scope");
 return changes;
}
