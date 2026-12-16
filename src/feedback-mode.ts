// Developer previews may submit ordinary feedback only through an explicitly capable native bridge.
export function feedbackMode(previewBuild:boolean,capability:unknown):'simulate'|'ordinary'|'full'|'hidden'{
 if(capability==='feedback-only')return 'ordinary';
 if(previewBuild)return 'simulate';
 return capability===true?'full':'hidden';
}
