function improvement(prev,curr,prevIssues=[],currIssues=[]){const diff=curr.overall_score-prev.overall_score;
const cats={};for(const k of Object.keys(curr.category_scores||{})){const a=prev.category_scores?.[k],b=curr.category_scores[k];cats[k]=a==null||b==null?null:b-a;}
const ps=new Set(prevIssues),cs=new Set(currIssues);
return {previous:prev.overall_score,current:curr.overall_score,difference:diff,percent_change:prev.overall_score>0?Math.round(diff/prev.overall_score*1000)/10:null,category_changes:cats,
resolved:prevIssues.filter(t=>!cs.has(t)),newly_detected:currIssues.filter(t=>!ps.has(t)),
note:'This is an internal technical SEO score. An improvement does not guarantee better Google rankings.'};}
module.exports={improvement};
