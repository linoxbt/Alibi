# Gate 2: put alibi-sanctions live and register it

Gate 2 passes when `alibi-sanctions` is hosted, registered by you, and marked `approved` by the network. Steps marked **you** need an account, a key or a signature, so the coding agent does not do them.

## 1. Host it on Railway (you)

1. Railway: New Project, Deploy from GitHub repo, `linoxbt/Alibi`, branch `claude/keen-ride-3a0ad1`.
2. `railway.json` in the repo sets the build (`npm ci && npm run lists`), the start command (`npm start`) and the health check (`/health`). You do not need to type them.
3. Variables: set `CONTACT_UA` to `Alibi/1.0 (<a contact address you are happy to share with list publishers>)`. The SEC refuses downloads without a contact. Leave `PORT` unset; Railway sets it.
4. Settings: turn Serverless off. A miner that sleeps fails the network's test.
5. Settings, Networking: Generate Domain. A custom domain is better if you have one, because the address goes into the registration and is hard to change.
6. Set a usage limit on the account. The server holds about 520 MB of memory with all lists loaded, measured on 27 December. During the daily refresh it briefly holds two copies.

Check it from any browser:

- `https://<domain>/health` answers `"ok":true` with a download time for each list.
- `https://<domain>/sanctions?name=Quillfern%20Bakery%20Ltd` answers `"status":"clear"` with 3 of 3 controls caught.

Send the domain to the coding agent.

## 2. Make the YAML (agent)

```bash
BASE_URL=https://<domain> REPO_URL=https://github.com/linoxbt/Alibi npm run yaml
```

The agent commits `yaml/alibi-sanctions.yaml` only, pushes, and gives you the commit hash. The other miners are not built, so their YAML stays out of the repo.

## 3. Register (you)

The repo must be public first: the network reads the YAML from GitHub.

Dry run. It checks the hosted YAML matches, the intent, that the slug is free, and the bond, and sends nothing:

```bash
YAML_BASE=https://raw.githubusercontent.com/linoxbt/Alibi/<commit>/yaml node --env-file=.env.local scripts/register.mjs alibi-sanctions
```

If the dry run passes, send it:

```bash
YAML_BASE=https://raw.githubusercontent.com/linoxbt/Alibi/<commit>/yaml node --env-file=.env.local scripts/register.mjs alibi-sanctions --send
```

This writes `evidence/registrations/alibi-sanctions.json`. Commit it.

## 4. Wait for the network's test

About 10 to 15 minutes after registration the node asks up to 5 questions. At least 60% must pass and at most 40% may go unanswered. Check the result with the miner id from the registration file:

```bash
curl -s https://devnode.telegraphprotocol.com/api/miners/<id>/validation
```

`approved` passes gate 2. `inconclusive` does not count against you. If it is `rejected`, send the response to the agent. The fix goes out with `--update <id> --send`, never a second registration. A second rejection for the same reason is a stop-and-ask.
