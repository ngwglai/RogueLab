#!/usr/bin/env python3
"""Verify locally decoded project-owned cues; write only the requested QA files."""
import argparse
import array
import hashlib
import json
import math
from pathlib import Path
import re
import subprocess
import sys
import wave

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def pcm(path,channels=1):
    raw=subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-i",str(path),
        "-f","s16le","-ar","44100","-ac",str(channels),"-"],stdout=subprocess.PIPE,check=True).stdout
    values=array.array("h");values.frombytes(raw)
    if sys.byteorder!="little":values.byteswap()
    return values

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("build",type=Path)
    parser.add_argument("receipt",type=Path)
    parser.add_argument("mix",type=Path)
    args=parser.parse_args()
    assert not args.receipt.exists() and not args.mix.exists()
    base=Path(__file__).resolve().parent.parent
    config=(base/"src/core/chapterFeedbackCues.ts").read_text()
    policy=dict((file,float(gain)) for file,gain in re.findall(r'file:"([^"]+)",\s*gain:([.\d]+)',config))
    expected=json.loads((base/"qa/original-feedback/provenance.json").read_text())
    files=expected["files"]
    assert len(files)==8 and set(files)==set(policy)
    root=args.build.resolve()
    assert sorted(x.name for x in root.glob("*.html"))==["chapters-qa.html"]
    assert not (root/"music-cache-sw.js").exists()
    music_source=(base/"src/data/chapterOriginalLoops.ts").read_text()
    loops={chapter:(name,int(size),int(frames),sha) for chapter,name,size,frames,sha in re.findall(
        r'([a-z]+): \{file:"([a-z-]+\.ogg)",bytes:(\d+),frames:(\d+),sha256:"([a-f0-9]{64})"\}',music_source)}
    assert set(loops)=={"forest","cavern","garden","castle"}
    gain=float(re.search(r'CHAPTER_MUSIC_GAIN_CEILING=([.\d]+)',music_source)[1])
    audio_files=sorted(x.relative_to(root).as_posix() for x in root.rglob("*")
                       if x.is_file() and x.suffix.lower() in {".mp3",".wav",".ogg",".flac",".m4a"})
    assert audio_files==sorted(["audio/sfx/"+n+".mp3" for n in files]+["audio/loops/"+v[0] for v in loops.values()])
    actual_loops={}
    for chapter,(name,size,frames,sha) in loops.items():
        path=root/"audio/loops"/name
        assert path.stat().st_size==size and digest(path)==sha
        values=pcm(path,2)
        assert len(values)==2*frames,(chapter,len(values)//2,frames)
        peak=max(abs(x) for x in values)/32768
        seam=[abs(values[c]-values[-2+c]) for c in range(2)]
        regular=sorted(abs(values[i]-values[i-2]) for i in range(2,len(values)))
        p99=regular[int(.99*len(regular))]
        assert max(seam) <= p99,(chapter,seam,p99)
        actual_loops[chapter]={"file":name,"sha256":sha,"bytes":size,"frames":frames,
            "decodedSeconds":frames/44100,"peakDbfs":20*math.log10(peak),
            "seamSeparationLsb":seam,"normalAdjacentP99Lsb":p99,"data":values}
    actual={}
    for name,data in files.items():
        path=root/"audio/sfx"/(name+".mp3")
        assert path.stat().st_size==data["bytes"] and digest(path)==data["sha256"]
        values=pcm(path);peak=max(abs(x) for x in values)/32768
        seconds=len(values)/44100
        assert abs(seconds-data["decodedSeconds"])<=0.002
        assert abs(20*math.log10(peak)-data["decodedPeakDbfs"])<=1
        assert .12<seconds<.8 and 0<peak<.32
        actual[name]={"samples":len(values),"seconds":seconds,"peak":peak,"data":values}
    pics=0
    for folder in sorted((base/"qa/assets").iterdir()):
        for f in folder.rglob("*"):
            if f.is_file() and f.suffix in {".webp",".svg"}:
                same=root/"assets"/f.relative_to(base/"qa/assets")
                assert digest(same)==digest(f),str(f.relative_to(base))
                pics+=1
    # Deliberate audible-only sequence with a crossing warning/hurt, not game timing.
    schedule=[("sample-bow",.07),("sample-blade",.31),("sample-pickup",.52),("sample-level",.75),
              ("sample-danger-warning",1.27),("sample-hurt",1.41),("sample-victory",1.86),("sample-failure",2.68)]
    mix=[0.0]*int(3.45*44100)
    for name,start in schedule:
        at=round(start*44100)
        for i,v in enumerate(actual[name]["data"]):
            mix[at+i]+=v*(.4*policy[name])
    assert max(abs(x) for x in mix)<32767
    worst=sum(sorted((policy[n]*x["peak"] for n,x in actual.items()),reverse=True)[:5])
    max_music=max(10**(entry["peakDbfs"]/20)*gain for entry in actual_loops.values())
    assert worst+max_music<1
    # Engineering-only mix sample: original Forest Ogg and the synthetic cue schedule.
    vals=actual_loops["forest"]["data"]
    with_music=[v+(vals[i*2]+vals[i*2+1])*.5*.32*gain for i,v in enumerate(mix)]
    assert max(abs(x) for x in with_music)<32767
    out=array.array("h",map(round,with_music))
    if sys.byteorder!="little":out.byteswap()
    with wave.open(str(args.mix),"wb") as w:
        w.setnchannels(1);w.setsampwidth(2);w.setframerate(44100);w.writeframes(out.tobytes())
    receipt={
      "validatedOriginalAssets":len(files),"mp3Bytes":sum(f["bytes"] for f in files.values()),
      "exactPrivateArtFiles":pics,"onlyEntry":"chapters-qa.html","legacyAudioOrWorker":False,
      "clipMetrics":{n:{k:v for k,v in x.items() if k!="data"} for n,x in actual.items()},
        "exactOriginalLoops":{n:{k:v for k,v in x.items() if k!="data"} for n,x in actual_loops.items()},
        "fiveVoiceWorstCasePeakAtFullGain":worst,"scoreWorstCasePeakAtFullGain":max_music,
        "combinedTheoreticalHeadroomDb":-20*math.log10(worst+max_music),
        "auditMixPeakAt40PercentSfx32PercentMusic":max(abs(x) for x in with_music)/32768,
      "auditMixSha256":digest(args.mix),"hardwareOrLiveBrowserListening":False,
    }
    args.receipt.write_text(json.dumps(receipt,indent=2)+"\n")
    print(json.dumps(receipt))
if __name__=="__main__":main()
