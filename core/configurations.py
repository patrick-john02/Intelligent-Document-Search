from typing import Literal
from pydantic_settings import BaseSettings, SettingsConfigDict
from dotenv import load_dotenv 
# from langchain_ollama.chat_models import ChatOllama
from langchain_groq.chat_models import ChatGroq
from langchain_google_genai.chat_models import ChatGoogleGenerativeAI
from langchain_ollama import OllamaEmbeddings
from rag.cloudflare_embedding import CloudflareWorkersAIEmbeddings
import os

load_dotenv()

from pydantic import Field


class AppSettings(BaseSettings):
    TOOLS_SOURCE: Literal["local", "mcp"] = "local"
    RESEARCHER_TOOLS_SOURCE: Literal["local", "mcp"] | None = None
    DOC_ANALYSIS_TOOLS_SOURCE: Literal["local", "mcp"] | None = None
    # Where the archive review checks for duplicates. The chat detect_duplicates tool stays local.
    DUPLICATES_SOURCE: Literal["local", "mcp"] = "local"
    MCP_URL: str = "http://127.0.0.1:8001/mcp"
    MCP_PRIVATE_KEY_FILE: str | None = None
    MCP_ISSUER: str = "ids"
    DATABASE_URL: str
    CORS_ORIGINS: str
    POSTGRES_USER: str
    POSTGRES_PASSWORD: str
    POSTGRES_DB: str    
    POSTGRES_PORT: int
    HOST: str

    REDIS_URL: str = "redis://localhost:6379/0"
    
    GROQ:str
    GROQ_MODEL: str = "qwen/qwen3-32b"
    GROQ_VISION_MODEL: str = "meta-llama/llama-4-scout-17b-16e-instruct"
    
    GOOGLE_API_KEY:str
    GEMINI_MODEL: str = "gemini-3.1-flash-lite"
    
    # Ollama is still needed: the reranker (rag/reranker.py) and the classifier's
    # embedding tier (rag/classification/embedding_tier.py) run on it.
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    # LLM_MODEL: str = "qwen3:8b"
    # VISION_LLM: str = "qwen2-vl:7b"
    EMBEDDING_MODEL: str = "nomic-embed-text"

    # Switch: "ollama" (nomic, 768 dims) or "cloudflare" (Qwen3, 1024 dims).
    # Re-embed the stored vectors BEFORE switching, or search breaks (768 vs 1024).
    EMBEDDING_PROVIDER: str = "ollama"
    CLOUDFLARE_EMBEDDING_MODEL: str = "@cf/qwen/qwen3-embedding-0.6b"
    CLOUDFLARE_ACCOUNT_ID: str = ""     # empty defaults: the app still starts in "ollama" mode without keys
    CLOUDFLARE_API_TOKEN: str = ""
    RERANKER_PROVIDER: str = "ollama"
    CLOUDFLARE_RERANKER_MODEL: str = "@cf/baai/bge-reranker-base"


    # EMBEDDING_TOKENIZER: str = "nomic-ai/nomic-embed-text-v1.5"
    EMBEDDING_TOKENIZER: str = "Qwen/Qwen3-Embedding-0.6B"
    RERANKER_MODEL: str = "qwen2.5:1.5b-instruct"
    RERANKER_ENABLED: bool = True
    RERANKER_CANDIDATE_POOL: int = 20
    RERANKER_TOP_K: int = 5
    DOCUMENT_PATH: str = "./documents/"
    CHAT_LEGACY_MAX_CONVERSATION_ID: int | None = Field(default=None, ge=0)
    MAX_UPLOAD_BYTES: int = Field(default=50 * 1024 * 1024, gt=0)

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    
app_settings = AppSettings()

ollama_host = app_settings.OLLAMA_BASE_URL.replace("/v1", "").rstrip("/")
ollama_url = ollama_host

# chat_model = ChatOllama(
#     model=app_settings.LLM_MODEL,
#     base_url=ollama_host,
#     temperature=0.1
# )

chat_model = ChatGroq(
    model=app_settings.GROQ_MODEL,
    api_key=app_settings.GROQ,
    temperature=0.1,
    reasoning_effort="low",   # gpt-oss: fewer hidden reasoning tokens
    max_tokens=1024,          # cap completion size for Groq 8k TPM limit
    max_retries=1,            # fail fast instead of silent long backoff
    timeout=20,
)



supervisor_model = ChatGoogleGenerativeAI(
    model=app_settings.GEMINI_MODEL,
    api_key=app_settings.GOOGLE_API_KEY,
    temperature=0.1, #indicates a highly deterministic, precise, and conservative output setting
    reasoning_effort="low",
    max_tokens=2048, #enough headroom for cited markdown answers
    max_retries=1,
    timeout=20,
)

vision_model = ChatGroq(
    model=app_settings.GROQ_VISION_MODEL,
    api_key=app_settings.GROQ,
    temperature=0.1
)
# vision_model = ChatOllama(
#     model=app_settings.VISION_LLM,
#     base_url=ollama_host,
#     temperature=0.1
# )



class NomicOllamaEmbeddings(OllamaEmbeddings):
    document_prefix: str = "search_document: "
    query_prefix: str = "search_query: "
    
    def embed_documents(self, texts: list[str])->list[list[float]]:
        return super().embed_documents([self.document_prefix + t for t in texts])
    
    def embed_query(self, text:list[str])->list[list[float]]:
        return super().embed_documents([self.query_prefix + text])[0]
    
    async def aembed_documents(self, texts:list[str])->list[list[float]]:
        return await super().aembed_documents([self.document_prefix + t for t in texts])
    
    async def aembed_query(self, text: str)->list[float]:
        return (await super().aembed_documents([self.query_prefix + text]))[0]


if app_settings.EMBEDDING_PROVIDER.strip().lower() == "cloudflare":
    embedding_model = CloudflareWorkersAIEmbeddings(
        account_id=app_settings.CLOUDFLARE_ACCOUNT_ID,
        api_token=app_settings.CLOUDFLARE_API_TOKEN,
        model=app_settings.CLOUDFLARE_EMBEDDING_MODEL,
    )
else:
    # fallback / rollback: local nomic embeddings on Ollama
    embedding_model = NomicOllamaEmbeddings(
        model=app_settings.EMBEDDING_MODEL,
        base_url=ollama_host,
    )
