import logging

from fastapi import FastAPI
from fastapi_pagination import add_pagination
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager


from core.configurations import app_settings
from core.file_storage import install_upload_limit
from core.openapi_categories import setup_category_dropdown
from agents.checkpointer import init_checkpointer, close_checkpointer

from api.views import (
    document_views,
    locator,
    authentication,
    category_views,
    chat_view,
    search_views,
    dashboard,
    archive_review_views,
    search,
)
from api.views.developer import database_health
from api.views.admin import (
    user_management,
    admin_dashboard,
    admin_audit,
    office_settings,
)

@asynccontextmanager
async def lifespan(app:FastAPI):
    if app_settings.CHAT_LEGACY_MAX_CONVERSATION_ID is None:
        logging.getLogger(__name__).error("CHAT_LEGACY_MAX_CONVERSATION_ID is unset. Conversation history is restricted.")
    await init_checkpointer()
    yield
    await close_checkpointer()
    



app = FastAPI(title="Document Archiving system with Semantic Retrieval System", lifespan=lifespan)

origins = [origin.strip() for origin in app_settings.CORS_ORIGINS.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

app.include_router(authentication.router, prefix="/api")
app.include_router(user_management.router, prefix="/api")
app.include_router(admin_dashboard.router, prefix="/api")
app.include_router(admin_audit.router, prefix="/api")
app.include_router(database_health.router, prefix="/api")
app.include_router(office_settings.router, prefix="/api")
app.include_router(office_settings.branding_router, prefix="/api")
app.include_router(locator.router, prefix="/api")
app.include_router(document_views.router, prefix="/api")
app.include_router(search.router, prefix="/api")
app.include_router(search_views.router, prefix="/api")
app.include_router(category_views.router, prefix="/api")
app.include_router(chat_view.router, prefix="/api")
app.include_router(dashboard.router, prefix="/api")
app.include_router(archive_review_views.router, prefix="/api")


add_pagination(app)
setup_category_dropdown(app)
install_upload_limit(app, app_settings.MAX_UPLOAD_BYTES)
