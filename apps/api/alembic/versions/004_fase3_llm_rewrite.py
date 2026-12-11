"""phase 3: add suggested_rewrite column to llm_communications

Revision ID: 004_fase3_llm_rewrite
Revises: 003_fase1_schema_fixes
Create Date: 2026-12-10 00:00:00.000000
"""

from alembic import op
import sqlalchemy as sa


revision = "004_fase3_llm_rewrite"
down_revision = "003_fase1_schema_fixes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "llm_communications" not in inspector.get_table_names():
        return

    cols = {col["name"] for col in inspector.get_columns("llm_communications")}
    if "suggested_rewrite" not in cols:
        op.add_column(
            "llm_communications",
            sa.Column("suggested_rewrite", sa.Text(), nullable=True),
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "llm_communications" not in inspector.get_table_names():
        return

    cols = {col["name"] for col in inspector.get_columns("llm_communications")}
    if "suggested_rewrite" in cols:
        op.drop_column("llm_communications", "suggested_rewrite")
