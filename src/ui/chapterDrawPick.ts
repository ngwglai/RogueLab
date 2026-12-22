import {forestGrowth} from "../core/forestGrowthState";
import {naturalMasteryRun} from "../core/forestMasteryPrivate";
import type {Run} from "../core/types";

type DrawPickContext=Readonly<{
  busy:boolean;current:Run|undefined;choose:(id:string)=>boolean;paint:()=>void;
  preview?:(slot:number)=>void|Promise<unknown>;
}>;
/** One native option button. Its immutable rendered-slot identity becomes stale
 * once a draw is replaced, even if another option at that index has the same ID. */
export function chapterDrawPick(rendered:Run,id:string,index:number,read:()=>DrawPickContext){
  const renderedChoices=rendered.choices;
  let inFlight=false,consumed=false;
  return async()=>{
    if(inFlight||consumed)return;
    const {busy,current,choose,paint,preview}=read();
    if(busy||current!==rendered||rendered.phase!=="upgrade"||
       rendered.choices!==renderedChoices||renderedChoices[index]!==id)return;
    inFlight=true;
    try{
      if(id==="star_cut"){
        const draw=forestGrowth(rendered)?.offers;
        if(preview&&naturalMasteryRun(rendered)&&draw?.polarity==="positive"&&!draw.privateCutSpent)
          await preview(index);
        return; // Never dispatch Star Cut as an ordinary native reward.
      }
      if(choose(id)){consumed=true;paint();}
    }finally{inFlight=false;}
  };
}
