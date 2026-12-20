"""link products to company/store

Revision ID: 0003_product_company_link
Revises: 0002_store_profile_fields
Create Date: 2026-12-19 00:00:00
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0003_product_company_link"
down_revision = "0002_store_profile_fields"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "products",
        sa.Column(
            "company_id",
            sa.String(),
            sa.ForeignKey("companies.id", ondelete="SET NULL"),
            nullable=True,
            index=True,
        ),
    )


def downgrade() -> None:
    op.drop_column("products", "company_id")
