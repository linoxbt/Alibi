# Reads each line of script.json with Kokoro-82M (voice af_heart) and writes vo.wav plus timeline.json,
# which the stage reads for scene and caption timing. voices.bin holds af_heart as an npz array.
import json, numpy as np, soundfile as sf, sys
from kokoro_onnx import Kokoro
LEAD, LINE_GAP, SPEED = 2.2, 0.38, 0.97
# usage: python vo.py <folder with model.onnx and voices.bin> [output folder]
md = sys.argv[1]; out = sys.argv[2] if len(sys.argv) > 2 else '.'
k = Kokoro(f'{md}/model.onnx', f'{md}/voices.bin')
script = json.load(open('script.json')); sr = 24000; parts = [np.zeros(int(LEAD * sr))]; t = LEAD; scenes = []
for sc in script:
    entry = {'id': sc['id'], 'start': round(t, 3), 'lines': []}
    for i, line in enumerate(sc['lines']):
        a, sr = k.create(line, voice='af_heart', speed=SPEED, lang='en-us')
        keep = np.where(np.abs(a) > 0.001)[0]; a = a[keep[0]:keep[-1] + 1]  # trim silence at both ends
        entry['lines'].append({'text': line, 'start': round(t, 3), 'end': round(t + len(a) / sr, 3)})
        parts.append(a); t += len(a) / sr
        g = LINE_GAP if i < len(sc['lines']) - 1 else sc['gap']
        parts.append(np.zeros(int(g * sr))); t += g
    entry['end'] = round(t, 3); scenes.append(entry)
sf.write(f'{out}/vo.wav', np.concatenate(parts), sr)
json.dump({'total': round(t, 3), 'scenes': scenes}, open(f'{out}/timeline.json', 'w'), indent=1)
print('total', round(t, 2))
