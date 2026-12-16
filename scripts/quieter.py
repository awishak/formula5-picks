# Scale a 16-bit WAV by a factor. Used to turn a song down in the file itself,
# because an iPhone ignores audio.volume.
#   python3 scripts/quieter.py in.wav out.wav 0.75
import sys, wave, array

src, dst, k = sys.argv[1], sys.argv[2], float(sys.argv[3])
with wave.open(src, "rb") as w:
    params = w.getparams()
    if params.sampwidth != 2:
        sys.exit("expected 16-bit samples")
    a = array.array("h")
    a.frombytes(w.readframes(params.nframes))
out = array.array("h", (int(s * k) for s in a))
with wave.open(dst, "wb") as w:
    w.setparams(params)
    w.writeframes(out.tobytes())
print(f"{len(a)} samples scaled by {k}")
