import {findProjectInWorkFolder} from './source-folder.mjs?v=763af978d615';

// Writable handles live only in this browser's IndexedDB. Portable snapshots
// carry an opaque token and a byte fingerprint, never paths or permissions.
const DB='figure-source-project-files-v1',STORE='targets';
const token=value=>typeof value==='string'&&/^[a-f\d-]{36}$/.test(value);
const fingerprint=value=>typeof value==='string'&&/^[a-f\d]{64}$/.test(value);
const filename=value=>typeof value==='string'&&value.length>0&&value.length<=255&&!/[\\/\x00-\x1f]/.test(value);
export function portableFileLink(value){
  return value&&fingerprint(value.fingerprint)&&(!value.token||token(value.token))?{token:value.token||'',fingerprint:value.fingerprint}:null;
}
export async function fileFingerprint(blob){
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),byte=>byte.toString(16).padStart(2,'0')).join('');
}
export function localFileLinkStore(indexedDB=globalThis.indexedDB){
  const access=(mode,operation)=>new Promise((resolve,reject)=>{
    if(!indexedDB){reject(Error('保存先を記憶できません。'));return;}
    const opening=indexedDB.open(DB,1);
    opening.onupgradeneeded=()=>opening.result.createObjectStore(STORE,{keyPath:'token'}).createIndex('project','project');
    opening.onerror=()=>reject(opening.error);opening.onblocked=()=>reject(Error('保存先の記憶を開けません。'));
    opening.onsuccess=()=>{const db=opening.result;try{
      const transaction=db.transaction(STORE,mode),request=operation(transaction.objectStore(STORE));
      transaction.oncomplete=()=>{db.close();resolve(request.result);};
      transaction.onabort=transaction.onerror=()=>{db.close();reject(transaction.error||request.error);};
    }catch(error){db.close();reject(error);}};
  });
  return {get:key=>access('readonly',store=>store.get(key)),list:project=>access('readonly',store=>store.index('project').getAll(project)),put:value=>access('readwrite',store=>store.put(value))};
}
// Local files can wait on an offline sync provider. Bound only passive checks;
// permission prompts and file pickers wait for the user's choice.
async function checkFile(operation,message){
  let timer;
  try{
    return await Promise.race([operation(),new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(new DOMException(message,'TimeoutError')),15000);
    })]);
  }finally{clearTimeout(timer);}
}
const cancel=()=>{throw new DOMException('保存をキャンセルしました。','AbortError');};
const changed=()=>Error('保存先のファイルが保存処理中に更新されました。上書きしていません。もう一度保存して、内容を確認してください。');
async function sameFile(a,b){try{return !!a&&!!b&&await a.isSameEntry(b);}catch{return false;}}

const MATCH_LABELS={
  unchecked:'元ファイルはまだ照合していません',
  checking:'元ファイルを照合しています。OneDrive上のファイルは読み込みに時間がかかる場合があります',
  match:'元ファイルの内容が完全に一致しています',
  different:'同じファイル名が見つかりました。内容が異なるか、同じ版か確認できません',
  missing:'元ファイルが見つかりません'
};

export function workFolderLookup(value){
  if(!value)return null;
  if(Object.hasOwn(value,'verified'))return value;
  const handle=value.handle??value;
  return {handle,name:handle.name,verified:true,sameName:true,multiple:false};
}

