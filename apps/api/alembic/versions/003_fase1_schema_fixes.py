"""phase 1 schema fixes: soft delete on conversations and query indexes

Revision ID: 003_fase1_schema_fixes
Revises: 002_sync_legacy_schema
Create Date: 2026-12-04 00:00:00.000000
"""

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = "003_fase1_schema_fixes"
down_revision = "002_sync_legacy_schema"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "conversations" in existing_tables:
        conv_cols = {col["name"] for col in inspector.get_columns("conversations")}
        if "is_deleted" not in conv_cols:
            op.add_column(
                "conversations",
                sa.Column(
                    "is_deleted",
                    sa.Boolean(),
                    nullable=False,
                    server_default=sa.false(),
                ),
            )
        if "deleted_at" not in conv_cols:
            op.add_column(
                "conversations",
                sa.Column("deleted_at", sa.DateTime(), nullable=True),
            )

        # Migrate legacy soft-deleted conversations ('oculto' / 'eliminado')
        conversations_tbl = sa.table(
            "conversations",
            sa.column("section_type", sa.String),
            sa.column("is_deleted", sa.Boolean),
            sa.column("deleted_at", sa.DateTime),
            sa.column("updated_at", sa.DateTime),
        )
        op.execute(
            sa.update(conversations_tbl)
            .where(
                sa.func.lower(
                    sa.func.trim(sa.func.coalesce(conversations_tbl.c.section_type, ""))
                ).in_(["oculto", "eliminado"])
            )
            .values(is_deleted=True, deleted_at=conversations_tbl.c.updated_at)
        )

        conv_indexes = {idx["name"] for idx in inspector.get_indexes("conversations")}
        if "ix_conversations_user_deleted" not in conv_indexes:
            op.create_index(
                "ix_conversations_user_deleted",
                "conversations",
                ["user_id", "is_deleted"],
            )

    if "analyses" in existing_tables:
        analyses_indexes = {idx["name"] for idx in inspector.get_indexes("analyses")}
        if "ix_analyses_message_id" not in analyses_indexes:
            op.create_index(
                "ix_analyses_message_id",
                "analyses",
                ["message_id"],
            )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "analyses" in existing_tables:
        analyses_indexes = {idx["name"] for idx in inspector.get_indexes("analyses")}
        if "ix_analyses_message_id" in analyses_indexes:
            op.drop_index("ix_analyses_message_id", table_name="analyses")

    if "conversations" in existing_tables:
        conv_indexes = {idx["name"] for idx in inspector.get_indexes("conversations")}
        if "ix_conversations_user_deleted" in conv_indexes:
            op.drop_index("ix_conversations_user_deleted", table_name="conversations")

        conv_cols = {col["name"] for col in inspector.get_columns("conversations")}
        if "deleted_at" in conv_cols:
            op.drop_column("conversations", "deleted_at")
        if "is_deleted" in conv_cols:
            op.drop_column("conversations", "is_deleted")
