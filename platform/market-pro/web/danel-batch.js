// The file contains just one indexed price bulletin, without Telegram account or sender data.
// Never pass raw chat contents to the server. Keep the photo number, not the original link.
const tidy = s => s.replace(/[\ufe0f\u200b]/gu,"").replace(/\s+/gu," ").trim();
const unsafe = /[<>@|]|https?:|www\.|(?:t\.me|vk\.ru)\/|(?:\+?7|8)[\s().-]*(?:\d[\s().-]*){10}/iu;
const suffix = /(?:\s+[-–—]\s*|[-–—]\s+)(цен[уы]\s+уточняйте|нет в наличии|нет|распродано|\d{1,3}(?: \d{3})+|\d{2,8})\s*(?:₽|руб\.?)?\s*(✅|🚗|❌)?$/iu;
const fail = message => { throw new Error(message); };

export function parseBulletin(data, now = Date.now()) {
  const {posts, end} = data || {};
  if (!Array.isArray(posts) || !posts.length || posts.length > 100 || !Number.isSafeInteger(end)
    || end <= posts.length) fail("Нужна полная публикация с указателем категорий.");
  let group, section = "", prior = 0;
  const all = new Map();
  let priced=0, supplier=0, preorder=0, ask=0, gone=0;
  for (const [i,post] of posts.entries()) {
    if (post?.id !== end-posts.length+i || !Number.isSafeInteger(post.sent) || post.sent<=0 ||
        post.sent<prior || post.sent>now/1000+60 || post.sent<now/1000-72*3600 ||
        post.sent-posts[0].sent>15*60 || typeof post.text!=="string" || post.text.length>12000)
      fail("Нарушена последовательность, время или формат сообщений.");
    prior=post.sent;
    let lines=post.text.split("\n").map(tidy).filter(Boolean);
    const cat=lines.filter(x=>/^Категория\s*:/iu.test(x));
    if (cat.length) {
      if (cat.length!==1 || !/^Актуальное наличие и цены(?: |$)/iu.test(lines[0])
        || !lines.slice(0,5).some(s=>s.startsWith("✅")) || !lines.slice(0,5).some(s=>s.startsWith("🚗"))
        || lines.indexOf(cat[0])>5) fail("Незнакомый заголовок прайса.");
      const category=tidy(cat[0].split(":").slice(1).join(":"));
      if (!category || category.length>86 || unsafe.test(category) || all.has(category.toLowerCase()))
        fail("Некорректное или повторное название раздела.");
      group={category,rows:[],sent:post.sent,at:post.sent,complete:true};
      all.set(category.toLowerCase(),group);
      section="";
      lines=lines.slice(lines.indexOf(cat[0])+1);
    } else {
      if (!group || !group.rows.length || !lines.length || !/[✅🚗❌]/u.test(lines[0]) || post.sent-group.sent>120)
        fail("Не удалось определить раздел продолжения.");
      group.at=post.sent;
    }
    for (const raw of lines) {
      const photos=[...raw.matchAll(/\[PHOTO(\d{1,9})\]/gu)];
      const line=tidy(raw.replace(/\[PHOTO\d{1,9}\]|[📷📸]/gu,""));
      if (!line || unsafe.test(line) || line.length>230 || photos.length>1) fail("Нестандартная строка в разделе "+group.category);
      const m=line.match(suffix);
      if (!m) {
        const heading=tidy(line.replace(/\p{Regional_Indicator}/gu,""));
        if (!heading) continue; // Region flags can wrap onto the next line after a SIM heading.
        const knownYear=/^(?:Apple Watch|MacBook|AirPods|iMac|Mac mini|Mac Studio)\b/i.test(heading);
        if (photos.length || heading.length>80 || /[✅🚗❌₽]|\s[-–—]\s|уточн/iu.test(heading)
          || /\d{5,}/.test(heading) || (/\d{4}/.test(heading) && !knownYear)) fail("Проверьте строку в разделе "+group.category);
        section=/sim|wi-?fi|lte|cellular/i.test(heading)?heading:"";
        continue;
      }
      const removed=/^(?:нет|распродано)/iu.test(m[1]) || m[2]==="❌";
      if (removed) gone++;
      else {
        if (/^цен/iu.test(m[1])) ask++;
        else { if(!m[2]) fail("Нет статуса у цены в разделе "+group.category); priced++; }
        if(m[2]==="✅") supplier++;
        if(m[2]==="🚗") preorder++;
      }
      group.rows.push({line,...(section?{section}:{}),...(photos.length?{photo:Number(photos[0][1])}:{})});
    }
  }
  const groups=[...all.values()].filter(g=>g.rows.length);
  const empty=[...all.values()].filter(g=>!g.rows.length).map(g=>g.category);
  if (!groups.length || !priced) fail("Нет подтверждённых цен.");
  return {groups,empty,priced,supplier,preorder,ask,gone,rows:priced+ask+gone};
}
