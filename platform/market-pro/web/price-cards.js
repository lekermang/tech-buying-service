// Graphics use the same filtered, final price rows as the message and CSV.
// No supplier data or customer profile is sent to a conversion service.
(() => {
  const shop = "https://max.ru/id402810962699_bot?startapp=shop";
  const channel = "https://max.ru/id402810962699_biz";
  const approvedLink=link=>[shop,channel].includes(link)||/^https:\/\/max\.ru\/id402810962699_bot\?startapp=shelf_[a-z0-9_-]{1,41}$/i.test(link);
  const cover = new Image();
  cover.src = "/assets/cover.jpg";
  const ready = cover.decode().catch(()=>{});
  const font = (size,weight) => `${weight} ${size}px -apple-system, "Segoe UI", Arial, sans-serif`;
  const amount = n=>n.toLocaleString("ru-RU").replace(/\s/g," ")+" ₽";
  const ink="#12161d", muted="#5b6673", gold="#ffdc99";
  function parts(data,pdf) {
    const groups = new Map(), out=[];
    const capacity = pdf?17:8;
    for (const row of data.items) {
      if (!groups.has(row.cat)) groups.set(row.cat,[]);
      groups.get(row.cat).push(row);
    }
    for (const items of groups.values()) {
      // Balance the last two sheets instead of leaving a single row on a page.
      const pages=Math.ceil(items.length/capacity);
      for(let i=0;i<pages;i++)out.push(items.slice(Math.ceil(i*items.length/pages),Math.ceil((i+1)*items.length/pages)));
    }
    return out;
  }

  function draw(canvas,data,pages,index,pdf) {
    const rows=pages[index];
    const W=1080,H=pdf?1528:1350;
    canvas.width=W;canvas.height=H;
    const c=canvas.getContext("2d",{alpha:false});
    const box=(x,y,w,h,r,fill)=>{
      c.fillStyle=fill;c.beginPath();
      if(c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);
      c.fill();
    };
    const write=(value,x,y,size,weight,color,width,align="left")=>{
      const text=String(value);
      c.font=font(size,weight);c.fillStyle=color;c.textAlign=align;
      c.textBaseline="middle";
      c.fillText(text,x,y,width);
    };
    function title(text,x,y,width,size,color,maxLines=2) {
      c.font=font(size,700);
      if (c.measureText(text).width<=width || maxLines===1) return write(text,x,y,size,700,color,width);
      const words=text.split(" ");
      let lines=[],line="";
      for(const word of words) {
        if (line && c.measureText(line+" "+word).width>width && lines.length+1<maxLines) {
          lines.push(line);line="";
        }
        line+=(line?" ":"")+word;
      }
      lines.push(line);
      const dy=size*.96;
      lines.forEach((v,i)=>write(v,x,y+dy*(i-(lines.length-1)/2),size*.88,700,color,width));
    }
    const header=pdf?185:279;
    box(0,0,W,H,0,"#fff");
    box(0,0,W,header,0,"#101116");
    if (cover.naturalWidth && !data.own) {
      const w=pdf?545:750, h=w*cover.naturalHeight/cover.naturalWidth;
      c.save();c.beginPath();c.rect(0,0,W,header);c.clip();
      c.drawImage(cover,W-w,(header-h)*.56,w,h);c.restore();
      const g=c.createLinearGradient(W-w,0,W,0);
      g.addColorStop(0,"#101116");g.addColorStop(.35,"#101116f9");g.addColorStop(.76,"#10111605");
      box(W-w,0,w,header,0,g);
    }
    const pad=48;
    const headline=rows[0].cat;
    write(data.brand|| (data.own?"КАТАЛОГ  /  ТЕХНИКА":"СКУПКА24    /    MARKET PRO"),pad,pdf?39:54,pdf?21:25,700,gold,610);
    title(headline,pad,pdf?95:140,pdf?720:615,pdf?40:51,"#fff");
    write((data.brand?(data.city?data.city+"   ·   ":""):data.own?"":"Калуга   ·   ")+"Цены от "+MarketPrices.date(data.latestAt),pad,header-35,pdf?22:25,500,"#e1e4eb",630);
    box(0,header-5,W,5,0,"#efc378");
    const start=header+(pdf?52:65);
    const foot=H-(pdf?149:188);
    write("МОДЕЛЬ",pad,header+(pdf?28:34),pdf?18:22,700,muted,300);
    write("ЦЕНА",W-pad,header+(pdf?28:34),pdf?18:22,700,muted,200,"right");
    // Reserve room for long model identifiers and the stock label on every row.
    const height=Math.min((foot-start-7)/rows.length,pdf?92:147);
    const small=pdf&&rows.length>12;
    rows.forEach((item,i)=>{
      const y=start+i*height;
      box(28,y,W-56,height-3,13,i%2===0?"#f3f5f8":"#ffffff");
      const color=item.stock==="preorder"?"#774e09":["supplier","kaluga"].includes(item.stock)?"#006c54":"#47596e";
      const fs=pdf?(small?25:29):height>115?35:32;
      c.font=font(fs,700);
      const long=c.measureText(item.name).width>700;
      title(item.name,pad,y+height*.37,700,long?fs*.85:fs,ink);
      const sy=y+height*(long ? .81 : .74);
      box(pad,sy-5,10,10,5,color);
      write(item.label,pad+21,sy,pdf?(small?18:20):24,550,color,660);
      write(amount(item.price),W-pad,y+height*.5,pdf?31:40,700,ink,248,"right");
    });
    const extra=foot-(start+rows.length*height);
    if(extra>185 && !data.own && cover.naturalWidth) {
      const y=foot-Math.min(extra-26,pdf?335:435),h=foot-y;
      c.save();c.beginPath();c.rect(0,y,W,h);c.clip();
      const w=Math.min(W,h*cover.naturalWidth/cover.naturalHeight);
      box(0,y,W,h,0,"#101116");
      c.drawImage(cover,W-w,y,w,h);
      const g=c.createLinearGradient(W-w,0,W*.72,0);
      g.addColorStop(0,"#101116");g.addColorStop(1,"#10111600");
      box(W-w,y,w,h,0,g);
      write("Смотреть",pad,y+h*.42,36,700,"#fff",405);
      write("в MAX  →",pad,y+h*.42+48,36,700,gold,405);
      c.restore();
    }
    box(0,foot,W,H-foot,0,"#14171e");
    const hasCode=Array.isArray(data.code) && approvedLink(data.link);
    const dim=hasCode?data.code.length+8:0,scale=pdf?3:4;
    const side=dim*scale;
    const linkText=data.link===channel?"Канал в MAX":data.link===shop?"Каталог в MAX":data.brand?"Витрина в MAX":"Новая техника";
    write(linkText,pad,foot+(pdf?37:44),pdf?27:33,700,gold,660);
    write("Цену и наличие подтвердим перед заказом.",pad,foot+(pdf?74:94),pdf?22:27,500,"#f2f4f8",824);
    write(`${index+1}  /  ${pages.length}`,pad,foot+(pdf?113:142),pdf?20:24,600,"#b7bfcc",190);
    if(hasCode){
      const x=W-pad-side, y=Math.round(foot+(H-foot-side)/2);
      box(x,y,side,side,8,"#fff");
      data.code.forEach((row,r)=>row.forEach((dark,col)=>{if(dark){c.fillStyle="#101116";c.fillRect(x+(col+4)*scale,y+(r+4)*scale,scale,scale);}}));
    }
  }
  async function preview(canvas,data,pages,page,pdf,valid=()=>true) {
    await ready;
    if(valid())draw(canvas,data,pages,page,pdf);
  }
  const jpg=(canvas,q)=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("JPEG")),"image/jpeg",q));
  async function imageFile(canvas,name){
    return new File([await jpg(canvas,.93)],name+".jpg",{type:"image/jpeg"});
  }

  // JPEG streams are encoded one at a time, keeping only one canvas in memory.
  async function pdfFile(data,pages,name,progress=()=>true) {
    await ready;
    const canvas=document.createElement("canvas");
    const chunks=[],offsets=[0];
    let size=0;
    const push=value=>{chunks.push(value);size+=typeof value==="string"?value.length:value.size;};
    const obj=(n,body)=>{offsets[n]=size;push(n+" 0 obj\n"+body+"\nendobj\n");};
    push("%PDF-1.4\n");
    obj(1,"<< /Type /Catalog /Pages 2 0 R >>");
    obj(2,`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_,i)=>(i*3+3)+" 0 R").join(" ")}] >>`);
    for(let i=0;i<pages.length;i++){
      if(!progress(i+1))return null;
      draw(canvas,data,pages,i,true);
      const blob=await jpg(canvas,.87);
      const id=3+i*3;
      const link=approvedLink(data.link)?`/Annots [<< /Type /Annot /Subtype /Link /Rect [0 0 595 82] /Border [0 0 0] /A << /S /URI /URI (${data.link}) >> >>]`:"";
      obj(id,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im ${id+1} 0 R >> >> /Contents ${id+2} 0 R ${link} >>`);
      offsets[id+1]=size;
      push(`${id+1} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${blob.size} >>\nstream\n`);
      push(blob);push("\nendstream\nendobj\n");
      const op="q 595 0 0 842 0 0 cm /Im Do Q\n";
      obj(id+2,`<< /Length ${op.length} >>\nstream\n${op}endstream`);
    }
    canvas.width=1;
    const at=size;
    push(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
    for(const n of offsets.slice(1))push(String(n).padStart(10,"0")+" 00000 n \n");
    push(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${at}\n%%EOF\n`);
    return new File(chunks,name+".pdf",{type:"application/pdf"});
  }
  function save(file) {
    const a=document.createElement("a");
    a.href=URL.createObjectURL(file);
    a.download=file.name;
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }
  globalThis.PriceCards=Object.freeze({parts,preview,imageFile,pdfFile,save});
})();
