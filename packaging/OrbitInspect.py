"""Read the bounded ASAR package index to confirm the actual portable app identity."""
import json,struct,sys
from pathlib import Path

def manifest(path:Path):
    length=path.stat().st_size
    with path.open("rb") as f:
        data=f.read(8)
        if len(data)!=8:raise ValueError("Truncated ASAR pickle")
        size,header_size=struct.unpack("<II",data)
        if size!=4 or not 8<=header_size<=32*1024*1024 or 8+header_size>length:
            raise ValueError("Invalid ASAR index size")
        header=f.read(header_size)
        payload,text_length=struct.unpack_from("<II",header)
        if payload>header_size-4 or not 2<=text_length<=header_size-8:
            raise ValueError("Invalid ASAR index")
        row=json.loads(header[8:8+text_length])
        item=row["files"]["package.json"]
        if item.get("unpacked") or "link" in item or type(item.get("size")) is not int or not 1<=item["size"]<=262144:
            raise ValueError("Invalid Orbit package manifest entry")
        offset=int(item["offset"])
        start=8+header_size+offset
        if offset<0 or start+item["size"]>length:raise ValueError("Orbit manifest outside archive")
        f.seek(start)
        return json.loads(f.read(item["size"]))

def verify(path,version):
    data=manifest(path)
    if data.get("name")!="orbit-desktop" or data.get("version")!=version:
        raise ValueError(f"Orbit app manifest identifies {data.get('name')} {data.get('version')}, expected orbit-desktop {version}")
    return data

if __name__=="__main__":
    verify(Path(sys.argv[1]),sys.argv[2]);print("Verified Orbit ASAR identity",sys.argv[2])

