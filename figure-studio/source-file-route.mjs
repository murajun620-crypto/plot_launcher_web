const validSegment=value=>typeof value==='string'&&value.length>0&&value.length<=255&&
 !/[\\/:\x00-\x1f]/.test(value)&&value!=='.'&&value!=='..';
const sameName=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.normalize('NFC')===b.normalize('NFC');

export function readSourceFileRoute(value,name){
 if(!value||!(value.root===null||validSegment(value.root))||
    !Array.isArray(value.path)||!value.path.length||value.path.length>128||
    !value.path.every(validSegment)||!sameName(value.path.at(-1),name))return null;
 return {root:value.root,path:value.path};
}

export async function describeSourceFileRoute(folders,handle){
 if(handle?.kind!=='file')return null;
 for(const folder of [...folders].sort((a,b)=>Number(b.followProject)-Number(a.followProject))){
  const root=folder.followProject?null:folder.handle.name;
  if(root!==null&&folders.filter(entry=>sameName(entry.handle.name,root)).length!==1)continue;
  try{
   const path=await folder.handle.resolve?.(handle);
   const route=readSourceFileRoute({root,path},handle.name);
   if(route)return route;
  }catch{/* The browser can no longer resolve this folder. */}
 }
 return null;
}

/** A stored path identifies one location. Read only that file to check its identity. */
export async function findProjectAtSourceRoute(folders,{fileRoute,name,projectId,identify},signal){
 const route=readSourceFileRoute(fileRoute,name);
 if(!route||signal?.aborted)return null;
 const unavailable={name,handle:null,verified:false,sameName:false,multiple:false,linkedPath:true};
 const roots=folders.filter(({handle,followProject})=>route.root===null?followProject:sameName(handle.name,route.root));
 if(roots.length!==1)return {...unavailable,multiple:roots.length>1};
 if(!roots[0].readable)return unavailable;
 let directory=roots[0].handle,handle;
 try{
  for(const segment of route.path.slice(0,-1)){
   directory=await directory.getDirectoryHandle(segment);
   if(signal?.aborted)return null;
  }
  handle=await directory.getFileHandle(route.path.at(-1));
 }catch(error){
  if(error.name==='NotFoundError')return null;
  return unavailable;
 }
 if(signal?.aborted)return null;
 try{
  const file=await handle.getFile();
  if(signal?.aborted)return null;
  const local=new File([file],file.name,{type:file.type,lastModified:file.lastModified});
  const identity=await identify(local);
  if(signal?.aborted)return null;
  if(identity?.projectId===projectId&&sameName(file.name,name))return {...unavailable,handle,verified:true,sameName:true};
 }catch{/* Keep the existing route for later retry when OneDrive cannot read it. */}
 return {...unavailable,sameName:true};
}
