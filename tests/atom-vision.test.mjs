import test from "node:test";
import assert from "node:assert/strict";
import {AtomVision} from "../src/atom/vision/AtomVision.ts";
test("без согласия нет захвата экрана или камеры",async()=>{
 const v=new AtomVision();
 await assert.rejects(v.enableScreen(false),/consent/);
 await assert.rejects(v.enableCamera(false),/consent/);
 assert.equal(v.state.indicator,false);
});
test("закрытие до разрешения останавливает запоздалый трек, показ экрана без аудио",async t=>{
 let respond,stops=0;
 const track=Object.assign(new EventTarget(),{stop:()=>stops++});
 const stream={getTracks:()=>[track],getVideoTracks:()=>[track]};
 const media={getUserMedia:()=>new Promise(resolve=>{respond=resolve}),getDisplayMedia:async opts=>{assert.equal(opts.audio,false);return stream}};
 const current=Object.getOwnPropertyDescriptor(navigator,"mediaDevices");
 Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:media});
 t.after(()=>{if(current) Object.defineProperty(navigator,"mediaDevices",current);else delete navigator.mediaDevices;});
 const v=new AtomVision();
 const opening=v.enableCamera(true);
 v.disableCamera(); respond(stream);
 await assert.rejects(opening,/cancelled/);
 assert.equal(stops,1);
 await v.enableScreen(true); assert.equal(v.state.indicator,true);
 track.dispatchEvent(new Event('ended'));
 assert.equal(v.state.indicator,false);
 assert.equal(stops,2);
});
