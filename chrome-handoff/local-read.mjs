// Runs only after a browser-action user click in the actual signed-in Chrome.
// Never reads forms, cookies, storage, network headers, passwords or page source.
export function currentPage(tab){
 if(!Number.isInteger(tab?.id)||typeof tab.url!=='string')return null;
 try{
  const u=new URL(tab.url);
  if(u.protocol!=='https:'||u.username||u.password)return null;
  if(['accounts.google.com','login.microsoftonline.com','id.apple.com'].includes(u.hostname)||/(?:^|\/)(?:login|signin|sign-in|oauth|authorize|password|security|2fa)(?:\/|$)/i.test(u.pathname))return null;
  return {tabId:tab.id,origin:u.origin};
 }catch{return null}
}
export function samePage(expected,tab){
 const page=currentPage(tab);return !!page&&page.origin===expected?.origin&&page.tabId===expected?.tabId;
}
export function captureSelectedText(){
 const selection=window.getSelection();
 if(!selection||selection.rangeCount!==1||selection.isCollapsed)return {error:'Select visible non-sensitive text on the page first.'};
 let node=selection.getRangeAt(0).commonAncestorContainer;
 const element=node.nodeType===1?node:node.parentElement;
 const sensitive='input,textarea,select,[contenteditable],form,[role="textbox"],[role="password"],[aria-hidden="true"]';
 const range=selection.getRangeAt(0);
 if(!element||element.closest(sensitive)||[...element.querySelectorAll(sensitive)].some(x=>range.intersectsNode(x)))return {error:'Selection may contain editable or hidden content.'};
 const selected=selection.toString().trim();
 if(!selected||selected.length>4000)return {error:'Select up to 4,000 characters of visible non-sensitive text.'};
 return {text:selected};
}

// Only origins explicitly approved by a click, not browser history or all tabs.
export function approvedTabs(records,now=Date.now()){
 return (Array.isArray(records)?records:[]).filter(x=>Number.isInteger(x?.tabId)&&currentPage({id:x.tabId,url:x.origin})?.origin===x.origin&&Number.isFinite(x.expiresAt)&&x.expiresAt>now).slice(0,32).map(x=>({tabId:x.tabId,origin:x.origin,expiresAt:x.expiresAt}));
}
