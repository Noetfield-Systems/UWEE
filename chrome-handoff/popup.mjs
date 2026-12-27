import {currentPage,samePage,captureSelectedText,approvedTabs} from './local-read.mjs';
const byId=id=>document.getElementById(id);
const status=byId('status'),out=byId('result'),capture=byId('capture'),copy=byId('copy'),clear=byId('clear');
let page=null;
async function updateApproved(grant){
 let tabs=approvedTabs((await chrome.storage.session.get('approvedTabs')).approvedTabs);
 if(grant)tabs=[grant,...tabs.filter(t=>t.tabId!==grant.tabId)].slice(0,32);
 await chrome.storage.session.set({approvedTabs:tabs});
 const list=byId('approved');list.replaceChildren();
 for(const tab of tabs){const li=document.createElement('li');li.textContent=tab.origin+' · user approved (expires '+new Date(tab.expiresAt).toLocaleTimeString()+')';list.append(li);}
}

const currentTab=async()=> (await chrome.tabs.query({active:true,currentWindow:true}))[0];
const fail=message=>{out.value='';copy.disabled=true;status.textContent=message;};
try{
 await updateApproved();
 page=currentPage(await currentTab());
 if(page){byId('origin').textContent=page.origin;capture.disabled=false;status.textContent='Select visible text in this tab, then explicitly capture it.';}
 else fail('Protected or unsupported page. Sign in normally in Chrome. No data was accessed.');
}catch{fail('Chrome tab access unavailable.');}
capture.addEventListener('click',async()=>{
 capture.disabled=true;fail('Checking this tab…');
 try{
  if(!page||!samePage(page,await currentTab()))throw Error('Tab or origin changed. Reopen the extension to approve the new page.');
  const results=await chrome.scripting.executeScript({target:{tabId:page.tabId,frameIds:[0]},func:captureSelectedText});
  if(!samePage(page,await currentTab()))throw Error('Tab or origin changed during capture.');
  const item=results[0]?.result;
  if(!item?.text)throw Error(item?.error||'No selection captured.');
  await updateApproved({...page,expiresAt:Date.now()+300000});
  out.value=item.text;copy.disabled=false;status.textContent='Captured locally. Review it before using Copy; nothing is sent automatically.';
 }catch(e){fail(e.message||'Unable to read selected text.');}
 finally{capture.disabled=false;}
});
copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(out.value);status.textContent='Copied selected text. Share only material you intend to disclose.';}catch{status.textContent='Copy unavailable. You can select the reviewed text manually.';}});
clear.addEventListener('click',()=>fail('Cleared locally.'));

byId('revoke').addEventListener('click',async()=>{await chrome.storage.session.remove('approvedTabs');await updateApproved();fail('All local approvals cleared. Chrome permissions are limited to your current browser action.');});
