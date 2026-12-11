"""sync legacy production schema

Revision ID: 002_sync_legacy_schema
Revises: 001_add_is_superadmin
Create Date: 2026-05-21 00:00:00.000001
"""

from alembic import op
import sqlalchemy as sa

from app.models.models import Base


# revision identifiers, used by Alembic.
revision = "002_sync_legacy_schema"
down_revision = "001_add_is_superadmin"
branch_labels = None
depends_on = None


def _server_default_for(column: sa.Column):
    default = None
    if column.default is not None:
        default = column.default.arg

    if callable(default):
        if isinstance(column.type, sa.DateTime):
            return sa.text("CURRENT_TIMESTAMP")
        return None

    if isinstance(default, bool):
        return sa.true() if default else sa.false()

    if isinstance(default, int):
        return sa.text(str(default))

    if isinstance(default, float):
        return sa.text(str(default))

    if isinstance(default, str):
        escaped = default.replace("'", "''")
        return sa.text(f"'{escaped}'")

    return None


def _clone_for_add_column(column: sa.Column) -> sa.Column:
    foreign_keys = [
        sa.ForeignKey(
            fk.target_fullname,
            ondelete=fk.ondelete,
            onupdate=fk.onupdate,
            name=fk.name,
        )
        for fk in column.foreign_keys
    ]

    kwargs = {
        "nullable": column.nullable,
    }

    server_default = _server_default_for(column)
    if server_default is not None:
        kwargs["server_default"] = server_default

    return sa.Column(column.name, column.type, *foreign_keys, **kwargs)


def upgrade() -> None:
    bind = op.get_bind()

    # Create any tables that are missing in a legacy database.
    Base.metadata.create_all(bind=bind)

    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    for table in Base.metadata.sorted_tables:
        if table.name not in existing_tables:
            continue

        existing_columns = {col["name"] for col in inspector.get_columns(table.name)}

        for column in table.columns:
            if column.primary_key or column.name in existing_columns:
                continue

            add_column = _clone_for_add_column(column)
            op.add_column(table.name, add_column)


def downgrade() -> None:
    # This migration is intentionally one-way because it repairs a legacy schema.
    pass