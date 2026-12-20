"""store profile fields

Revision ID: 0002_store_profile_fields
Revises: 4b374c9bc92d
Create Date: 2026-12-17 00:00:00
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0002_store_profile_fields"
down_revision = "4b374c9bc92d"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("settings", sa.Column("tagline", sa.String(), nullable=True))
    op.add_column("settings", sa.Column("receipt_width", sa.String(), nullable=True, server_default="80"))
    op.add_column("settings", sa.Column("thank_you_message", sa.String(), nullable=True))
    op.add_column("settings", sa.Column("terms", sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column("settings", "terms")
    op.drop_column("settings", "thank_you_message")
    op.drop_column("settings", "receipt_width")
    op.drop_column("settings", "tagline")
