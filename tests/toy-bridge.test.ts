import {afterEach,beforeEach,test,expect,vi} from "vitest";
const st=vi.hoisted(()=>({rev:0,restores:0}));
vi.mock("../src/services/expeditionStorage",()=>({
  readChapterCavernPair:async()=>({campaign:{revision:st.rev},continuation:{},cavern:{},garden:{},castle:{}}),
  restoreToyChapter:async(expected:number,records:{campaign:{revision:number}})=>{if(expected!==st.rev)throw Error();st.rev=records.campaign.revision;st.restores++;}
}));
import {ToyService} from "../src/toy/service";
import {CLOUD_KEY} from "../src/toy/codec";
beforeEach(()=>{st.rev=st.restores=0;const cache=new Map<string,string>();vi.stubGlobal("localStorage",{getItem:(k:string)=>cache.get(k)??null,setItem:(k:string,v:string)=>cache.set(k,v)});});
afterEach(()=>vi.unstubAllGlobals());
function host(){const cloud:Record<string,string>={};
 return {cloud,getUserProfile:vi.fn(async()=>({toyOpenId:"stable-test"})),getCloudStorage:vi.fn(async()=>({...cloud})),setCloudStorage:vi.fn(async(v:Record<string,string>)=>{Object.assign(cloud,v);}),submitScore:vi.fn(async(_v:{board:number;score:number;scoreNote?:string})=>{}),getRankList:vi.fn(async()=>[])};}
test("healthy normal checkpoint and duplicate endless results do not spam leaderboard",async()=>{
 const h=host(),s=new ToyService();await s.enter(h);st.rev=2;await s.checkpoint();expect(h.setCloudStorage).toHaveBeenCalledTimes(1);expect(h.submitScore).not.toHaveBeenCalled();
 await s.checkpoint({wave:8,kills:109});await s.checkpoint({wave:8,kills:109});await s.checkpoint({wave:7,kills:3000});expect(h.submitScore.mock.calls.map(c=>c[0].score)).toEqual([80109]);
 await s.checkpoint({wave:9,kills:1});expect(h.submitScore).toHaveBeenLastCalledWith({board:1,score:90001,scoreNote:"无尽远征"});
});
test("cloud corruption and rate limiting preserve both ends; explicit retry clears throttle",async()=>{
 const h=host(),s=new ToyService();await s.enter(h);st.rev=2;h.cloud[CLOUD_KEY]="not-json";await s.checkpoint();expect(h.setCloudStorage).not.toHaveBeenCalled();expect(st.restores).toBe(0);expect(st.rev).toBe(2);
 delete h.cloud[CLOUD_KEY];h.getCloudStorage.mockRejectedValueOnce({code:307044});await s.checkpoint();expect(s.message).toContain("过于频繁");const n=h.getCloudStorage.mock.calls.length;
 await s.checkpoint();expect(h.getCloudStorage.mock.calls.length).toBe(n);await s.sync("manual");expect(h.setCloudStorage).toHaveBeenCalledOnce();
});
test("after failed leaderboard update retry pins the same pending best; guests never submit",async()=>{
 const h=host(),s=new ToyService();await s.enter(h);h.submitScore.mockRejectedValueOnce(Error("offline"));await s.checkpoint({wave:9,kills:12});await s.sendPending();expect(h.submitScore.mock.calls.map(c=>c[0].score)).toEqual([90012,90012]);
 await s.sendPending();expect(h.submitScore).toHaveBeenCalledTimes(2);
 const guest=new ToyService();h.getUserProfile.mockResolvedValueOnce({toyOpenId:""});await guest.enter(h);await guest.checkpoint({wave:12,kills:1});expect(h.submitScore).toHaveBeenCalledTimes(2);
});
