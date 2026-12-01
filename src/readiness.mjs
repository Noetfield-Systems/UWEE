// Conservative, static, transparent signals. Not an accessibility or compliance audit.
export function inspectMarkup(html){
 if(typeof html!=='string'||Buffer.byteLength(html)>2097152)throw Error('bounded markup required');
 const signals=[
  {id:'title',present:/<title\b[^>]*>\s*[^<\s]/i.test(html)},
  {id:'lang',present:/<html\b[^>]*\blang\s*=/i.test(html)},
  {id:'main',present:/<main\b/i.test(html)},
  {id:'headings',present:/<h1\b/i.test(html)},
  {id:'structured-data',present:/<script\b[^>]*type\s*=\s*["']application\/ld\+json["']/i.test(html)}
 ];
 return {method:'static-markup-heuristics-v1',signals,present:signals.filter(s=>s.present).length,total:signals.length,limitations:'Presence only; no API, accessibility, authorization or task-completion verification.'};
}
