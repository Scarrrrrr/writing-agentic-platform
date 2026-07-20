from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # App
    APP_NAME: str = "novel-agent-platform"
    DEBUG: bool = False
    API_VERSION: str = "v1"

    # Database
    DATABASE_URL: str = "postgresql+asyncpg://novel_user:novel_dev_pass@localhost:5432/novel_platform"
    DB_POOL_SIZE: int = 20
    DB_MAX_OVERFLOW: int = 10

    # Redis
    REDIS_URL: str = "redis://localhost:6379/0"

    # LLM
    LITELLM_DEFAULT_MODEL: str = "deepseek/deepseek-v4-flash"
    OPENAI_API_KEY: str = ""
    ANTHROPIC_API_KEY: str = ""
    DEEPSEEK_API_KEY: str = ""
    EMBEDDING_MODEL: str = "text-embedding-3-small"
    MOCK_LLM: bool = True

    # JWT
    JWT_SECRET: str = "dev-secret-change-in-production"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 1440

    # Frontend
    FRONTEND_URL: str = "http://localhost:3000"

    # Rate Limiting
    RATE_LIMIT_DEFAULT: str = "100/minute"
    RATE_LIMIT_GENERATION: str = "5/minute"
    DAILY_COST_LIMIT_USD: float = 10.0

    model_config = {"env_file": ".env", "extra": "ignore"}


settings = Settings()
