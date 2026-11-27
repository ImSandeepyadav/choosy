# Choosy media worker

FastAPI service for media processing. Right now it only has `GET /health` and **the app doesn't use it**: blurred photo copies are made on the phone at upload (D-019), and media is served through signed URLs. It stays for server-side media checks later (length, face match, content; see `docs/backlog.md`).

## Run

```sh
cd worker
cp .env.example .env    # service role key goes here, never in apps/mobile
python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt
uvicorn app.main:app --reload
```

Check it: `curl localhost:8000/health` → `{"status":"ok"}`. Add `--port 8787` to match the setup checks.

## System dependencies

- **ffmpeg** is needed from Module 3: `brew install ffmpeg`.
