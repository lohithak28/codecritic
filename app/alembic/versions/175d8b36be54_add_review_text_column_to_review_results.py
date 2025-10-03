"""Add review_text column to review_results

Revision ID: 175d8b36be54
Revises: aa97d497d9ac
Create Date: 2025-10-03 12:00:00.000000

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = '175d8b36be54'
down_revision = 'aa97d497d9ac'
branch_labels = None
depends_on = None


def upgrade():
    # Create the review_results table if it doesn't exist
    op.create_table('review_results',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('session_id', sa.Integer(), nullable=True),
        sa.Column('submission_id', sa.Integer(), nullable=True),
        sa.Column('file_id', sa.Integer(), nullable=True),
        sa.Column('suggestions', postgresql.JSON(astext_type=sa.Text()), nullable=True),
        sa.Column('review_text', sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(['file_id'], ['file_blobs.id'], ),
        sa.ForeignKeyConstraint(['session_id'], ['review_sessions.id'], ),
        sa.PrimaryKeyConstraint('id')
    )
    
    # Create the SuggestionState enum type
    suggestionstate_enum = postgresql.ENUM('PENDING', 'ACCEPTED', 'REJECTED', name='suggestionstate', create_type=True)
    suggestionstate_enum.create(op.get_bind(), checkfirst=True)
    
    # Fix the suggestions.state column type change
    # First, convert existing VARCHAR values to match enum values
    op.execute("""
        UPDATE suggestions 
        SET state = UPPER(state) 
        WHERE state IS NOT NULL
    """)
    
    # Change column type with USING clause
    op.execute("""
        ALTER TABLE suggestions 
        ALTER COLUMN state TYPE suggestionstate 
        USING state::suggestionstate
    """)
    
    # Handle peer_reviewers timestamp
    op.alter_column('peer_reviewers', 'added_at',
               existing_type=sa.TIMESTAMP(),
               type_=sa.DateTime(timezone=True),
               existing_nullable=True)
    
    # Drop the old session_peer_reviewers table if it exists
    op.execute("DROP TABLE IF EXISTS session_peer_reviewers CASCADE")


def downgrade():
    # Revert peer_reviewers timestamp
    op.alter_column('peer_reviewers', 'added_at',
               existing_type=sa.DateTime(timezone=True),
               type_=sa.TIMESTAMP(),
               existing_nullable=True)
    
    # Revert suggestions.state to VARCHAR
    op.execute("""
        ALTER TABLE suggestions 
        ALTER COLUMN state TYPE VARCHAR 
        USING state::text
    """)
    
    # Drop the enum type
    op.execute("DROP TYPE IF EXISTS suggestionstate")
    
    # Drop review_results table
    op.drop_table('review_results')