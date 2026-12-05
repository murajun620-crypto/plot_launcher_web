import {readPanelLabelContent} from './panel-label-content.mjs?v=panel-content-v0735-1';
import {labelPositionChoices,labelTextModeChoices,labelTableButton,labelTableHeader,labelTableCell} from './label-table-ui.mjs?v=label-tables-1';

export const studioLabelEditorFields=[
 ['text','ラベル文字列','textarea',{maxLength:100000}],['subtext','補足文字','textarea',{maxLength:100000}],
 ['visible','ラベルを表示','checkbox'],['parentheses','括弧を付ける','checkbox'],
 ['anchor','位置','select',{choices:labelPositionChoices}],['gap','画像との間隔 (mm)','number',{min:0,max:100,step:'any'}],
 ['textMode','入力形式','select',{choices:labelTextModeChoices}],
 ['fontFamily','フォント','select',{choices:['Arial','Helvetica','Times New Roman','Georgia',['Yu Gothic','游ゴシック'],['Meiryo','メイリオ'],'Courier New','Liberation Sans','Noto Sans JP']}],
 ['fontSize','文字サイズ (pt)','number',{min:1,max:1000,step:'any'}],
 ['bold','太字','checkbox'],['italic','斜体','checkbox'],['underline','下線','checkbox'],
 ['color','文字色','color'],['background','個別背景を表示','checkbox'],['backgroundColor','背景色','color'],
 ['backgroundOpacity','背景の不透明度（%）','number',{min:0,max:100,step:'any',scale:100}]
];

export function studioPanelLabelRows(figure){
 const rows=figure.objects.filter(object=>object.type==='image').map(image=>({image,name:image.name||'画像',labels:[]}));
 const byId=new Map(rows.map(row=>[row.image.id,row])),byGroup=new Map();
 for(const row of rows)if(row.image.groupId&&!byGroup.has(row.image.groupId))byGroup.set(row.image.groupId,row);
 const loose={image:null,name:'画像との関連付けなし',labels:[]};
 for(const label of figure.objects)if(label.type==='text'&&label.panelLabel){
  const row=byId.get(label.panelLabelTargetId)??byGroup.get(label.groupId)??loose;
  row.labels.push(label);
 }
 if(loose.labels.length)rows.push(loose);
 return rows;
}

