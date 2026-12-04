import {dataURLToBlob,blobToDataURL} from './assets.mjs?v=source-route-v0753-1';
import {createProjectFileLinks,portableFileLink} from '../project-file-links.mjs?v=5cfb9085dbdb';
import {readPlotIdentity,openedPlotIdentity} from './integration/plot-sync.mjs?v=source-save-v0736-1';
import {readMifitoIdentity} from './integration/mifito-sync.mjs?v=0.3.5-1';

export function linkedFontProjects(figures,assets,figureId=null){
 const projects=new Map();
 for(const figure of figures){
  if(figureId&&figure.id!==figureId)continue;
  for(const panel of figure.objects){
   const source=panel.source,asset=assets.get(source?.assetId);
   if(panel.type!=='image'||!asset||!['plot','mifito'].includes(source.app))continue;
   if(!projects.has(asset.id))projects.set(asset.id,{asset,app:source.app,name:source.name||asset.name,references:[]});
   projects.get(asset.id).references.push({figure,panel});
  }
 }
 return [...projects.values()];
}

export const identifyNativeFontProject={
 plot:async file=>openedPlotIdentity(await readPlotIdentity(file),file.name),
 mifito:readMifitoIdentity
};

export const pendingFontProjects=(figures,assets)=>linkedFontProjects(figures,assets).filter(({asset})=>asset.pendingFontSave);

export const fontProjectKey=(app,name,projectId)=>JSON.stringify([app,name.normalize('NFC'),projectId]);

/** Separate previews of the same project (such as a plot and its colorbar)
 * share one disk write. Keep their individual embedded project snapshots.
 */
export function groupFontSaves(entries){
 const groups=new Map();
 for(const entry of entries){
  const {app,name,asset:{pendingFontSave:pending}}=entry,key=fontProjectKey(app,name,pending.projectId),group=groups.get(key);
  if(!group)groups.set(key,[entry]);
  else{
   if(!pending.signature||pending.signature!==group[0].asset.pendingFontSave.signature)throw Error(`${name} の保存内容が複数あります。最新版を反映してから保存してください。`);
   group.push(entry);
  }
 }
 return [...groups.values()];
}

/** Use the same link proofs, conflict dialog and race checks as the editor's normal save. */
export function sourceFontSaveAdapter(entries,{lookup,hasChanges,rebind,complete}){
 const [{asset,app,name}]=entries,pending=asset.pendingFontSave;
 const files=createProjectFileLinks({app,identify:identifyNativeFontProject[app]});
 return {
  sourceSaveReady(){return true;},
  async prepareSourceSave({host,choose,requireFile}){
   const blob=dataURLToBlob(asset.dataUrl),link=portableFileLink(pending?.link);
   if(!link||typeof pending.projectId!=='string'||typeof pending.sourceKey!=='string')throw Error('元プロジェクトの保存情報が不正です。');
   const identity=await identifyNativeFontProject[app](new File([blob],name,{type:blob.type}));
   if(identity.projectId!==pending.projectId)throw Error('元プロジェクトの識別情報が一致しません。');
   const target=await files.prepare({projectId:pending.projectId,name,link,sourceKey:pending.sourceKey,knownSource:true,host,choose,requireFile,getWorkFolderTarget:lookup});
   const projectId=target.saveAs?crypto.randomUUID():pending.projectId;
   const output=target.saveAs?await rebind(app,blob,{projectId,name:target.name}):blob;
   const dataUrls=new Map();
   if(target.saveAs)for(const entry of entries){
    const saved=entry.asset===asset?output:await rebind(app,dataURLToBlob(entry.asset.dataUrl),{projectId,name:target.name});
    dataUrls.set(entry.asset.id,await blobToDataURL(saved));
   }
   const validate=()=>{if(hasChanges())throw Error('保存準備中にStudioの内容が変わりました。もう一度保存してください。');};
   return {name:target.name,validate,cancel(){},async write(){
    validate();
    const hash=await target.write(output);
    const remembered=await target.remember(projectId,hash);
    await complete({name:target.name,projectId,previousProjectId:pending.projectId,handle:target.handle,link:remembered.link,blob:output,dataUrls,app});
    return {app,name:target.name};
   }};
  }
 };
}
