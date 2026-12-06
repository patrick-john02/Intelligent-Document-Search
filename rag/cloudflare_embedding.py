import httpx

from langchain_core.embeddings import Embeddings
from core.configurations import app_settings

API_URL = "https://api.cloudflare.com/client/v4/accounts/{account}/ai/run/@cf/qwen/qwen3-embedding-0.6b"
MAX_BATCH=32
DEFAULT_INSTRUCTION = (
    "Given a question about government accounting and archive documents, "
    "retrieve the passages that answer the question"
)

class CloudFlareEmbeddingsError(RuntimeError): 
    """
    Raised when workers AI fails, so the caller sees a clear message instead of bad vectort.
    """


class CloudFlareWokersAIEmbeddings(Embeddings):



    def __init__(
            self, 
            account_id : str, 
            api_tokens: str,
            model: str = "@cf/qwen/qwen3-embedding-0.6b",
            query_instruction: str = DEFAULT_INSTRUCTION,
            timeout: float=30.0,
            max_retries: int=2,
            transport: httpx.BaseTransport | httpx.AsyncBaseTransport | None = None,
        ):

        if not account_id or not api_tokens:
            raise ValueError("Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in .env")

        self.model=model
        self.url = API_URL.format(account_id=account_id, model=model)
        self.query_instruction=query_instruction
        self.timeout=timeout
        self.max_retries=max_retries
        self.transport =transport #only used by test (fake server)

#-----helpers -----

    @staticmethod
    def _clean(texts: list[str])->list[str]:
        #api rejects empty strings, so sends a single space instead.
        return [t if t and t.strip() else " " for t in texts]

    @staticmethod
    def _batches(texts:list[str]):
        for i in range(0, len(texts), MAX_BATCH):
            yield texts[i:i + MAX_BATCH]

    def _document_body(self, batch:list[str])->dict:
        return {"documents":self._clean(batch)}

    def _query_body(self, text:str)->dict:
        return {"queries": self._clean([text]), "instruction": self.query_instruction}

    @staticmethod
    def _parse(response:httpx.Response, expected:int)->list[list[float]]: 
        try:
            payload=response.json()
        except ValueError:
            raise CloudFlareEmbeddingsError(f"Workers AI returned non-JSON (HTTP {response.status_code}).")

        if response.status_code >= 400 or not payload.get("success", False):
            errors = payload.get("errrors") or payload
            raise CloudFlareEmbeddingsError(f"Workers AI error (HTTP {response.status_code}).")


        vectors = (payload.get("result") or {}).get("data")
        if not isinstance(vectors,list) or len(vectors) != expected:
            got = len(vectors) if isinstance(vectors,list) else "none"
            raise CloudFlareEmbeddingsError(f"Workers AI returned {got} vectors, expected {expected}.")
        return vectors


    