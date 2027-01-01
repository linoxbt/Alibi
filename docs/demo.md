# The demo video

`demo/alibi-demo.mp4`, 2 minutes 10 seconds, 1280 by 720, captions and no sound. It was recorded on 1 January 2027 in a browser driven by Playwright, against the hosted service and the public GitHub repository. Nothing in it is staged: every answer on screen came from the live service at that moment.

What it shows, in order:

1. The page's headline and the rule: 3 planted entries caught and 1 harmless entry left alone before a check may say clear.
2. The Apple case: OFAC's 2019 settlement of $466,912 after a screening tool missed "SIS DOO" because the list wrote "SIS d.o.o." Source: https://ofac.treasury.gov/media/25931/download
3. The sanctions check asked about "Karner doo Ljubljana", which the US list writes as KARNER D.O.O. LJUBLJANA. Answer: found, with 3 of 3 planted entries caught.
4. The same check asked about "Acme Trading Ltd". Answer: clear, with 3 of 3 caught and the harmless entry left alone.
5. The cards for the 22 checks, then a transaction lookup on Base run from the console, with its exhibits.
6. The README scorecard: 16 of 22 past the network's test against a target of 18 (FAIL), the broken matcher refused in 4 of 4 runs, and the points lost.
7. The saved Telegraph MCP record with the account balance before and after.

What it leaves out from the plan in `docs/SPEC.md` section 14: the side by side with other entrants' sanctions and transaction miners. That comparison was never measured (the scorecard row says "not measured"), so the video does not claim it. The broken matcher is shown through its saved proof, not switched on live, because the hosted service has no switch for it.
