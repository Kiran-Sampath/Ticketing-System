import atexit
import os
from functools import lru_cache
from pathlib import Path

import psycopg
from databricks.sdk import WorkspaceClient
from dotenv import load_dotenv
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool


load_dotenv(Path(__file__).resolve().parent.parent / ".env")

class DatabaseConfigurationError(RuntimeError):
    """Raised when required Lakebase runtime configuration is unavailable."""


@lru_cache
def _required_environment(name: str) -> str:
    value = os.getenv(name)
    if not value:
        raise DatabaseConfigurationError(
            f"Missing required Lakebase environment variable: {name}"
        )
    return value


@lru_cache
def _workspace_client() -> WorkspaceClient:
    return WorkspaceClient()


class LakebaseOAuthConnection(psycopg.Connection):
    """Create each PostgreSQL connection with a fresh Databricks OAuth token."""

    @classmethod
    def connect(cls, conninfo: str = "", **kwargs):
        endpoint_name = _required_environment("ENDPOINT_NAME")
        credential = _workspace_client().postgres.generate_database_credential(
            endpoint=endpoint_name
        )
        kwargs["password"] = credential.token
        return super().connect(conninfo, **kwargs)


@lru_cache
def get_connection_pool() -> ConnectionPool:
    """Return a lazily created connection pool for the attached Lakebase resource."""
    conninfo = psycopg.conninfo.make_conninfo(
        dbname=_required_environment("PGDATABASE"),
        user=_required_environment("PGUSER"),
        host=_required_environment("PGHOST"),
        port=os.getenv("PGPORT", "5432"),
        sslmode=os.getenv("PGSSLMODE", "require"),
        application_name=os.getenv("PGAPPNAME", "resolve-support-app"),
    )

    pool = ConnectionPool(
        conninfo=conninfo,
        connection_class=LakebaseOAuthConnection,
        kwargs={"row_factory": dict_row},
        min_size=0,
        max_size=10,
        timeout=10,
        open=False,
    )
    pool.open()
    return pool


def check_database_connection() -> bool:
    """Execute a minimal query to verify authenticated Lakebase access."""
    with get_connection_pool().connection() as connection:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1 AS connected")
            result = cursor.fetchone()
            return bool(result and result["connected"] == 1)


def close_connection_pool() -> None:
    """Close worker threads cleanly when the application process exits."""
    if get_connection_pool.cache_info().currsize:
        get_connection_pool().close()


atexit.register(close_connection_pool)
