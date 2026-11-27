from fastapi import FastAPI

app = FastAPI(title="Choosy media worker")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
