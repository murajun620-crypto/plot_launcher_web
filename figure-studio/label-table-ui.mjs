// Shared by the MiFiTo and Figure Studio label tables.
export const LABEL_TEXT_FIELDS=['visible','text','subtext'];
export const labelPositionChoices=[
 ['top-left','画像内・左上'],['top-right','画像内・右上'],
 ['bottom-left','画像内・左下'],['bottom-right','画像内・右下'],
 ['outside-top-left','画像外・左上'],['outside-top-right','画像外・右上'],
 ['outside-bottom-left','画像外・左下'],['outside-bottom-center','画像外・下中央'],['outside-bottom-right','画像外・右下']
];
export const labelTextModeChoices=[['auto','自動'],['tex','TeX数式'],['plain','通常の文字']];

export function labelTableButton(doc,text,label=text){
 const button=doc.createElement('button');
 button.type='button';button.className='label-table-button';button.textContent=text;
 button.setAttribute('aria-label',label);
 return button;
}

export function labelTableHeader(cell,index,onEdit){
 const title='ラベル'+(index+1),doc=cell.ownerDocument;
 const button=labelTableButton(doc,'一括編集',title+'を一括編集');
 button.onclick=onEdit;button.setAttribute('aria-haspopup','dialog');
 const heading=doc.createElement('span');heading.textContent=title;
 cell.classList.add('label-table-column-heading');cell.append(heading,button);
 return button;
}

export function labelTableCell(visible,text,subtext,edit){
 const cell=visible.ownerDocument.createElement('div');
 cell.className='label-table-cell';
 text.placeholder='ラベル';subtext.placeholder='補足';
 cell.append(visible,text,subtext,edit);
 return cell;
}

/** Apply only touched fields. Mixed values and positions remain per label. */
export function createLabelTableEditor({root,fields,onColor}){
 const doc=root.ownerDocument,form=root.querySelector('form');
 const grid=root.querySelector('[data-label-fields]'),title=root.querySelector('[data-label-title]');
 const note=root.querySelector('[data-label-note]'),error=root.querySelector('[data-label-error]');
 let active=null;
 const controls=new Map();
 for(const [key,label,type,options={}] of fields){
  const wrap=doc.createElement('label');
  const input=doc.createElement(['select','textarea'].includes(type)?type:'input');
  if(input.tagName==='INPUT')input.type=type;
  if(type==='textarea'){input.rows=2;input.spellcheck=false;wrap.className='label-editor-wide';}
  if(type==='checkbox')wrap.className='label-editor-check';
  if(type==='select')for(const option of options.choices){
   const [value,name]=Array.isArray(option)?option:[option,option];
   const item=doc.createElement('option');item.value=value;item.textContent=name;input.append(item);
  }
  for(const key of ['min','max','step','maxLength'])if(options[key]!==undefined)input[key]=options[key];
  if(type==='checkbox')wrap.append(input,label);else wrap.append(label,input);
  const control={input,type,scale:options.scale??1};
  if(type==='color'&&onColor){
   input.hidden=true;
   input.setAttribute('aria-label',label);
   const swatch=labelTableButton(doc,'',label+'を選ぶ');swatch.classList.add('label-editor-swatch');
   swatch.setAttribute('aria-haspopup','dialog');
   swatch.onclick=event=>{event.preventDefault();onColor(input,label,swatch);};
   wrap.append(swatch);control.swatch=swatch;
  }
  controls.set(key,control);
  grid.append(wrap);
  const mark=()=>{
   if(!active)return;
   active.touched.add(key);error.hidden=true;
   const swatch=controls.get(key).swatch;
   if(swatch){swatch.style.backgroundColor=input.value;swatch.textContent='';}
  };
  input.addEventListener('input',mark);
  input.addEventListener('change',mark);
 }
 function show({name,values,onApply,batch=false}){
  if(!values.length||root.open)return;
  active={onApply,touched:new Set()};
  title.textContent=name;
  note.textContent=batch?values.length+'個のラベルに、変更した項目だけを適用します。':'';
  note.hidden=!batch;error.hidden=true;
  for(const [key,{input,type,swatch,scale}] of controls){
   const value=values.every(row=>row[key]===values[0][key])?values[0][key]:null;
   if(type==='checkbox'){input.checked=value===true;input.indeterminate=value==null;continue;}
   if(type==='select'){
    input.querySelector('[data-label-mixed]')?.remove();
    if(value==null||![...input.options].some(option=>option.value===String(value))){
     const option=doc.createElement('option');option.value=value??'';
     option.textContent=value??(batch?'混在／現在の設定':'現在の設定');
     option.dataset.labelMixed='';input.prepend(option);
    }
   }
   input.value=type==='color'&&value==null?'#000000':type==='number'&&value!=null?Number((value*scale).toPrecision(12)):value??'';
   if(type==='number'||type==='text'||type==='textarea')input.placeholder=value==null&&batch?'混在／現在の設定':'';
   if(swatch){swatch.style.backgroundColor=value??'';swatch.textContent=value==null?'混在':'';}
  }
  root.showModal();
 }
 form.addEventListener('submit',event=>{
  event.preventDefault();
  if(!active)return;
  try{
   const patch={};
   for(const key of active.touched){
    const {input,type,scale}=controls.get(key);
    if(type==='select'&&!input.value)continue;
    if(type==='number'&&!Number.isFinite(input.valueAsNumber))throw Error('数値の設定を確認してください。');
    patch[key]=type==='checkbox'?input.checked:type==='number'?input.valueAsNumber/scale:input.value;
   }
   if(Object.keys(patch).length)active.onApply(patch);
   root.close();
  }catch(cause){error.textContent=cause.message;error.hidden=false;}
 });
 root.querySelector('[data-label-cancel]').onclick=()=>root.close();
 root.addEventListener('close',()=>{active=null;});
 return {show,get open(){return root.open;}};
}
