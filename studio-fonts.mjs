export const STUDIO_FONTS=['Arial','Liberation Sans','Noto Sans JP'];
const fonts=new Map();
const variantsFor=family=>family==='Liberation Sans'?
 [['LiberationSans-Regular.ttf','400','normal'],['LiberationSans-Bold.ttf','700','normal'],['LiberationSans-Italic.ttf','400','italic'],['LiberationSans-BoldItalic.ttf','700','italic']]:
 [['NotoSansJP.ttf','400','normal']];
const fontURL=file=>new URL('./assets/fonts/'+file,import.meta.url);

/** Browser renderers use the same bundled font files as the Plot worker. */
export function ensureStudioFont(family){
 if(family==='Arial'||!STUDIO_FONTS.includes(family))return Promise.resolve();
 if(!fonts.has(family)){
  const pending=Promise.all(variantsFor(family).map(async ([file,weight,style])=>{
   const font=new FontFace(family,`url("${fontURL(file)}")`,{weight,style});
   return font.load();
  })).then(loaded=>{for(const font of loaded)document.fonts.add(font);});
  fonts.set(family,pending);
  void pending.catch(()=>fonts.delete(family));
 }
 return fonts.get(family);
}

/** Inline one copy per used font for export documents and SVG image decoding. */
export async function studioFontStyle(families){
 const faces=[...new Set(families)].filter(family=>family!=='Arial'&&STUDIO_FONTS.includes(family)).flatMap(family=>
  variantsFor(family).map(async ([file,weight,style])=>{
   const response=await fetch(fontURL(file));
   if(!response.ok)throw Error(`${family} のフォントを読み込めませんでした。`);
   const blob=await response.blob();
   const url=await new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);
   });
   return `@font-face{font-family:"${family}";font-weight:${weight};font-style:${style};src:url("${url}") format("truetype")}`;
  }));
 return (await Promise.all(faces)).join('\n');
}
