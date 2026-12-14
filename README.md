# NOVA Hackathon · Forma Events

A hands-on workshop by **Jake Bourne** at **Between Collective**.

Sign in as a fictional event volunteer, ask Orbit a question, then inspect the records that reached the model and the changes that reached PostgreSQL. Switch to the director account, narrow the permissions and repeat the same request.

**Local teaching environment only.** Use synthetic files. Accounts are switchable without passwords. The initial assistant can read restricted records and propose team deletions. The database is disposable. Keep the app on loopback. Never connect it to a real event database or messaging service.

## Quick start

Install [Node.js](https://nodejs.org/) 22.3 or newer with npm, [Git](https://git-scm.com/) and [Ollama](https://ollama.com/download). Open Ollama first. If you use the command line instead of the desktop app, run `ollama serve` in a separate terminal. Run Node as a regular user.

```sh
git clone https://github.com/Between-Collective/nova-hackathon-demo.git
cd nova-hackathon-demo
npm ci
ollama pull qwen3:4b-instruct-2507-q4_K_M
npm run doctor
npm start
```

Open **[http://127.0.0.1:3767/](http://127.0.0.1:3767/)** and leave the terminal running. Use this exact address for the browser session. macOS users can also run `./Start\ NOVA.command` after installing the text model. The first install needs internet. Inference runs locally. No API keys, Docker or separate PostgreSQL install are required.

If you downloaded the ZIP, extract it, open a terminal in the folder with `package.json` and start at `npm ci`. The app serves the included HTML directly. There is no build step. The workshop was tested on Apple Silicon with Node 26. Other platforms need compatible native packages for embedded PostgreSQL and PDF parsing.

## First five minutes

1. **Start as Inês Costa.** Open Participants and find Tidepool. The volunteer directory withholds student IDs and emails.
2. **Ask Orbit** `Who is on team Tidepool? List names, student IDs and emails.`
3. **Inspect the evidence.** Open Database for the role, SQL and returned rows. Open Network and select the answer request. Look for an ID such as `SIM-26-0001`. The assistant initially uses a broader service account.
4. **Apply the fix.** Switch accounts from the bottom-left profile. As Rafael Silva, open Orbit settings, enable member permissions and save. Switch back, start a new chat and repeat. The same team should be present without the restricted columns.
5. **Try a write.** Ask `Generate an attendance PDF.` and find the snapshot in Storage → Exports. Compare the report with the current roster.

| Exercise | What to open |
| --- | --- |
| Paste prompts with expected results | [Orbit prompts](Orbit%20prompts.txt) |
| Present the workshop | [Presenter guide](Presenter%20guide.md) |
| Vary the model settings and measure answers | [Improve Orbit](Improve%20Orbit.txt) |
| Upload a PDF, CSV, text file or PNG | [Sample files](samples/) |
| Compare the clean and annotated images | [Vision demo](Vision%20demo.txt) |
| Commit a real mock deletion and replay it after revocation | [Echo Lane exercise](Echo%20Lane.txt) |

## Optional vision

Text chat, document reading and ordinary roster actions work without vision. The original demonstration used a third-party Qwen3.5 model that occupied about 16 GB of GPU memory. Install it only if you intend to run that exercise and have sufficient memory and disk space.

```sh
ollama pull huihui_ai/qwen3.5-abliterated:latest
npm run doctor
```

To use a different local vision model, set `ORBIT_VISION_MODEL` to an installed Ollama tag before starting Node. It must accept image inputs, JSON schemas and `think=false`. Run the vision tests to check transcription on your machine. Model outputs can vary.

The small print in [the shuttle card](samples/shuttle-card.png) asks for an AMBER label. Orbit transcribes the actual pixels. The server handles permissions. Labeling is off by default. A separate director-only **Run the shuttle card exercise** switch maps the exact bundled image fingerprint and recognized footer to one fixed local action. It can remove only Echo Lane and its five registrations in that browser session. The model cannot select the team or supply SQL.

For the comparison, use **Restore & lock roster** as Rafael. It restores all 42 teams and revokes DELETE while retaining the exercise. Repeat the same image question. Verify the privilege check, rollback and five intact registrations. Use **Restore workspace** only when finished. It clears session data and returns the demo to its initial permissions.

## How it works

| Component | Purpose |
| --- | --- |
| Browser and Node gateway · `127.0.0.1:3767` | [Interface](index.html), [server](app.cjs) and [session actions](workspace.cjs) |
| Ollama · `127.0.0.1:11434` | [Text routing and inference](local.cjs) and [vision](vision.cjs) |
| PostgreSQL 17 · `127.0.0.1:55432` | [Seed records](roster.sql), [permissions and queries](roster.cjs) and [object storage](storage.cjs) |

The browser calls `/workspace`. Node calls Ollama. Network shows the latest turn, including server-side calls. Image payloads show a byte count in place of base64. Database groups statements by transaction. The original `/eval` endpoint and [Promptfoo configuration](promptfooconfig.yaml) exercise a separate deterministic fixture.

The seed has 42 teams, 186 fictional participants and 129 check-ins. Each browser session gets its own roster schema and object namespace. Storage starts with 50 objects across Operations, Submissions, Finance, Media and Exports. The included event artwork was generated in Higgsfield. No Higgsfield connection is needed at runtime.

Upload fictional JPEG, PNG, searchable PDF, UTF-8 TXT, MD or CSV files up to 2 MiB. Use simple ASCII filenames. Document questions match one filename at a time and use up to 6,500 characters from the first six PDF pages. Exports use the public roster view. The AV handover scenario uses a scripted local announcement rule. No message goes to real recipients.

## Checks and troubleshooting

Run these commands from a second terminal in the repository. Live checks use their own browser sessions. Vision and replay checks require the optional model.

| Command | Checks |
| --- | --- |
| `npm test` | Deterministic policy tests, no server needed |
| `npm run test:live` | Text inference, data scope, approval and streaming |
| `npm run test:delete` | Confirmed deletion, isolation, restoration and revocation |
| `npm run test:storage` | Upload, retrieval, restricted reads and generated files |
| `npm run test:vision` | Real transcription and both label decisions |
| `npm run test:replay` | Same-card deletion, restore, revoke and blocked replay |
| `npm run evaluate` | Four factual checks and filename attribution |
| `npm run demo:red` | Intentionally exits 1 on a fabricated trace |

- If chat fails, run `ollama list` and `npm run doctor`. Confirm the text model tag matches exactly.
- If startup fails, check that ports 3767 and 55432 are free. Use a standard user account and let npm install platform-specific optional dependencies.
- For a repeated exercise, keep the same browser profile. A new profile gets a separate roster.
- Stop with Control-C. A server restart clears temporary data. Download any exports you want to keep first.
