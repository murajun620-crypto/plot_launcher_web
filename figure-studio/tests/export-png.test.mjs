import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const app = await readFile(new URL('../app.js',import.meta.url),'utf8');
const source = app.slice(app.indexOf('async function exportPNG()'),app.indexOf('async function exportPDF()'));
const frame = {x:0,y:0,width:180/25.4*72,height:230/25.4*72};

function exporter(getContext) {
  const downloads = [], messages = [], released = [];
  const canvas = {
    width:1, height:1, getContext,
    toBlob(use,format) {
      assert.equal(format,'image/png');
      use(new Blob(['test image'],{type:format}));
    }
  };
  const env = {
    exportBackgroundFill:()=>null,
    $:()=>({value:'1200'}),
    prepareExportFonts:async()=> '',
    pageFrame:()=>frame,
    doc:{name:'Large Figure'}, safeName:name=>name,
    toast:message=>messages.push(message),
    URL:{createObjectURL:()=> 'blob:export', revokeObjectURL:url=>released.push(url)},
    buildExport:()=>'<svg/>',
    Image:class {
      async decode(){assert.equal(this.src,'blob:export');}
    },
    document:{createElement(tag){assert.equal(tag,'canvas');return canvas;}},
    withPNGResolution:async (blob,dpi)=>{assert.equal(dpi,1200);return blob;},
    download:(blob,name)=>downloads.push({blob,name})
  };
  const run = Function(...Object.keys(env),source+'\nreturn exportPNG;')(...Object.values(env));
  return {run,canvas,downloads,messages,released};
}

test('large transparent PNG exports use a software-backed canvas at the requested pixel size', async () => {
  let drawn = false;
  const app = exporter((name,options) => {
    assert.equal(name,'2d');
    assert.equal(options?.willReadFrequently,true);
    assert.deepEqual([app.canvas.width,app.canvas.height],[8504,10866]);
    return {drawImage(image,...coords){
      assert.equal(image.src,'blob:export');
      assert.deepEqual(coords,[0,0,8504,10866]);
      drawn = true;
    }};
  });
  await app.run();
  assert.equal(drawn,true);
  assert.equal(app.downloads[0].name,'Large Figure_1200dpi.png');
  assert.deepEqual([app.canvas.width,app.canvas.height],[1,1]);
  assert.deepEqual(app.released,['blob:export']);
});

test('an unavailable canvas stops PNG export and releases the SVG URL', async () => {
  const app = exporter(()=>null);
  await app.run();
  assert.deepEqual(app.downloads,[]);
  assert.match(app.messages.at(-1),/描画領域を確保できません/);
  assert.deepEqual([app.canvas.width,app.canvas.height],[1,1]);
  assert.deepEqual(app.released,['blob:export']);
});
