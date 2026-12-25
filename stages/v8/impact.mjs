import {readdir,readFile} from 'node:fs/promises';
import {join,relative} from 'node:path';
export async function importAudit(root,ts,namespaces){
 const imports=[];let sourceFiles=0;
 async function walk(dir){for(const e of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
  const p=join(dir,e.name);if(e.isDirectory())await walk(p);else if(e.isFile()&&/\.(?:ts|mts|cts|tsx)$/.test(e.name)){
   sourceFiles++;const source=ts.createSourceFile(p,await readFile(p,'utf8'),ts.ScriptTarget.Latest,true);
   for(const node of source.statements){
    if(!ts.isImportDeclaration(node)||!ts.isStringLiteral(node.moduleSpecifier))continue;
    const module=node.moduleSpecifier.text;if(module!=='@ammora-protocol/sdk'&&!module.startsWith('@ammora-protocol/sdk/'))continue;
    const key=module==='@ammora-protocol/sdk'?'.':'./'+module.slice('@ammora-protocol/sdk/'.length);
    const c=node.importClause,loc=source.getLineAndCharacterOfPosition(node.getStart(source)).line+1;
    const append=(name,kind)=>imports.push({file:relative(root,p),line:loc,key,name,kind,available:[Object.hasOwn(namespaces[0][key]??{},name),Object.hasOwn(namespaces[1][key]??{},name)]});
    if(!c)append('*','side-effect');else{
     if(c.name)append('default',c.isTypeOnly?'type':'runtime');
     if(c.namedBindings&&ts.isNamedImports(c.namedBindings))for(const el of c.namedBindings.elements)append((el.propertyName??el.name).text,c.isTypeOnly||el.isTypeOnly?'type':'runtime');
     else if(c.namedBindings)append('*','namespace');
    }
   }
  }
 }}
 await walk(root);
 return {scope:'Static import declarations only; type erasure and namespace/dynamic usages not inferred',sourceFiles,imports,removedRuntime:imports.filter(x=>x.kind==='runtime'&&x.available[0]&&!x.available[1]),unresolvedRuntime:imports.filter(x=>x.kind==='runtime'&&!x.available[0])};
}
