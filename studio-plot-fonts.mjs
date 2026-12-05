import {parseProject,restoreSettings,PROJECT_MAX_SIZE} from './state.js?v=5cfb9085dbdb';
import {configForSheet} from './sheets.js?v=5cfb9085dbdb';
import {identifyPlotProject,openedPlotIdentity,resolvePlotImage} from './plot-sync.mjs';
import {STUDIO_FONTS} from './studio-fonts.mjs?v=studio-fonts-1';

export function setPlotProjectFont(saved,family,fontSize=null){
 if(!STUDIO_FONTS.includes(family))throw Error('共通フォントを選んでください。');
 if(fontSize!==null&&(!Number.isFinite(fontSize)||fontSize<4||fontSize>21))throw Error('文字サイズは4〜21 ptで指定してください。');
 const result=structuredClone(saved),workspace=result.workspace;
 const settings=[result.settings,workspace.sharedSettings,...(workspace.sheetSettings||[]).map(sheet=>sheet.settings)];
 for(const config of settings.filter(Boolean)){
  config.axes.fontFamily=family;
  config.axes.japaneseFontFamily='Noto Sans JP';
  for(const annotation of config.annotations||[])if(annotation.type==='text'){
   annotation.font_family=family;
   if(fontSize!==null)annotation.font_size=fontSize;
  }
  if(fontSize===null)continue;
  // Plot stores axis and trend text sizes relative to the 8 pt base.
  Object.assign(config.axes,{fontScale:fontSize/8,labelFontScale:1,tickFontScale:8/7,legendFontScale:8/7});
  for(const series of config.series||[]){
   series.trendFontSize=8;
   if(series.legendFontSize!=null&&series.legendFontSize!=='')series.legendFontSize=fontSize;
  }
  for(const entry of Object.values(config.options?.legendEntries||{}))if(entry.fontSize!=null&&entry.fontSize!=='')entry.fontSize=fontSize;
 }
 return result;
}

export async function rebindStudioPlotProject(blob,{projectId,name}){
 const project=JSON.parse(await blob.text());
 project.workspace={...project.workspace,sourceFileLink:null,figureStudioProjectId:projectId,projectFileName:name};
 return new Blob([JSON.stringify(project)],{type:'application/json'});
}

function workerClient(status){
 const worker=new Worker(new URL('./worker.js?v=5cfb9085dbdb',import.meta.url),{type:'module'});
 let pending=null,sequence=0;
 const settle=(method,value)=>{
  if(!pending)return;
  const call=pending;pending=null;clearTimeout(call.timer);call[method](value);
 };
 worker.onmessage=({data})=>{
  if(data.type==='ready')return;
  if(data.type==='fatal'){settle('reject',Error(data.error));return;}
  if(!pending||data.id!==pending.id)return;
  if(data.type==='progress'){status(data.text);return;}
  if(data.type==='error')settle('reject',Error(data.error));
  else settle('resolve',data.result);
 };
 worker.onerror=()=>settle('reject',Error('PlotLauncherの描画機能を開始できませんでした。'));
 return {
  call(operation,args){
   return new Promise((resolve,reject)=>{
    const id=++sequence;
    pending={id,resolve,reject,timer:setTimeout(()=>settle('reject',Error('PlotLauncherの描画がタイムアウトしました。')),180000)};
    try{worker.postMessage({id,operation,args});}catch(error){settle('reject',error);}
   });
  },
  close(){worker.terminate();settle('reject',new DOMException('描画を中止しました。','AbortError'));}
 };
}

export function createStudioPlotFontJob({status=()=>{}}={}){
 let client;
 return {
  async render({project,name,family,fontSize=null,imageIds}){
   if(!project.size||project.size>PROJECT_MAX_SIZE)throw Error('PlotLauncherプロジェクトは130 MB以内にしてください。');
   const raw=JSON.parse(await project.text()),identity=await identifyPlotProject(raw);
   const current=await openedPlotIdentity(identity,name);
   const updated=setPlotProjectFont(raw,family,fontSize);
   const toProject=({projectId=current.projectId,fileName=name,sourceFileLink=null}={})=>new Blob([JSON.stringify({...updated,workspace:{...updated.workspace,sourceFileLink,figureStudioProjectId:projectId,projectFileName:fileName}})],{type:'application/json'});
   updated.workspace={...updated.workspace,figureStudioProjectId:current.projectId,projectFileName:name};
   const nextIdentity=await identifyPlotProject(updated);
   const parsed=parseProject(updated),{data,fonts,workspace,settings}=parsed;
   const request=(operation,args)=>(client??=workerClient(status)).call(operation,args);
   const sheets=new Map((workspace.sheetSettings||[]).map(sheet=>[sheet.sheetIndex,sheet.settings]));
   const loaded=await request('project',{filename:data.filename,bytes:data.bytes,files:data.files,sheetIndex:data.sheetIndex,headerRow:data.headerRow,tableEdits:data.tableEdits,selectedSheets:data.selectedSheets,fonts,settings,sheetSettings:workspace.sheetSettings||[],sharedSettings:workspace.sharedSettings});
   const descriptors=new Map();
   for(const imageId of imageIds.length?imageIds:[identity.activeImageId]){
    const descriptor=resolvePlotImage(nextIdentity,imageId||identity.activeImageId);
    if(!descriptor)throw Error('Studioで関連付けているシートが見つかりません。');
    descriptors.set(descriptor.imageId,descriptor);
   }
   const images=[];
   for(const descriptor of descriptors.values()){
    const index=descriptor.sheetIndex,isActive=index===data.sheetIndex,setting=isActive?settings:sheets.get(index);
    const headerRow=setting?.data.headerRow??data.headerRow;
    const args={filename:data.filename,sheetIndex:index,headerRow,tableEdits:data.tableEdits};
    const metadata=isActive?loaded.metadata:await request('sheet-info',args);
    const template=workspace.sharedSettings||sheets.get(0)||settings;
    const inherited=workspace.sheetMode==='shared'||setting?.inheritSharedSettings?template:setting?.inheritFirstSheet?sheets.get(0):null;
    const config=isActive?loaded.config:inherited?configForSheet(inherited,metadata):restoreSettings(setting,metadata);
    const rendered=await request('sheet-export',{...args,config,format:'svg',content:config.plotType==='Surface Map'?nextIdentity.content:'figure',dpi:workspace.pngDpi});
    const bytes=Uint8Array.from(atob(rendered.base64),character=>character.charCodeAt(0));
    images.push({...descriptor,preview:new Blob([bytes],{type:'image/svg+xml'})});
   }
   const signature=JSON.stringify(nextIdentity.images.map(image=>[image.sheetIndex,image.fingerprint]));
   return {projectId:current.projectId,previousProjectId:identity.projectId,activeImageId:nextIdentity.activeImageId,images,toProject,link:raw.workspace.sourceFileLink,signature};
  },
  close(){client?.close();}
 };
}
