import os

os.environ["INVESTIQ_PREVIEW"] = "1"
if os.getenv("VERCEL_ENV") == "production" and os.getenv("DATABASE_URL"):
    os.environ.setdefault("INVESTIQ_USE_POSTGRES", "1")
    os.environ.setdefault("INVESTIQ_ENABLE_CLOUD_ACCOUNTS", "1")

from server import app
