// The ordinary builds never select these names. Never identify accounts by display name.
let owner = "guest";
export function setToyOwner(hash: string) {
  if (!/^[\da-f]{64}$/.test(hash)) throw Error("无效的 Toy 档案标识。");
  owner = hash;
}
export const toyOwner = () => owner;
export const toyRelease=()=>import.meta.env?.VITE_ROGUELAB_TOY==="1"&&import.meta.env?.VITE_ROGUELAB_TOY_RELEASE==="1";
export const toyScope = (key: string) => (toyRelease()?"starfall-toy-114-earned-":"starfall-toy-114-") + owner + "-" + key;
