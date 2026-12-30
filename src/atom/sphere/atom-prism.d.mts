export type PrismKey = "idle" | "listen" | "think" | "talk" | "robot" | "face" | "smile" | "wink" | "wow" | "joy" | "sad" | "love" | "sleep" | "cat" | "fox" | "owl" | "bunny" | "panda" | "butterfly" | "whale" | "heart" | "star" | "planet" | "galaxy" | "infinity" | "flower" | "dna" | "sun" | "photo" | "video" | "music" | "code" | "text" | "search" | "site" | "idea" | "rocket" | "working" | "confirm" | "done" | "error" | "stop" | "point" | "up" | "down" | "left" | "right" | "cosmicCat" | "husky" | "supercar" | "phoenix" | "goldGalaxy" | "aurora" | "singularity" | "fireworks" | "dog" | "car" | "run" | "sport" | "read" | "movie" | "gaming" | "bed" | "tree" | "drone" | "cloud" | "rain" | "snow" | "storm" | "picture";
export const FORMS: Readonly<Record<PrismKey,string>>;
export function prismCommand(text:string,loose?:boolean):PrismKey|null;
export function statusForm(state?:string,phase?:string,answer?:string,kind?:string):PrismKey;
export function angleTo(origin:Element,destination:Element):number;
type Motion={instant?:boolean;angle?:number;duration?:number};
type Source=HTMLImageElement | HTMLCanvasElement | ImageBitmap;
type Settings={lite?:boolean;density?:number;getLevel?:()=>number;};
export const SPREAD:number;
export class Prism {
 constructor(canvas:HTMLCanvasElement | OffscreenCanvas, options?:Settings);
 readonly key:PrismKey;
 resize(px:number):void;
 set(key:PrismKey,opts?:Motion):boolean;
 setImage(image:Source,opts?:Motion):boolean;
 clearImage():void;
 frame(delta?:number,level?:number,flow?:number):void;
}
export interface PrismHost {
 set(key:PrismKey,opts?:Motion):boolean;
 state(value:string):void;
 level(n:number):void;
 speed(n:number):void;
 tune(fx:{glow:number;motion:number;react:number}):void;
 freeze(value:boolean):void;
 image(image:Source):boolean;
 forget():void;
 pointTo(destination:Element):boolean;
 resize():void;
 destroy():void;
}
export function mountPrism(canvas:HTMLCanvasElement,settings?:Settings):PrismHost;
