import type {Run} from "./types";

// New campaign runs only. Seconds are simulation time, not wall time.
export function growth06(s: Pick<Run,"layout06"|"time">){
 return s.layout06 ? 1+.12*Math.log1p(Math.max(0,s.time)/60) : 1;
}
export function attack06(s: Pick<Run,"layout06"|"time">){
 return s.layout06 ? 3*growth06(s) : 1;
}
export function health06(s: Pick<Run,"layout06"|"time">,boss:boolean){
 return boss ? growth06(s) : attack06(s);
}
