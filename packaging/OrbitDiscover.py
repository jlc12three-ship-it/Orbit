"""Validate the product-owned stable installer and its own private portable channel."""
import json
import re
import sys
from pathlib import Path

def version(s):
    if not isinstance(s,str) or not re.fullmatch(r"(?:0|[1-9][0-9]{0,4})\.(?:0|[1-9][0-9]{0,4})\.(?:0|[1-9][0-9]{0,4})",s):
        raise ValueError("Invalid Orbit version")
    parts=tuple(map(int,s.split(".")))
    if max(parts)>65534:raise ValueError("Orbit version out of range")
    return parts

def discover(upstream,private):
    if upstream.get("draft") is not False or upstream.get("prerelease") is not False:
        raise ValueError("Orbit source release is not stable")
    tag=upstream.get("tag_name","")
    if not isinstance(tag,str) or not tag.startswith("v"):raise ValueError("Unexpected Orbit source tag")
    v=tag[1:];numbers=version(v)
    expected=f"Orbit-Setup-{v}.exe"
    assets=[a for a in upstream["assets"] if a.get("name")==expected]
    if len(assets)!=1:raise ValueError("Missing or ambiguous Orbit installer")
    a=assets[0]
    if a.get("state")!="uploaded" or type(a.get("size")) is not int or not 1_000_000<=a["size"]<=1_073_741_824 or not re.fullmatch(r"sha256:[a-f0-9]{64}",a.get("digest") or ""):
        raise ValueError("Missing verified upstream installer identity")
    if a.get("browser_download_url")!=f"https://github.com/jlc12three-ship-it/Orbit/releases/download/v{v}/{expected}":
        raise ValueError("Unexpected upstream source URL")
    # 0.36.80 is already published in the old private Astropatch mirror.
    # Do not publish a separately packed duplicate version.
    if numbers<=version("0.36.80"):
        return {"publish":"false","version":v,"sha256":a["digest"][7:],"size":str(a["size"])}
    for r in private:
        t=r.get("tag_name","")
        if r.get("draft") is not False or r.get("prerelease") is not True or not isinstance(t,str) or not t.startswith("orbit-v"):continue
        try:prior=version(t[7:])
        except ValueError:continue
        if prior>=numbers:
            compatible=[a for a in r.get("assets",[]) if a.get("name")==f"Orbit-{t[7:]}.zip" and a.get("state")=="uploaded" and type(a.get("size")) is int and 0<a["size"]<=1_073_741_824 and re.fullmatch(r"sha256:[a-f0-9]{64}",a.get("digest") or "")]
            if len(compatible)==1:return {"publish":"false","version":v,"sha256":a["digest"][7:],"size":str(a["size"])}
            raise ValueError("A matching or newer private release exists but is not a complete package; investigate without overwriting")
    return {"publish":"true","version":v,"sha256":a["digest"][7:],"size":str(a["size"])}

if __name__=="__main__":
    result=discover(json.loads(Path(sys.argv[1]).read_text()),json.loads(Path(sys.argv[2]).read_text()))
    print("Orbit upstream version:",result["version"],"publish needed:",result["publish"])
    with open(sys.argv[3],"a",encoding="utf-8") as out:
        for key,value in result.items():out.write(f"{key}={value}\n")

