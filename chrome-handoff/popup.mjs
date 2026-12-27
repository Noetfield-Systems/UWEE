import {currentPage,samePage,captureSelectedText,captureVisibleText,approvedTabs,verifyOpenApprovedTabs} from './local-read.mjs';
const byId=id=>document.getElementById(id);
const status=byId('status'),out=byId('result'),capture=byId('capture'),copy=byId('copy'),clear=byId('clear');
let page=null;
const send=byId('send'), pairing=byId('pairing'),readPage=byId('read-page'),grantTab=byId('grant-tab');
let approvedSelection=null;

async function updateApproved(grant){
 let tabs=await verifyOpenApprovedTabs((await chrome.storage.session.get('approvedTabs')).approvedTabs,id=>chrome.tabs.get(id));
 if(grant)tabs=[grant,...tabs.filter(t=>t.tabId!==grant.tabId)].slice(0,32);
 await chrome.storage.session.set({approvedTabs:tabs});
 const list=byId('approved');list.replaceChildren();
 for(const tab of tabs){const li=document.createElement('li');li.textContent=tab.origin+' · Tab '+tab.tabId+' · user approved (expires '+new Date(tab.expiresAt).toLocaleTimeString()+')';list.append(li);}
}

const currentTab=async()=> (await chrome.tabs.query({active:true,currentWindow:true}))[0];
const fail=message=>{out.value='';copy.disabled=true;send.disabled=true;approvedSelection=null;status.textContent=message;};
try{
 await updateApproved();
 page=currentPage(await currentTab());
 if(page){byId('origin').textContent=page.origin+' · Tab '+page.tabId;capture.disabled=false;readPage.disabled=false;grantTab.disabled=false;status.textContent='Approve this tab, or capture selected/visible text explicitly.';}
 else fail('Protected or unsupported page. Sign in normally in Chrome. No data was accessed.');
}catch{fail('Chrome tab access unavailable.');}
async function readApproved(func){
 capture.disabled=true;readPage.disabled=true;grantTab.disabled=true;fail('Checking this tab…');
 try{
  if(!page||!samePage(page,await currentTab()))throw Error('Tab or origin changed. Reopen the extension to approve the new page.');
  const results=await chrome.scripting.executeScript({target:{tabId:page.tabId,frameIds:[0]},func});
  if(!samePage(page,await currentTab()))throw Error('Tab or origin changed during capture.');
  const item=results[0]?.result;
  if(!item?.text)throw Error(item?.error||'No selection captured.');
  await updateApproved({...page,expiresAt:Date.now()+300000});
  approvedSelection={...page,kind:'text',text:item.text};out.value=item.text;copy.disabled=false;send.disabled=false;status.textContent='Captured locally. Review it before using Copy; nothing is sent automatically.';
 }catch(e){fail(e.message||'Unable to read approved text.');}
 finally{capture.disabled=false;readPage.disabled=false;grantTab.disabled=false;}
}
capture.addEventListener('click',()=>readApproved(captureSelectedText));
readPage.addEventListener('click',()=>readApproved(captureVisibleText));
grantTab.addEventListener('click',async()=>{
 if(!page||!samePage(page,await currentTab())){fail('Tab or origin changed. Reopen UWEE.');return;}
 await updateApproved({...page,expiresAt:Date.now()+300000});
 approvedSelection={...page,kind:'metadata'};out.value='';copy.disabled=true;send.disabled=false;status.textContent='Tab metadata approved. Pair locally to share only its origin and tab ID.';
});
copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(out.value);status.textContent='Copied selected text. Share only material you intend to disclose.';}catch{status.textContent='Copy unavailable. You can select the reviewed text manually.';}});
clear.addEventListener('click',()=>fail('Cleared locally.'));

byId('revoke').addEventListener('click',async()=>{await chrome.storage.session.remove('approvedTabs');await updateApproved();fail('All local approvals cleared. Chrome permissions are limited to your current browser action.');});

send.addEventListener('click',async()=>{
 if(!approvedSelection||!samePage(approvedSelection,await currentTab())){fail('Tab or origin changed. Capture again.');return}
 const invitation=pairing.value.trim();pairing.value='';
 if(!/^uwee1\.[1-9][0-9]{0,4}\.[A-Za-z0-9_-]{32}\.[A-Za-z0-9_-]{43}$/.test(invitation)){status.textContent='Use a valid one-time invitation from the local owner-controlled UWEE host.';return;}
 send.disabled=true;
 try{
  const response=await chrome.runtime.sendNativeMessage('com.noetfield.uwee_handoff',{invitation,origin:approvedSelection.origin,tabId:approvedSelection.tabId,kind:approvedSelection.kind,...(approvedSelection.kind==='text'?{text:approvedSelection.text}:{})});
  if(response?.accepted!==true)throw Error('HANDOFF_DENIED');
  fail('Delivered to paired local UWEE host. Approved content (if any) may be read only once.');
 }catch{status.textContent='Local handoff unavailable or denied. No automatic upload. Capture again for a fresh pairing.';approvedSelection=null;}
});
