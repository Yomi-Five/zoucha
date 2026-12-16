const puppeteer=require('puppeteer-core');const fs=require('fs');
const BASE=process.env.ZOUCHA_BASE_URL;
if(!BASE||new URL(BASE).protocol!=='https:'||new URL(BASE).origin!==BASE)throw new Error('ZOUCHA_BASE_URL 需要 HTTPS 测试服源地址，不含路径或末尾斜杠');
const auth=JSON.parse(fs.readFileSync('/tmp/walkthrough/auth.json'));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
exports.sleep=sleep;
exports.open=async(width,height=900,path='/')=>{
  const browser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:'new',args:['--no-sandbox']});
  const page=await browser.newPage();
  await page.setViewport({width,height,deviceScaleFactor:2});
  await page.goto(BASE+'/robots.txt',{waitUntil:'domcontentloaded',timeout:90000}).catch(()=>{});
  if(new URL(page.url()).origin!==BASE){await browser.close();throw new Error('未进入指定测试服，已停止恢复登录态')}
  await page.evaluate(ls=>{for(const k in ls)localStorage.setItem(k,ls[k])},auth.ls);
  await page.goto(BASE+path,{waitUntil:'domcontentloaded',timeout:90000});
  await sleep(6000);
  return {browser,page};
};
exports.clickText=async(page,sel,text)=>{
  const h=await page.evaluateHandle((sel,text)=>[...document.querySelectorAll(sel)].find(e=>e.textContent.trim()===text&&e.getBoundingClientRect().width>0),sel,text);
  const el=h.asElement();if(!el)throw new Error('找不到 '+sel+' '+text);await el.click();await sleep(800);
};
// rect(page,fn) 返回 [x,y,w,h]；fn 在页面内执行返回元素
exports.rect=async(page,fnStr)=>page.evaluate(fnStr=>{const e=eval(fnStr);if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height}},fnStr);
exports.union=(...rs)=>{rs=rs.filter(Boolean);const x=Math.min(...rs.map(r=>r.x)),y=Math.min(...rs.map(r=>r.y)),x2=Math.max(...rs.map(r=>r.x+r.width)),y2=Math.max(...rs.map(r=>r.y+r.height));return {x,y,width:x2-x,height:y2-y}};
// 红框 + 箭头 + 裁剪。box=问题元素；area=裁剪的模块区域（默认 box 外扩）；arrow=箭头来自哪个方向 t/b/l/r/tl/tr/bl/br；label=箭头旁文字
exports.mark=async(page,{box,extra=[],area,out,arrow='tr',label,margin=14,len=56})=>{
  const meta=await page.evaluate(({box,extra,arrow,label,len})=>{
    document.querySelectorAll('.__mk').forEach(e=>e.remove());
    const sx=window.scrollX,sy=window.scrollY,off=6;
    const add=(css,html='')=>{const d=document.createElement('div');d.className='__mk';d.style.cssText='position:absolute;z-index:2147483647;pointer-events:none;'+css;d.innerHTML=html;document.body.appendChild(d);return d};
    add(`left:${box.x+sx-3}px;top:${box.y+sy-3}px;width:${box.width+6}px;height:${box.height+6}px;border:2px solid #f5222d;border-radius:3px;box-sizing:border-box;`);
    extra.forEach(b=>add(`left:${b.x+sx-3}px;top:${b.y+sy-3}px;width:${b.width+6}px;height:${b.height+6}px;border:2px solid #f5222d;border-radius:3px;box-sizing:border-box;`));
    const vx=arrow.includes('r')?1:arrow.includes('l')?-1:0,vy=arrow.includes('b')?1:arrow.includes('t')?-1:0;
    const k=(vx&&vy)?0.72:1;
    const tipX=vx>0?box.x+box.width+off:vx<0?box.x-off:box.x+box.width/2;
    const tipY=vy>0?box.y+box.height+off:vy<0?box.y-off:box.y+box.height/2;
    const stX=tipX+vx*len*k,stY=tipY+vy*len*k;
    const g=add('left:0;top:0;');
    g.innerHTML=`<svg style="position:absolute;left:0;top:0;overflow:visible" width="1" height="1"><defs><marker id="ah" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto"><path d="M0,0 L9,4.5 L0,9 z" fill="#f5222d"/></marker></defs><line x1="${stX+sx}" y1="${stY+sy}" x2="${tipX+sx}" y2="${tipY+sy}" stroke="#f5222d" stroke-width="3" stroke-linecap="round" marker-end="url(#ah)"/></svg>`;
    let lb=null;
    if(label){const d=add(`left:${stX+sx}px;top:${stY+sy+(vy>0?4:-26)}px;background:#f5222d;color:#fff;font:600 13px/20px PingFang SC,sans-serif;padding:1px 8px;border-radius:3px;white-space:nowrap;transform:translateX(${vx>0?'0':vx<0?'-100%':'-50%'});`,label);const b=d.getBoundingClientRect();lb={x:b.x,y:b.y,width:b.width,height:b.height}}
    return {st:{x:stX,y:stY,width:0,height:0},lb};
  },{box,extra,arrow,label,len});
  const rs=[area||box,box,...extra,meta.st,meta.lb].filter(Boolean);
  const x=Math.min(...rs.map(r=>r.x))-margin,y=Math.min(...rs.map(r=>r.y))-margin;
  const x2=Math.max(...rs.map(r=>r.x+r.width))+margin,y2=Math.max(...rs.map(r=>r.y+r.height))+margin;
  const vp=page.viewport();
  const clip={x:Math.max(0,x),y:Math.max(0,y)};clip.width=Math.min(x2,vp.width)-clip.x;clip.height=Math.min(y2,vp.height)-clip.y;
  await page.screenshot({path:out,clip});
  await page.evaluate(()=>document.querySelectorAll('.__mk').forEach(e=>e.remove()));
  return clip;
};
