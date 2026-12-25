#!/usr/bin/env node
import {readFile,readdir,lstat} from "node:fs/promises";
import {dirname,join,relative,sep} from "node:path";
import {fileURLToPath} from "node:url";
import {sha} from "./lab/artifact-provenance.mjs";
const root=dirname(fileURLToPath(import.meta.url));
try{
 const manifest=await readFile(join(root,"SHA256SUMS.txt"),"utf8");
 const entries=new Map();
 for(const line of manifest.trimEnd().split(/\r?\n/)){
  const m=/^([0-9a-f]{64})  (\S.*)$/.exec(line);
  if(!m||m[2].split("/").some(part=>!part||part==="."||part==="..")||m[2].includes("\\")||m[2]==="SHA256SUMS.txt"||entries.has(m[2]))throw Error("Invalid manifest entry");
  entries.set(m[2],m[1]);
 }
 const observed=new Set();
 async function walk(dir){
  for(const name of await readdir(dir)){
   const f=join(dir,name),s=await lstat(f),key=relative(root,f).split(sep).join("/");
   if(s.isSymbolicLink())throw Error("Unexpected link: "+key);
   if(s.isDirectory())await walk(f);
   else if(s.isFile()){
    if(key==="SHA256SUMS.txt")continue;
    if(!entries.has(key)||sha(await readFile(f))!==entries.get(key))throw Error("Missing match: "+key);
    observed.add(key);
   }else throw Error("Unexpected file type: "+key);
  }
 }
 await walk(root);
 if(observed.size!==entries.size)throw Error("Missing manifest files");
 console.log("Verified "+observed.size+" files against release manifest. This is integrity, not a signature.");
}catch(e){console.error(e.message);process.exitCode=2;}
