from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """App settings, read from environment variables (prefix RIPPLE_)."""

    model_config = SettingsConfigDict(env_prefix="RIPPLE_", env_file=".env", extra="ignore")

    environment: str = "development"
    # Comma-separated list of browser origins allowed to call the API.
    cors_origins: str = "http://localhost:3100,http://127.0.0.1:3100"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
