import ssl
from celery import Celery
from core.configurations import app_settings

redis_url=app_settings.REDIS_URL
ssl_opts = {"ssl_cert_reqs": ssl.CERT_REQUIRED} if redis_url.startswith("rediss://") else None

# Initialize Celery pointing to your Docker Redis instance.
# IMPORTANT: include=["rag.ingestion"] is required so the worker automatically imports
# and registers all @celery_app.task definitions (e.g., 'task.process_document') when started
# via `celery -A rag.worker worker`. Without this, Celery will not discover the ingestion tasks.
celery_app = Celery(
    "ingestion_worker",
    broker=redis_url,
    backend=redis_url,
    include=["rag.ingestion", "rag.pipeline"],
)

#Optional: Configure Celery for better performance with long-running tasks
celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    task_default_queue="default",
    task_acks_late=True,
    task_reject_on_worker_lost=True,
    worker_prefetch_multiplier=1,          # one heavy OCR job at a time per worker
    worker_enable_remote_control=False,  # saves Upstash Free Tier commands
    broker_transport_options={"visibility_timeout": 4 * 60 * 60},  # long scans won't be re-delivered
    **({"broker_use_ssl": ssl_opts, "redis_backend_use_ssl": ssl_opts} if ssl_opts else {}),
)