export function createProjectFileLinks({app,identify,choose,host=globalThis,store=localFileLinkStore(),digest=fileFingerprint}){
  const matchStates=new WeakMap();
  function setMatch(link,state){if(link)matchStates.set(link,state);}
  function paintMatch(element,link,hasProjectName=true){
    if(!element)return;
    const state=hasProjectName?((link&&matchStates.get(link))||'unchecked'):'';
    if(element.dataset.match===state)return;
    element.hidden=!state;
    element.dataset.match=state;
    element.title=MATCH_LABELS[state]||'';
    element.setAttribute('aria-label',element.title);
  }
  async function checkMatch({handle,lookup,link}){
    const targets=lookup.linkedPath?[lookup.handle]:[handle,lookup.handle];
    for(const target of new Set(targets)){
      if(!target)continue;
      try{
        const hash=await checkFile(async()=>digest(await target.getFile()),'元ファイルの読み取りに時間がかかっています。');
        return hash===link?.fingerprint?'match':'different';
      }catch{/* Try the discovered file if a remembered handle can no longer be read. */}
    }
    return lookup.sameName?'different':'missing';
  }
  const key=(projectId,name)=>JSON.stringify([app,projectId,name.normalize('NFC')]);
  // A Studio asset can back several panels. Its book and asset IDs identify
  // the attachment across reloads, independently of a portable token or name.
  const scope=(projectId,sourceKey)=>{
    if(typeof projectId!=='string'||!projectId||typeof sourceKey!=='string'||sourceKey.length>2048)return null;
    const parts=sourceKey.split('/');
    if(parts.length!==4||parts.some(part=>!part))return null;
    return 'studio-source:'+JSON.stringify([app,projectId,parts[0],parts[3]]);
  };
  const records=async(projectId,name)=>{try{return await store.list(key(projectId,name));}catch{return [];}};
  const matching=(record,projectId,name)=>record?.project===key(projectId,name)&&record.handle?.kind==='file'&&record.handle.name?.normalize('NFC')===name.normalize('NFC');
  async function findScopedTarget(projectId,sourceKey,strict=false){
    const binding=scope(projectId,sourceKey);if(!binding)return null;
    try{
      return await checkFile(async()=>{
        const alias=await store.get(binding);
        if(!token(alias?.nativeToken)||!filename(alias.name))return null;
        const record=await store.get(alias.nativeToken);
        return matching(record,projectId,alias.name)?record:null;
      },'保存先の確認に時間がかかっています。');
    }catch(error){if(strict&&error.name==='TimeoutError')throw error;return null;}
  }
  async function resolve({projectId,name,link,strict=false}){
    link=portableFileLink(link);if(!filename(name)||!link?.token)return null;
    try{
      const record=await checkFile(()=>store.get(link.token),'保存先の確認に時間がかかっています。');
      return matching(record,projectId,name)?record.handle:null;
    }catch(error){if(strict&&error.name==='TimeoutError')throw error;return null;}
  }
  async function remember({projectId,name,handle,fingerprint:hash,aliasToken,sourceKey}){
    if(!handle||!filename(name)||!fingerprint(hash))return {link:{token:'',fingerprint:hash},remembered:false};
    const candidates=await records(projectId,name);let previous;
    for(const record of candidates)if(matching(record,projectId,name)&&await sameFile(record.handle,handle)){previous=record;break;}
    let preferred;
    if(token(aliasToken))try{const existing=await store.get(aliasToken);if(!existing||matching(existing,projectId,name)&&await sameFile(existing.handle,handle))preferred=aliasToken;}catch{}
    const link={token:preferred||previous?.token||crypto.randomUUID(),fingerprint:hash};
    setMatch(link,'match');
    try{
      await store.put({token:link.token,project:key(projectId,name),handle,fingerprint:hash});
      const binding=scope(projectId,sourceKey);
      if(binding)await store.put({token:binding,nativeToken:link.token,name});
      return {link,remembered:true};
    }
    catch{return {link,remembered:false};}
  }
  async function opened({file,projectId,name=file.name,handle=null,embedded=false,link=null,sourceKey}){
    const portable=portableFileLink(link);
    if(embedded&&!handle){
      const target=await findScopedTarget(projectId,sourceKey);
      if(target){
        // The latest registry hash describes the disk, not this snapshot.
        // An old attachment must still show the changed-file confirmation.
        return {link:{token:target.token,fingerprint:portable?.fingerprint||await digest(file)},handle:target.handle,name:target.handle.name};
      }
      if(portable)return {link:portable,handle:await resolve({projectId,name,link:portable})};
    }
    const hash=await digest(file);
    if(handle){const result=await remember({projectId,name,handle,fingerprint:hash,sourceKey});return {...result,handle};}
    // Even identical bytes/name/ID cannot identify a folder. Legacy snapshots
    // without an opaque link require explicit selection of the original file.
    return {link:{token:'',fingerprint:hash},handle:null};
  }
  async function prepare({projectId,name,link,handle=null,saveAs=false,knownSource=false,startIn,fallback,host:pickerHost=host,choose:chooseAction=choose,requireFile=false,sourceKey,getWorkFolderTarget}){
    if(!filename(name))throw Error('プロジェクトのファイル名を確認してください。');
    const extension=app==='plot'?'.plotproject':'.mifito',description=app==='plot'?'PlotLauncherプロジェクト':'MiFiToプロジェクト';
    const options={id:`${app}-source-project`,types:[{description,accept:{'application/octet-stream':[extension]}}]};
    const statusLink=link;
    link=portableFileLink(link);
    if(!saveAs&&!handle){
      const target=await findScopedTarget(projectId,sourceKey,true);
      if(target){handle=target.handle;name=handle.name;}
      else handle=await resolve({projectId,name,link,strict:true});
    }
    if(!pickerHost.showSaveFilePicker&&(saveAs||!handle)){
      if(requireFile)throw Error('このブラウザでは元プロジェクトへ一括保存できません。Chrome／Edgeで開くか、保存メニューの「元プロジェクトも保存」をオフにしてください。');
      return {handle:null,name,saveAs,write:blob=>fallback(blob,name),remember:async()=>({link:null,remembered:false})};
    }
    let baseline=link?.fingerprint||'',binding=false,allowSameName=false,inspected=null;
    const getFile=target=>checkFile(()=>target.getFile(),'元ファイルを開くまでに時間がかかっています。');
    const readHash=file=>checkFile(()=>digest(file),'元ファイルの読み取りに時間がかかっています。');
    const saveCopy=()=>prepare({projectId,name,link,handle,saveAs:true,knownSource,startIn,fallback,host:pickerHost,choose:chooseAction,requireFile,sourceKey});
    const permit=async target=>{
      const options={mode:'readwrite'};
      const state=target.queryPermission?await checkFile(()=>target.queryPermission(options),'元ファイルのアクセス権の確認に時間がかかっています。'):'granted';
      if(state==='granted')return true;
      if(state==='prompt'&&(requireFile||pickerHost.navigator?.userActivation?.isActive===false)){
        // A click inside Studio's iframe does not activate its sibling editors.
        // The visible shell dialog provides the gesture for every same-origin child.
        const answer=await chooseAction({kind:'permission',name:target.name});
        if(answer==='saveAs')return false;if(answer!=='allow')cancel();
      }
      if(!target.requestPermission||await target.requestPermission(options)!=='granted')throw new DOMException('元ファイルへの上書きが許可されていません。','NotAllowedError');
      return true;
    };
    const mismatch=()=>Error('選択したファイルは元のプロジェクトと一致しません。元ファイルを選ぶか、「名前を付けて保存」を使ってください。');
    const inspect=async(target,expectedName,verifyIdentity=false,allowUnverified=false)=>{
      if(!await permit(target))return null;
      const file=await getFile(target),hash=await readHash(file);
      if(file.name.normalize('NFC')!==expectedName.normalize('NFC'))return {matches:false};
      if(hash===baseline&&allowUnverified)return {matches:true,name:file.name,hash};
      let uncertain=false;
      if(verifyIdentity||baseline!==hash){
        // Picker handles can belong to Studio's parent realm. Give validators
        // a File from the editor realm (notably MiFiTo's Blob brand check).
        try{
          const identity=await checkFile(()=>identify(new File([file],file.name,{type:file.type,lastModified:file.lastModified})),'元プロジェクトの内容確認に時間がかかっています。');
          uncertain=identity.projectId!==projectId;
        }catch(error){
          if(!allowUnverified)throw error;
          uncertain=true;
        }
        if(uncertain&&!allowUnverified)return {matches:false};
      }
      return {matches:true,name:file.name,hash,uncertain};
    };
    if(!saveAs){
      const remembered=handle;
      let wrongProject=false;
      // A portable path explicitly identifies the intended location. Otherwise
      // a completed legacy folder lookup is a fallback for a remembered handle.
      const linkedPath=workFolderLookup(getWorkFolderTarget?.())?.linkedPath;
      if(linkedPath)handle=null;
      for(const getTarget of linkedPath?[getWorkFolderTarget]:[()=>remembered,getWorkFolderTarget]){
        const result=getTarget?.(),fromWorkFolder=getTarget===getWorkFolderTarget;
        const lookup=fromWorkFolder?workFolderLookup(result):null;
        const candidate=fromWorkFolder?lookup?.handle:result;
        if(!candidate||(!linkedPath&&fromWorkFolder&&candidate===remembered&&lookup.verified))continue;
        try{
          const candidateName=fromWorkFolder?lookup.name:name;
          const found=await inspect(candidate,candidateName,fromWorkFolder,lookup?.sameName&&!lookup.verified&&!lookup.multiple);
          if(!found)return saveCopy();
          if(fromWorkFolder&&getWorkFolderTarget()!==result)continue;
          if(found.matches){handle=candidate;name=candidateName;inspected=found;break;}
          wrongProject=true;
        }catch(error){
          if(!['NotFoundError','NotAllowedError','SecurityError','NotReadableError'].includes(error.name))throw error;
        }
        handle=null;
      }
      if(!handle&&wrongProject&&!workFolderLookup(getWorkFolderTarget?.())?.sameName){setMatch(statusLink,'different');throw mismatch();}
    }
    if(!saveAs&&!handle&&knownSource){
      const lookup=workFolderLookup(getWorkFolderTarget?.());
      const multiple=lookup?.multiple===true;
      setMatch(statusLink,lookup?.sameName?'different':'missing');
      if(multiple)name=lookup.name;
      const answer=await chooseAction({kind:multiple?'multiple':'missing',name,canBind:!!pickerHost.showOpenFilePicker});
      if(answer==='saveAs')return saveCopy();if(answer!=='bind')cancel();
      [handle]=await pickerHost.showOpenFilePicker({...options,multiple:false,...(startIn?{startIn}:{})});
      binding=true;
      allowSameName=multiple&&!lookup.linkedPath;
    }
    if(saveAs||!handle){
      if(requireFile&&pickerHost.navigator?.userActivation?.isActive===false){
        if(await chooseAction({kind:'new',name})!=='saveAs')cancel();
      }
      handle=await pickerHost.showSaveFilePicker({...options,suggestedName:name,...(startIn?{startIn}:{})});
      baseline=await readHash(await getFile(handle));
    }else{
      inspected??=await inspect(handle,name,binding,allowSameName);
      if(!inspected)return saveCopy();
      if(!inspected.matches)throw mismatch();
      setMatch(statusLink,baseline===inspected.hash?'match':'different');
      if(baseline!==inspected.hash){
        const answer=await chooseAction({kind:inspected.uncertain?'unverified':baseline?'changed':'unknown',name:inspected.name});
        if(answer==='saveAs')return saveCopy();if(answer!=='overwrite')cancel();
      }
      baseline=inspected.hash;
    }
    const target=handle;
    return {handle:target,name:target.name,saveAs,async write(blob){
      // Hash before opening a writer: a stale snapshot must never truncate a file.
      const hash=await digest(blob);
      const commit=async()=>{
        if(await digest(await target.getFile())!==baseline)throw changed();
        const writer=await target.createWritable();
        try{
          // Also catch changes while obtaining the writer or copying its bytes.
          if(await digest(await target.getFile())!==baseline)throw changed();
          await writer.write(blob);
          if(await digest(await target.getFile())!==baseline)throw changed();
          await writer.close();
        }catch(error){try{await writer.abort();}catch{}throw error;}
        baseline=hash;return hash;
      };
      // Serialize saves by other tabs on this origin, then check disk again.
      return host.navigator?.locks?.request?host.navigator.locks.request('source-project-write:'+key(projectId,target.name),commit):commit();
    },async remember(savedId,hash){return remember({projectId:savedId,name:target.name,handle:target,fingerprint:hash,...(!saveAs&&savedId===projectId?{aliasToken:link?.token,sourceKey}:{})});}};
  }
  const resolveSource=async({projectId,sourceKey})=>(await findScopedTarget(projectId,sourceKey))?.handle??null;
  async function findInWorkFolder({projectId,name,link,sourceKey,directory,signal}){
    if(!scope(projectId,sourceKey)||!filename(name))return null;
    const found=await findProjectInWorkFolder({directory,app,name,projectId,identify,signal});
    if(!found||signal?.aborted)return null;
    // Keep the embedded snapshot's fingerprint as the overwrite baseline.
    // Merely finding a file must not register it or acknowledge newer bytes.
    return {handle:found.handle,link:portableFileLink(link)};
  }
  return {opened,resolve,resolveSource,findInWorkFolder,prepare,remember,checkMatch,setMatch,paintMatch};
}
