// Match the build's SHA-256 first eight bytes. Never rewrite a user file or SDK URL.
export function toyAudioPath(path:string,base64:string|undefined){
  if(!base64||!(/^(ost\/\d+\.mp3|sfx\/[\w./-]+\.wav)$/.test(path)))return path;
  const token=Array.from(atob(base64).slice(0,8),s=>s.charCodeAt(0).toString(16).padStart(2,"0")).join("");
  return path.replace(/(\.[^./]+)$/,"."+token+"$1");
}
