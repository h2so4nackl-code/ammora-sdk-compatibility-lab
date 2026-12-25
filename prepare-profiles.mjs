#!/usr/bin/env node
import {mkdir,copyFile,readFile} from "node:fs/promises";
import {resolve,dirname,join} from "node:path";
import {fileURLToPath} from "node:url";
import {sha} from "./lab/artifact-provenance.mjs";
const root=dirname(fileURLToPath(import.meta.url));
try{
 if(process.argv.length!==3)throw Error("Usage: node prepare-profiles.mjs NEW_PROFILE_DIR");
 const destination=resolve(process.argv[2]),pins=JSON.parse(await readFile(join(root,"pins.json"),"utf8"));
 for(const v of ["043","044"]){
  if(sha(await readFile(join(root,"profiles/package-sdk"+v+".json")))!==pins.profiles[v].manifestSha256||sha(await readFile(join(root,"profiles/package-lock-sdk"+v+".json")))!==pins.profiles[v].lockSha256)throw Error("Pinned profile changed");
 }
 await mkdir(destination,{recursive:false});
 for(const v of ["043","044"]){
  await mkdir(join(destination,v));
  await copyFile(join(root,"profiles/package-sdk"+v+".json"),join(destination,v,"package.json"));
  await copyFile(join(root,"profiles/package-lock-sdk"+v+".json"),join(destination,v,"package-lock.json"));
 }
 console.log("Prepared both locked profiles. No package installation or network requests made.");
}catch(e){console.error(e.message);process.exitCode=2;}
