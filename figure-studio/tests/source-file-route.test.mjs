import test from 'node:test';
import assert from 'node:assert/strict';
import {describeSourceFileRoute,findProjectAtSourceRoute,readSourceFileRoute} from '../source-file-route.mjs';
import {createSourcePrefetch} from '../source-prefetch.mjs';
import {encodeProjectFile,readProjectFile} from '../project-format.mjs';

const notFound=()=>new DOMException('File missing','NotFoundError');
function directory(name,entries){
 return {
  kind:'directory',name,
  async getDirectoryHandle(segment){if(entries[segment]?.kind==='directory')return entries[segment];throw notFound();},
  async getFileHandle(segment){if(entries[segment]?.kind==='file')return entries[segment];throw notFound();}
 };
}
const identify=async file=>({projectId:await file.text()});
const selection=(handle,followProject=true)=>({handle,followProject,readable:true});

for(const [app,name] of [['plot','graph.plotproject'],['mifito','images.mifito']]){
 test(`${app}: portable route survives a changed PC root and bypasses duplicate names`,async()=>{
  let reads=0,duplicateReads=0;
  const target={kind:'file',name,async getFile(){reads++;return new File(['original-id'],name);}};
  const duplicate={kind:'file',name,async getFile(){duplicateReads++;return new File(['original-id'],name);}};
  const localFolder={name:'PC1',resolve:async handle=>handle===target?['samples','nested',name]:null};
  const savedRoute=await describeSourceFileRoute([selection(localFolder)],target);
  const source={app,name,assetId:'project',projectId:'original-id',fileRoute:savedRoute};
  const book={id:'book',format:'figure-studio-book',version:1,activeId:'figure',
   figures:[{id:'figure',objects:[{id:'panel',source}]}]};
  const {project}=await readProjectFile(encodeProjectFile(book));
  const loadedSource=project.figures[0].objects[0].source,{fileRoute}=loadedSource;
  assert.deepEqual(fileRoute,{root:null,path:['samples','nested',name]});
  const copiedFolder=directory('PC2',{
   [name]:duplicate,samples:directory('samples',{nested:directory('nested',{[name]:target})})
  });
  const folders=[selection(copiedFolder)];
  const lookup=createSourcePrefetch({
   scan:()=>assert.fail('A linked path does not require directory scanning'),
   identify:{[app]:identify},locate:(request,signal)=>findProjectAtSourceRoute(folders,request,signal)
  });
  const request={sourceKey:'book/figure/panel/project',app,name,projectId:loadedSource.projectId};
  lookup.start({bookId:'book',directories:[copiedFolder],figures:project.figures});
  assert.equal(await lookup.findSource(request),null);
  assert.equal(reads,0);
  lookup.openSource(request.sourceKey,loadedSource);
  const result=await lookup.findSource(request,{details:true});
  assert.equal(result.handle,target);
  assert.equal(result.linkedPath,true);
  assert.equal(result.verified,true);
  assert.equal(reads,1);
  assert.equal(duplicateReads,0);
 });
}

test('routes reject traversal and ambiguous work folders, and block a different project at the recorded path',async()=>{
 const name='graph.plotproject',path=['nested',name];
 assert.equal(readSourceFileRoute({root:null,path:['..',name]},name),null);
 assert.equal(readSourceFileRoute({root:null,path:['C:',name]},name),null);
 assert.equal(readSourceFileRoute({root:null,path:['a\\b',name]},name),null);
 let reads=0;
 const file={kind:'file',name,async getFile(){reads++;return new File(['other-id'],name);}};
 const root=directory('Shared',{nested:directory('nested',{[name]:file})});
 const request={fileRoute:{root:'Shared',path},name,projectId:'expected-id',identify};
 assert.equal((await findProjectAtSourceRoute([selection(root,false),selection({...root},false)],request)).multiple,true);
 assert.equal(reads,0);
 assert.deepEqual(await findProjectAtSourceRoute([selection(root,false)],request),{
  name,handle:null,verified:false,sameName:true,multiple:false,linkedPath:true
 });
 assert.equal(reads,1);
 assert.equal(await findProjectAtSourceRoute([selection(directory('Shared',{}),false)],request),null);
});
