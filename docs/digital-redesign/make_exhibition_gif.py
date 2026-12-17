"""Generate marketing reel from original regional art; no prices are baked in."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageFilter
import numpy as np
import math, json, subprocess, tempfile
ROOT=Path(__file__).resolve().parents[2]
ASSET=ROOT/'public'/'digital'
rows=json.loads((Path(__file__).parent/'catalog-preview.json').read_text())
W,H=768,432
FPS=12
SLIDE=23
FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
REGULAR='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
def font(size,bold=False): return ImageFont.truetype(FONT if bold else REGULAR,size)
palette={'AE':'#8de6da','SA':'#a7edba','BE':'#ffce94','AT':'#f9b9cd','FI':'#aed9ff','CA':'#edb9f1'}
collections=[]
for code in ('AE','SA','BE','AT','FI','CA'):
 r=[x for x in rows if x['regionCode']==code]
 collections.append((code,r[0]['regionName'],r[0]['currencyCode'],[x['nominalLabel'].split(' ')[0] for x in r]))
def image_cover(im,w,h,zoom):
 ratio=max(w/im.width,h/im.height)*zoom
 im=im.resize((round(im.width*ratio),round(im.height*ratio)),Image.Resampling.LANCZOS)
 x=im.width-w; y=(im.height-h)//2
 return im.crop((x,y,x+w,y+h))
images=[Image.open(ASSET/'app-store-hero.webp').convert('RGB')]+[Image.open(ASSET/f'region-{x[0].lower()}.webp').convert('RGB') for x in collections]
def shot(i,t):
 zoom=1+0.028*math.sin(math.pi*t)
 scene=image_cover(images[i],W,H,zoom)
 arr=np.array(scene,dtype=np.float32)
 X=np.arange(W)/W; mask=np.clip((.83-X)/.59,0,1)**1.25
 arr=arr*(1-mask[None,:,None]*.86)
 # A subtle warm moving reflection glides across the scene, not flashing.
 yy,xx=np.mgrid[0:H,0:W]
 sweep=np.exp(-((xx-(W*t*1.35-120)-yy*.18)/75)**2)*.07*math.sin(math.pi*t)**2
 arr=arr+(255-arr)*sweep[:,:,None]
 im=Image.fromarray(np.uint8(np.clip(arr,0,255)),'RGB')
 draw=ImageDraw.Draw(im)
 gold='#ffe0a2'; white='#f9f4f0'; muted='#d5cec8'
 draw.text((34,30),'СКУПКА24',font=font(19,True),fill=gold)
 draw.text((34,57),'D I G I T A L',font=font(11,True),fill='#bfa77e')
 draw.line((34,86,158,86),fill='#ac864f',width=2)
 if i==0:
  draw.text((34,118),'App Store',font=font(47,True),fill=white)
  draw.text((34,180),'Подарочные карты',font=font(23,True),fill=gold)
  draw.text((34,219),'27 номиналов · 6 регионов',font=font(16),fill=muted)
 else:
  code,name,currency,nominals=collections[i-1]
  size=36 if len(name)>16 else 44
  if code=='SA': 
   draw.text((34,114),'Саудовская',font=font(34,True),fill=white)
   draw.text((34,153),'Аравия',font=font(34,True),fill=white)
   y=205
  else:
   draw.text((34,118),name,font=font(size,True),fill=white)
   y=184
  draw.text((34,y),currency,font=font(28,True),fill=palette[code])
  y+=43
  line=" · ".join(nominals)
  draw.text((34,y),line,font=font(18,True),fill=gold)
  draw.text((34,y+33),'Цифровые коды App Store',font=font(14),fill=muted)
 draw.rounded_rectangle((34,331,217,373),radius=10,fill='#dabb7c')
 draw.text((47,343),'Оплата в рублях',font=font(14,True),fill='#22180d')
 draw.text((34,395),'skypka24.com/digital',font=font(13),fill='#e8ddd0')
 # Progress line, but no flashing. 
 draw.rounded_rectangle((35,419,733,421),radius=1,fill='#ffffff')
 draw.rounded_rectangle((35,418,35+int(698*(i+t)/7),422),radius=2,fill='#e8bf79')
 return im
with tempfile.TemporaryDirectory() as td:
 td=Path(td)
 frame_no=0
 for i in range(7):
  for j in range(SLIDE):
   t=j/(SLIDE-1)
   im=shot(i,t)
   if j>=SLIDE-4:
    a=(j-(SLIDE-4)+1)/4
    im=Image.blend(im,shot((i+1)%7,0),a*a*(3-2*a))
   im.save(td/f'{frame_no:04}.png')
   frame_no+=1
 # Use common global palette for stable, high-quality GIF. WebP for modern applications.
 input_args=['-y','-loglevel','error','-framerate',str(FPS),'-i',str(td/'%04d.png')]
 subprocess.run(['ffmpeg',*input_args,'-vf','scale=640:-1:flags=lanczos,palettegen=max_colors=192',str(td/'palette.png')],check=True)
 subprocess.run(['ffmpeg',*input_args,'-i',str(td/'palette.png'),'-lavfi','scale=640:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=3','-loop','0',str(ASSET/'digital-exhibition.gif')],check=True)
 subprocess.run(['ffmpeg',*input_args,'-vf','scale=768:-1:flags=lanczos','-loop','0','-c:v','libwebp_anim','-quality','75','-compression_level','5',str(ASSET/'digital-exhibition.webp')],check=True)
print('exhibition:',frame_no,'frames',round(frame_no/FPS,2),'seconds')
