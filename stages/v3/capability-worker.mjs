import {readFile,writeFile,realpath} from "node:fs/promises";
import {join,resolve,dirname} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {createRequire} from "node:module";
import {sha} from "../../lab/artifact-provenance.mjs";
import {validateSpec,generateProbe,runtimeType} from "./matrix-core.mjs";
const [dir,specPath]=process.argv.slice(2);
if(!dir||!specPath)throw Error("Worker needs verified fixture and spec");
const require=createRequire(join(dir,"package.json")),ts=require("typescript");
const physicalModules=await realpath(join(dir,"node_modules"));
const normalize=text=>text.split(physicalModules).join("<node_modules>").split(dir).join("<profile>");
const root=join(dir,"node_modules/@ammora-protocol/sdk"),pkg=JSON.parse(await readFile(join(root,"package.json"),"utf8"));
const spec=JSON.parse(await readFile(specPath,"utf8")),rows=validateSpec(spec),code=generateProbe(rows),probe=join(dir,"probe.ts");
await writeFile(probe,code,{flag:"wx"});
const p=ts.createProgram([probe],{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.NodeNext,moduleResolution:ts.ModuleResolutionKind.NodeNext,noEmit:true,strict:true,skipLibCheck:true});
const checker=p.getTypeChecker(),source=p.getSourceFile(probe),diagnostics=ts.getPreEmitDiagnostics(p).filter(d=>d.category===ts.DiagnosticCategory.Error);
const global=diagnostics.filter(d=>d.file?.fileName!==source.fileName||d.start===undefined);
if(global.length)throw Error("Unattributed probe compiler errors");
const byLine=new Map();
for(const d of diagnostics){
 const line=source.getLineAndCharacterOfPosition(d.start).line;
 if(line<1||line>rows.length)throw Error("Out-of-scope probe compiler error");
 const list=byLine.get(line)??[];list.push({code:d.code,message:normalize(ts.flattenDiagnosticMessageText(d.messageText,"\n"))});byLine.set(line,list);
}
const loaded={},namespaces={};
for(const [name,key] of [["index","."],["integrate","./integrate"],["partner","./partner"]]){
 const target=pkg.exports[key]?.import;
 if(typeof target!=="string"||!target.startsWith("./dist/"))throw Error("Unexpected package entry layout");
 loaded[name]=await import(pathToFileURL(resolve(root,target)));
 namespaces[name]=Object.fromEntries(Object.keys(loaded[name]).sort().map(k=>[k,runtimeType(loaded[name],k)]));
}
const statements=source.statements.filter(ts.isTypeAliasDeclaration);
if(statements.length!==rows.length)throw Error("Incomplete generated probe");
const result=rows.map((row,i)=>{
 const diags=byLine.get(i+1)??[];
 const signature=diags.length?null:normalize(checker.typeToString(checker.getTypeFromTypeNode(statements[i].type),statements[i],ts.TypeFormatFlags.NoTruncation|ts.TypeFormatFlags.UseFullyQualifiedType));
 return {...row,runtime:runtimeType(loaded.index,row.member),diagnostics:diags,signature,signatureSha256:signature===null?null:sha(signature)};
});
console.log(JSON.stringify({sdk:pkg.version,compiler:ts.version,rows:result,namespaces},null,2));
