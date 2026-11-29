const {jsPDF}=require('jspdf');
function buildReport({website,audit,issues,comparison,improvement}){const d=new jsPDF();let y=20;const W=180;
const need=n=>{if(y+n>280){d.addPage();y=20;}};
const h=t=>{need(14);y+=4;d.setFontSize(13).setFont('helvetica','bold').setTextColor(40,40,120).text(t,15,y);y+=7;d.setTextColor(0);};
const p=(t,s=10)=>{d.setFontSize(s).setFont('helvetica','normal');for(const l of d.splitTextToSize(String(t),W)){need(6);d.text(l,15,y);y+=5.5;}};
d.setFillColor(18,24,58).rect(0,0,210,28,'F');d.setTextColor(255).setFontSize(20).setFont('helvetica','bold').text('SEOVISTA',15,18);d.setFontSize(10).text('Technical SEO Report',150,18);d.setTextColor(0);y=40;
p(`Website: ${website.name}`,12);p(`URL: ${website.url}`);p(`Audit date: ${new Date(audit.created_at).toLocaleString()}`);p(`Report generated: ${new Date().toLocaleString()}`);
h(`Overall internal SEO score: ${audit.overall_score}/100`);p('This is SEOVISTA\'s internal technical score, not a Google ranking score.',9);
h('Category scores');for(const [k,v] of Object.entries(audit.category_scores||{}))p(`${k}: ${v==null?'not available':v+'/100'}`);
const checks=audit.results||[];for(const [t,st] of [['Passed checks','pass'],['Warnings','warn'],['Failed checks','fail'],['Unavailable / not applicable','na']]){h(t);const l=checks.filter(c=>c.status===st);if(!l.length)p('None');l.forEach(c=>p(`- ${c.id}: ${c.detail||''}`));}
h('Issues and recommendations');const pri=issues.filter(i=>['critical','high'].includes(i.severity));p(`${issues.length} issues (${pri.length} critical/high).`);
issues.forEach(i=>p(`[${i.severity.toUpperCase()}] ${i.title} - ${i.recommendation}`));
if(comparison){h('Latest competitor comparison');(comparison.insights||[]).forEach(t=>p('- '+t));}
if(improvement){h('Improvement summary');p(`Previous ${improvement.previous} -> current ${improvement.current} (${improvement.difference>=0?'+':''}${improvement.difference}).`);p(`Resolved: ${improvement.resolved.length}, newly detected: ${improvement.newly_detected.length}.`);}
const n=d.getNumberOfPages();for(let i=1;i<=n;i++){d.setPage(i);d.setFontSize(8).setTextColor(120).text(`SEOVISTA - page ${i} of ${n}`,105,291,{align:'center'});}
return Buffer.from(d.output('arraybuffer'));}
module.exports={buildReport};
