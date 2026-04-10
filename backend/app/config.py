from typing import Optional

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """环境变量与 .env 见 backend/.env.example；敏感信息只放本机 .env，勿提交仓库。"""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    default_llm_base_url: str = Field(
        default="http://127.0.0.1:11434/v1",
        description="OpenAI 兼容 API 根路径，须以 /v1 结尾（将请求 {base}/chat/completions）",
    )
    default_llm_model: str = "llama3.2"
    default_llm_api_key: Optional[str] = Field(
        default=None,
        description="服务端默认 LLM 密钥；也可在创建会话时在请求体传入（不推荐把密钥放前端）",
    )
    request_timeout_seconds: float = 120.0


settings = Settings()
