# The demo video

`demo/alibi-demo.mp4` runs 3 minutes 56 seconds, at 1920 by 1080 and 30 frames a second, with a narrator, music, sound effects and captions. It was made on 1 January 2027. It is also on YouTube: https://youtu.be/j5O_9TqUGYw

## How it was made

- **Pictures.** `demo/make/stage.html` and `stage.js` draw every frame from the time alone, so each frame comes out the same on every render. Playwright saves the frames and ffmpeg encodes them. The screens of the app are screenshots of https://alibi.linoxbt.tech taken the same day by `shoot.cjs`. Every answer in them came from the live service, with nothing edited.
- **Voice.** The narrator is `af_heart` from Kokoro-82M, an open text-to-speech model under the Apache 2.0 licence, run on this machine by `vo.py`. It reads `script.json` and writes the timing the captions follow. The `timeline.json` in `demo/make` is the exact timing the video used; a fresh run of `vo.py` lands within 0.04 seconds per line of it (measured: 0.025 seconds on average).
- **Music and sound effects.** `audio.py` makes them in code, with numpy and scipy. There are no bought or downloaded sound packs: paid packs cost money, and the project rules say to ask before spending. The music is a 96 beats a minute bed in A minor that adds drums and an arpeggio as the story builds. It drops under the voice by about 9 dB while the narrator speaks. The 218 sound effects fall on the cue times the stage lists (`cues.json`). The final mix is -14 LUFS, the level most video sites play at.
- **Fonts.** Familjen Grotesk, Inter and JetBrains Mono, all under the SIL Open Font License, the same faces as the live page.

To build it again from `demo/make/`: run `python3 data.py`, then `node render.cjs 0 7075 video.mp4`, then `python audio.py` (it needs `vo.wav` from `vo.py`). Finally, join the picture and the sound with ffmpeg.

## What it says

Every number it says has a proof file:

| Said in the video | Proof |
| --- | --- |
| Apple paid OFAC $466,912 in 2019 after "SIS d.o.o." and "SIS DOO" did not match | https://ofac.treasury.gov/media/25931/download |
| Acme Trading Ltd: clear, 3 of 3 planted entries caught, harmless entry left alone | screenshot from the live page, 1 January |
| Karner doo Ljubljana: found as KARNER D.O.O. LJUBLJANA on the US OFAC SDN list | screenshot from the live page, 1 January |
| 16 of 22 checks approved by the network and filed as entries | `evidence/registrations/`, `evidence/submission/receipts/` |
| 315 of 320 right on the live rerun, 0 wrong, 5 refusals | `evidence/quality/live-all-2027-01-01-after-fix.json` |
| 506 of 506 uptime checks answered within 8 seconds | `evidence/availability/uptime-2027-01-01.json` |
| 142 tests pass | `evidence/quality/tests-2027-01-01.json` |

## The narration

| Time | Scene | Words |
| --- | --- | --- |
| 0:02 | Question | An AI agent asks a simple question. Is this company on a sanctions list? The answer comes back. No match. Clear. But the agent cannot see one thing. Did the check actually look? Would it have found the name, if the name was there? |
| 0:16 | Title | This is Alibi. |
| 0:21 | The Apple case | In 2019, Apple paid the US Treasury $466,912. Its screening tool had cleared a company that was on the sanctions list. The list wrote the name as SIS d.o.o. Apple's records wrote SIS DOO. The tool compared the two, saw no match, and said clear. The list was fine. The check could not have found the name, and nobody knew. |
| 0:48 | What Alibi is | Alibi is 22 public checks for AI agents, on the Telegraph network. Sanctions lists. Company registries. DNS and TLS. Vulnerability scores. Wallet balances. Storm alerts. Every one of them keeps one rule. Before it says nothing was found, it proves, in the same run, that it could have found something. |
| 1:09 | The rule | With every question, the check picks three entries that it knows are in the source: the planted controls. It adds one harmless entry that should never match. All four go into the same lookup as your question, in a shuffled order, so the lookup cannot tell which one is yours. If all three planted entries are found and the harmless one is left alone, the check may say clear. If any control is missed, it says cannot clear, and tells you why. It never turns "I could not check" into false. |
| 1:45 | The app | You can run every check yourself at alibi.linoxbt.tech. The menu holds all 22 checks in five groups. Each one opens on its own page, with its route, its intent and the network's verdict. |
| 2:00 | Sanctions | Acme Trading Limited, against five lists from the US, the UN, the UK and the EU: clear, with 3 of 3 planted entries caught and the harmless entry left alone. Then Karner doo Ljubljana, a name on the list typed without its dots: found, on the US list. |
| 2:25 | More checks | A DNS lookup for github.com finds its mail record, with 3 of 3 controls caught. A CVE score comes back as 10 out of 10; when the national database does not answer, the check reads its second source. A storm check for Miami finds no active alert, after catching three zones that do have one. |
| 2:49 | The reply | Every answer has the same shape: the intent's own fields, a status (found, clear or cannot clear), one plain sentence, and the alibi with the source and its date, the controls, the seed and the time taken. No AI model writes any of it. |
| 3:11 | Proof | The numbers in the table above, and that every number has a proof file in the repository, including the points lost. |
| 3:44 | Close | When Alibi says clear, it shows you why you can believe it. |

The narration reads the numbers out in words and spells out letters (S I S, D O O) so the voice model says them right. The captions show them as written.

## What it leaves out

The side by side with other entrants' sanctions and transaction miners, planned in `docs/SPEC.md` section 14, is not in the video. It was never measured (the scorecard row says "not measured"), so the video does not claim it. The broken matcher is not shown either. The hosted service has no switch for it, and its refusal is proved by `evidence/quality/sanctions.json`.
