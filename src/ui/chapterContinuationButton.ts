type ButtonView=Pick<HTMLButtonElement,"disabled"|"hidden"|"textContent">;
type State={ready:boolean;eligible:boolean;active:boolean;blocked:boolean;label:string};
export function paintChapterContinuationButton(button:ButtonView,state:State){
  button.textContent=state.ready?state.label:"正在读取接续进度…";
  button.hidden=!state.ready||(!state.eligible&&!state.active);
  button.disabled=button.hidden||state.blocked;
}
export const stageChapterContinuationButton=(button:ButtonView)=>
  paintChapterContinuationButton(button,{ready:false,eligible:false,active:false,blocked:true,label:""});
