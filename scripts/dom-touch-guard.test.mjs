import test from 'node:test';
import assert from 'node:assert/strict';
import {installDomTouchGuard} from '../src/dom-touch-guard.ts';

class ElementMock {
 constructor(tag='button',parent=null){this.tag=tag;this.parentElement=parent;this.isConnected=true;this.clicks=0;this.scrollWidth=this.clientWidth=100;this.scrollHeight=this.clientHeight=100;this.scrollLeft=this.scrollTop=0;this.style={overflowX:'visible',overflowY:'visible'};}
 closest(selector){for(let n=this;n;n=n.parentElement){
  if(selector==='#screen'&&n.tag==='canvas')return n;
  if(selector.startsWith('input,')&&['input','textarea','select'].includes(n.tag))return n;
  if(selector.startsWith('button,')&&['button','label','a'].includes(n.tag))return n;
 }return null;}
 contains(node){for(let n=node;n;n=n.parentElement)if(n===this)return true;return false;}
 matches(){return !!this.disabled;}
 click(){this.clicks++;}
}
globalThis.Element=globalThis.HTMLElement=globalThis.Node=ElementMock;
function setup(){
 const listeners=new Map(),doc={defaultView:{getComputedStyle:e=>e.style,matchMedia:()=>({matches:true}),addEventListener(){}},addEventListener:(type,fn)=>listeners.set(type,fn),elementFromPoint:()=>doc.end};
 installDomTouchGuard(doc);
 const button=new ElementMock(),label=new ElementMock('span',button);
 const send=(type,target,time,x=20,y=20,extra={})=>{
  const p={identifier:1,clientX:x,clientY:y},e={target,timeStamp:time,isTrusted:true,cancelable:true,touches:type==='touchend'?[]:[p],changedTouches:[p],preventDefault(){this.defaultPrevented=true;},stopImmediatePropagation(){this.stopped=true;},clientX:x,clientY:y,detail:1,...extra};
  doc.end=target;listeners.get(type)(e);return !!e.defaultPrevented;
 };
 const tap=(target,start)=>[send('touchstart',target,start),send('touchend',target,start+40)];
 return {send,tap,button,label};
}
test('ordinary tap stays native; nearby second tap blocks default and activates once',()=>{
 const {send,tap,button,label}=setup();
 assert.deepEqual(tap(label,100),[false,false]);
 assert.deepEqual(tap(label,200),[true,true]);assert.equal(button.clicks,1);
 assert.equal(send('click',label,250,20,20,{isTrusted:false}),false);
 assert.equal(send('click',label,260,20,20,{pointerType:'touch'}),true);
 assert.equal(send('click',label,270,20,20,{pointerType:'mouse'}),false);
});
test('canvas, text inputs, native selection and distant/slow taps bypass the guard',()=>{
 const {send,tap,label}=setup();
 for(const tag of ['canvas','input','textarea','select']){
  const target=new ElementMock(tag);assert.deepEqual(tap(target,100),[false,false]);assert.equal(send('selectstart',target,150),false);
 }
 assert.equal(send('selectstart',label,160),true);
 assert.equal(send('contextmenu',label,160),true);
 assert.deepEqual(tap(label,200),[false,false]);
 assert.equal(send('touchstart',label,300,100,100),false);
 send('touchend',label,340,100,100);
 assert.deepEqual(tap(label,900),[false,false]);
});
test('ordinary swipe is native; blocked second swipe scrolls both axes without clicking',()=>{
 const {send,tap,button,label}=setup();
 const row=new ElementMock('div');button.parentElement=row;row.style={overflowX:'auto',overflowY:'auto'};row.scrollWidth=400;row.scrollHeight=500;
 assert.equal(send('touchstart',label,100),false);send('touchmove',label,120,-30,-40);send('touchend',label,140,-30,-40);assert.equal(row.scrollLeft,0);
 assert.deepEqual(tap(label,200),[false,false]);assert.equal(send('touchstart',label,300),true);
 send('touchmove',label,320,-30,-40);assert.equal(row.scrollLeft,50);assert.equal(row.scrollTop,60);
 send('touchend',label,340,-30,-40);assert.equal(button.clicks,0);
});
test('long press, cancel and disabled controls never synthesize activation',()=>{
 const {send,tap,button,label}=setup();
 tap(label,100);assert.equal(send('touchstart',label,200),true);send('touchend',label,800);assert.equal(button.clicks,0);
 tap(label,900);send('touchstart',label,1000);send('touchcancel',label,1010);send('touchend',label,1020);assert.equal(button.clicks,0);
 tap(label,1200);button.disabled=true;tap(label,1300);assert.equal(button.clicks,0);
});
