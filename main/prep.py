#!/usr/bin/env python3
# references.json.gz -> refs.bin (int32 N, int32 DIM, N*DIM float32, N uint8 labels)
import gzip, json, struct, sys
src = sys.argv[1] if len(sys.argv) > 1 else "references.json.gz"
out = sys.argv[2] if len(sys.argv) > 2 else "refs.bin"
with gzip.open(src, "rt") as f:
    data = json.load(f)
N, DIM = len(data), 14
with open(out, "wb") as o:
    o.write(struct.pack("<ii", N, DIM))
    buf = bytearray(); lab = bytearray(); nf = 0
    for r in data:
        v = r["vector"]; assert len(v) == DIM
        for x in v: buf += struct.pack("<f", float(x))
        b = 1 if r["label"] == "fraud" else 0; nf += b; lab.append(b)
    o.write(buf); o.write(lab)
print(f"wrote {out}: N={N} DIM={DIM} frauds={nf} legit={N-nf}", file=sys.stderr)
