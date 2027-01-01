# Builds data.js for the stage: the voiceover timing, the logo and the screenshot element boxes.
import json
tl = json.load(open('timeline.json')); logo = open('../../docs/img/alibi-lockup-dark.svg').read(); boxes = json.load(open('shots/boxes.json'))
open('data.js', 'w').write('window.TL=' + json.dumps(tl) + ';\nwindow.LOGO=' + json.dumps(logo) + ';\nwindow.BOXES=' + json.dumps(boxes) + ';\n')
