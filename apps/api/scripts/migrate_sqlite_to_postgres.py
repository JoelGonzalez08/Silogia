#!/usr/bin/env python3
"""
One-shot data migration utility: SQLite -> PostgreSQL.

Usage:
    python scripts/migrate_sqlite_to_postgres.py \
        --sqlite sqlite:///./silogia.db \
        --postgres postgresql+psycopg://silogia:password@localhost:5432/silogia
"""
import argparse
import os
import sys
from pathlib import Path

from sqlalchemy import create_engine, inspect, text

# Ensure apps/api is on sys.path
API_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(API_ROOT))

from app.core.database import normalize_database_url  # noqa: E402
from app.models.models import Base  # noqa: E402


TABLE_ORDER = [
    "users",
    "session_tokens",
    "conversations",
    "messages",
    "analyses",
    "argument_components",
    "paragraph_analyses",
    "llm_communications",
    "admin_action_logs",
]


def migrate(sqlite_url: str, postgres_url: str, batch_size: int = 500) -> None:
    pg_url = normalize_database_url(postgres_url)
    if not pg_url.startswith("postgresql"):
        raise ValueError("Target URL must be a PostgreSQL connection string.")

    src_engine = create_engine(sqlite_url)
    dst_engine = create_engine(pg_url)

    # Ensure schema exists in PostgreSQL
    Base.metadata.create_all(bind=dst_engine)

    src_inspector = inspect(src_engine)
    dst_inspector = inspect(dst_engine)
    src_tables = set(src_inspector.get_table_names())
    dst_tables = set(dst_inspector.get_table_names())

    with src_engine.connect() as src_conn, dst_engine.begin() as dst_conn:
        for table_name in TABLE_ORDER:
            if table_name not in src_tables or table_name not in dst_tables:
                print(f"[SKIP] Table '{table_name}' missing in source or target.")
                continue

            existing_dst_count = dst_conn.execute(
                text(f'SELECT COUNT(*) FROM "{table_name}"')
            ).scalar_one()
            if existing_dst_count > 0:
                print(
                    f"[SKIP] Target table '{table_name}' already has {existing_dst_count} rows."
                )
                continue

            table_obj = Base.metadata.tables[table_name]
            src_columns = {c["name"] for c in src_inspector.get_columns(table_name)}
            common_columns = [c.name for c in table_obj.columns if c.name in src_columns]

            col_list = ", ".join(f'"{c}"' for c in common_columns)
            rows = src_conn.execute(text(f'SELECT {col_list} FROM "{table_name}"')).mappings().all()

            if not rows:
                print(f"[OK]   Table '{table_name}': 0 rows.")
                continue

            # Cast SQLite 0/1 ints to Python bool for Boolean columns
            bool_cols = {
                c.name
                for c in table_obj.columns
                if c.type.__class__.__name__ == "Boolean"
            }

            payload = []
            for row in rows:
                item = dict(row)
                for bcol in bool_cols:
                    if bcol in item and item[bcol] is not None:
                        item[bcol] = bool(item[bcol])
                payload.append(item)

            for i in range(0, len(payload), batch_size):
                dst_conn.execute(table_obj.insert(), payload[i : i + batch_size])

            # Sync PostgreSQL serial sequence with max(id)
            if "id" in common_columns:
                dst_conn.execute(
                    text(
                        f"SELECT setval(pg_get_serial_sequence('{table_name}', 'id'), "
                        f"COALESCE((SELECT MAX(id) FROM \"{table_name}\"), 1), true)"
                    )
                )

            print(f"[OK]   Migrated {len(payload)} rows into '{table_name}'.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Migrate Silogia data from SQLite to PostgreSQL")
    parser.add_argument(
        "--sqlite",
        default=os.getenv("SQLITE_SOURCE_URL", "sqlite:///./silogia.db"),
        help="Source SQLite URL",
    )
    parser.add_argument(
        "--postgres",
        default=os.getenv("DATABASE_URL", ""),
        help="Target PostgreSQL URL",
    )
    args = parser.parse_args()

    if not args.postgres:
        print("Error: --postgres or DATABASE_URL must be provided.", file=sys.stderr)
        sys.exit(1)

    migrate(args.sqlite, args.postgres)


if __name__ == "__main__":
    main()