export function createStudioLabelTable({root,editor,read,apply,add,notify}){
 const doc=root.ownerDocument,head=root.querySelector('thead'),body=root.querySelector('tbody');
 const content=root.querySelector('[data-label-table-content]'),toggle=root.querySelector('[data-label-table-toggle]'),summary=root.querySelector('output');
 const rendered=new Map();
 let figure=null,rows=[],count=0;
 function edit(targets,name,batch){
  const captured=figure;
  editor.show({name,batch,values:targets.map(target=>read(target.label,target.image)),
   onApply:patch=>apply(captured,targets,patch)});
 }
 function rebuildHeader(){
  const tr=doc.createElement('tr'),image=doc.createElement('th');image.scope='col';image.textContent='画像・グラフ';tr.append(image);
  for(let index=0;index<count;index++){
   const th=doc.createElement('th');th.scope='col';
   labelTableHeader(th,index,()=>{
    const targets=rows.flatMap(row=>{
     const target=row.labels[index];
     return target&&!target.locked&&!lockedGroups().has(target.groupId)?[{label:target,image:row.image}]:[];
    });
    if(targets.length)edit(targets,'ラベル'+(index+1)+'を一括編集',true);
    else notify('編集できるラベルがありません。');
   });
   tr.append(th);
  }
  head.replaceChildren(tr);rendered.clear();body.replaceChildren();
 }
 function lockedGroups(){return new Set(figure.objects.filter(object=>object.locked&&object.groupId).map(object=>object.groupId));}
 function createRow(row){
  const tr=doc.createElement('tr'),heading=doc.createElement('th'),controls=doc.createElement('div'),name=doc.createElement('span'),inputs=[];
  controls.className='label-table-image';name.className='label-table-image-name';
  heading.scope='row';controls.append(name);heading.append(controls);tr.append(heading);
  let addButton=null;
  if(row.image){
   addButton=labelTableButton(doc,'ラベル追加');
   addButton.onclick=()=>{try{add(figure,row.image);}catch(error){notify(error.message);}};
   controls.append(addButton);
  }
  for(let index=0;index<count;index++){
   const td=doc.createElement('td'),label=row.labels[index];tr.append(td);
   if(!label){td.textContent='—';continue;}
   const title='ラベル'+(index+1);
   const editButton=labelTableButton(doc,'詳細',row.name+'の'+title+'の詳細設定');
   const target={label,image:row.image};
   editButton.setAttribute('aria-haspopup','dialog');
   editButton.onclick=()=>edit([target],row.name+'の'+title,false);
   const field=(key,type,name)=>{
    const input=doc.createElement(type);
    if(type==='input')input.type='checkbox';
    else{input.rows=1;input.maxLength=100000;input.spellcheck=false;}
    input.setAttribute('aria-label',row.name+'の'+title+'の'+name);
    input.addEventListener('keydown',event=>{
     if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing&&type==='textarea'){
      event.preventDefault();input.blur();
     }
    });
    input.onchange=()=>{
     try{apply(figure,[target],{[key]:type==='input'?input.checked:input.value});}
     catch(error){notify(error.message);sync(figure);}
    };
    return input;
   };
   const visible=field('visible','input','表示'),text=field('text','textarea','文字列'),subtext=field('subtext','textarea','補足文字');
   td.append(labelTableCell(visible,text,subtext,editButton));
   inputs.push({label,visible,text,subtext,editButton});
  }
  return {tr,name,addButton,inputs,labels:row.labels,image:row.image};
 }
 function sync(next){
  const changed=figure!==next;
  figure=next;rows=studioPanelLabelRows(figure);
  root.hidden=!rows.length;
  const max=Math.max(1,...rows.map(row=>row.labels.length));
  if(changed||count!==max){count=max;rebuildHeader();}
  const groups=lockedGroups(),ids=new Set(rows.map(row=>row.image?.id??null));
  for(const [id,entry] of rendered)if(!ids.has(id)){entry.tr.remove();rendered.delete(id);}
  for(const [index,row] of rows.entries()){
   const id=row.image?.id??null;
   let entry=rendered.get(id);
   if(!entry||entry.image!==row.image||entry.labels.length!==row.labels.length||entry.labels.some((label,i)=>label!==row.labels[i])){
    entry?.tr.remove();entry=createRow(row);rendered.set(id,entry);
   }
   if(entry.name.textContent!==row.name){entry.name.textContent=row.name;entry.name.title=row.name;}
   if(entry.addButton)entry.addButton.disabled=row.image.locked||groups.has(row.image.groupId);
   for(const {label,visible,text,subtext,editButton} of entry.inputs){
    const data=readPanelLabelContent(label);
    if(doc.activeElement!==text&&text.value!==data.text)text.value=data.text;
    if(doc.activeElement!==subtext&&subtext.value!==data.subtext)subtext.value=data.subtext;
    visible.checked=!label.panelLabelHidden;
    visible.disabled=text.disabled=subtext.disabled=editButton.disabled=!!label.locked||groups.has(label.groupId);
   }
   if(body.children[index]!==entry.tr)body.insertBefore(entry.tr,body.children[index]??null);
  }
  const labelCount=rows.reduce((sum,row)=>sum+row.labels.length,0)+'個';
  if(summary.textContent!==labelCount)summary.textContent=labelCount;
 }
 toggle.onclick=()=>{
  content.hidden=!content.hidden;
  toggle.setAttribute('aria-expanded',String(!content.hidden));
  toggle.textContent=content.hidden?'表示':'閉じる';
 };
 return {sync};
}
