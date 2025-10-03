#migrate_database.py
import psycopg2
import os
from dotenv import load_dotenv

load_dotenv()

def run_migration():
    DB_HOST = os.getenv("DB_HOST", "localhost")
    DB_PORT = os.getenv("DB_PORT", "5432")
    DB_NAME = os.getenv("DB_NAME", "codecritic_db")
    DB_USER = os.getenv("DB_USER", "codecritic_user")
    DB_PASSWORD = os.getenv("DB_PASSWORD", "checkfornow")
    
    conn = None
    cursor = None
    
    try:
        print(f"🚀 Connecting to database: {DB_NAME} at {DB_HOST}:{DB_PORT}")
        conn = psycopg2.connect(
            host=DB_HOST,
            port=DB_PORT,
            database=DB_NAME,
            user=DB_USER,
            password=DB_PASSWORD
        )
        
        cursor = conn.cursor()
        
        print("\n🔄 Running enhanced migrations...")
        
        migrations = [
            # User table enhancements
            ("Add full_name to users", 
             "ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name VARCHAR(255);"),
            
            ("Add is_verified to users", 
             "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT FALSE;"),
            
            ("Add verification_code to users", 
             "ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_code VARCHAR(10);"),
            
            ("Add verification_code_created_at to users", 
             "ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_code_created_at TIMESTAMP WITH TIME ZONE;"),
            
            ("Add google_id to users", 
             "ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id VARCHAR(255);"),
            
            ("Make hashed_password nullable", 
             "ALTER TABLE users ALTER COLUMN hashed_password DROP NOT NULL;"),
            
            ("Add unique constraint to google_id", 
             """DO $$ 
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM pg_constraint WHERE conname = 'unique_google_id'
                    ) THEN
                        ALTER TABLE users ADD CONSTRAINT unique_google_id UNIQUE (google_id);
                    END IF;
                END $$;"""),
            
            # Project table enhancements
            ("Add description to projects", 
             "ALTER TABLE projects ADD COLUMN IF NOT EXISTS description TEXT;"),
            
            ("Add updated_at to projects", 
             "ALTER TABLE projects ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();"),
            
            # Review session enhancements
            ("Add session_name to review_sessions", 
             "ALTER TABLE review_sessions ADD COLUMN IF NOT EXISTS session_name VARCHAR(255);"),
            
            ("Add updated_at to review_sessions", 
             "ALTER TABLE review_sessions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();"),
            
            ("Add closed_at to review_sessions", 
             "ALTER TABLE review_sessions ADD COLUMN IF NOT EXISTS closed_at TIMESTAMP WITH TIME ZONE;"),
            
            ("Update status column type to enum", 
             """DO $$ 
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'sessionstatus') THEN
                        CREATE TYPE sessionstatus AS ENUM ('active', 'completed', 'failed');
                    END IF;
                END $$;"""),
            
            ("Alter status column to use enum", 
             """DO $$
                BEGIN
                    ALTER TABLE review_sessions ALTER COLUMN status TYPE sessionstatus USING status::sessionstatus;
                EXCEPTION
                    WHEN OTHERS THEN NULL;
                END $$;"""),
            
            # Code submission table (NEW)
            ("Create code_submissions table", 
             """CREATE TABLE IF NOT EXISTS code_submissions (
                    id SERIAL PRIMARY KEY,
                    session_id INTEGER REFERENCES review_sessions(id),
                    submission_type VARCHAR(50),
                    submission_order INTEGER DEFAULT 1,
                    metadata JSON,
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
                );"""),
            
            ("Add submission_id to file_blobs", 
             "ALTER TABLE file_blobs ADD COLUMN IF NOT EXISTS submission_id INTEGER REFERENCES code_submissions(id);"),
            
            ("Add file_size to file_blobs", 
             "ALTER TABLE file_blobs ADD COLUMN IF NOT EXISTS file_size INTEGER;"),
            
            # Suggestion table enhancements
            ("Add submission_id to suggestions", 
             "ALTER TABLE suggestions ADD COLUMN IF NOT EXISTS submission_id INTEGER REFERENCES code_submissions(id);"),
            
            ("Add session_id to suggestions", 
             "ALTER TABLE suggestions ADD COLUMN IF NOT EXISTS session_id INTEGER REFERENCES review_sessions(id);"),
            
            ("Add user_id to suggestions", 
             "ALTER TABLE suggestions ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id);"),
            
            ("Add suggested_code to suggestions", 
             "ALTER TABLE suggestions ADD COLUMN IF NOT EXISTS suggested_code TEXT;"),
            
            ("Add original_code to suggestions", 
             "ALTER TABLE suggestions ADD COLUMN IF NOT EXISTS original_code TEXT;"),
            
            ("Add explanation to suggestions", 
             "ALTER TABLE suggestions ADD COLUMN IF NOT EXISTS explanation TEXT;"),
            
            ("Add state to suggestions", 
             "ALTER TABLE suggestions ADD COLUMN IF NOT EXISTS state VARCHAR(50) DEFAULT 'pending';"),
            
            ("Add error_code to suggestions", 
             "ALTER TABLE suggestions ADD COLUMN IF NOT EXISTS error_code VARCHAR(50);"),
            
            ("Add feedback_timestamp to suggestions", 
             "ALTER TABLE suggestions ADD COLUMN IF NOT EXISTS feedback_timestamp TIMESTAMP WITH TIME ZONE;"),
            
            ("Add updated_at to suggestions", 
             "ALTER TABLE suggestions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();"),
            
            ("Create rejection reason enum", 
             """DO $$ 
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'rejectionreason') THEN
                        CREATE TYPE rejectionreason AS ENUM (
                            'incorrect_suggestion',
                            'not_applicable',
                            'prefer_current_code',
                            'style_preference',
                            'performance_concern',
                            'readability_issue',
                            'context_missing',
                            'false_positive',
                            'custom'
                        );
                    END IF;
                END $$;"""),
            
            ("Add rejection_reason to suggestions", 
             "ALTER TABLE suggestions ADD COLUMN IF NOT EXISTS rejection_reason rejectionreason;"),
            
            ("Add rejection_comment to suggestions", 
             "ALTER TABLE suggestions ADD COLUMN IF NOT EXISTS rejection_comment TEXT;"),
            
            # User feedback patterns table (NEW)
            ("Create user_feedback_patterns table", 
             """CREATE TABLE IF NOT EXISTS user_feedback_patterns (
                    id SERIAL PRIMARY KEY,
                    user_id INTEGER REFERENCES users(id),
                    suggestion_type VARCHAR(100),
                    pattern_hash VARCHAR(64),
                    acceptance_rate INTEGER DEFAULT 0,
                    total_occurrences INTEGER DEFAULT 0,
                    accepted_count INTEGER DEFAULT 0,
                    rejected_count INTEGER DEFAULT 0,
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
                );"""),
            
            ("Add index on user_feedback_patterns", 
             "CREATE INDEX IF NOT EXISTS idx_feedback_user_hash ON user_feedback_patterns(user_id, pattern_hash);"),
            
            # Session peer reviewers table (NEW)
            ("Create session_peer_reviewers table", 
             """CREATE TABLE IF NOT EXISTS session_peer_reviewers (
                    id SERIAL PRIMARY KEY,
                    session_id INTEGER REFERENCES review_sessions(id),
                    reviewer_id INTEGER REFERENCES users(id),
                    added_by_id INTEGER REFERENCES users(id),
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
                );"""),
            
            ("Add unique constraint on session peer reviewers", 
             """DO $$ 
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM pg_constraint WHERE conname = 'unique_session_reviewer'
                    ) THEN
                        ALTER TABLE session_peer_reviewers 
                        ADD CONSTRAINT unique_session_reviewer 
                        UNIQUE (session_id, reviewer_id);
                    END IF;
                END $$;"""),
        ]
        
        successful = 0
        for description, query in migrations:
            try:
                print(f"  ⏳ {description}...")
                cursor.execute(query)
                conn.commit()
                successful += 1
                print(f"  ✅ {description} - Done")
            except psycopg2.Error as e:
                conn.rollback()
                if "already exists" in str(e) or "duplicate" in str(e).lower():
                    print(f"  ⚠️  {description} - Already exists. Skipping.")
                    successful += 1
                else:
                    print(f"  ❌ {description} - Error: {str(e)}")
        
        print(f"\n✅ Migration completed! {successful}/{len(migrations)} operations successful.")
        
        # Display table summaries
        print("\n📊 Database Summary:")
        tables = ['users', 'projects', 'review_sessions', 'code_submissions', 
                  'file_blobs', 'suggestions', 'user_feedback_patterns', 'session_peer_reviewers']
        
        for table in tables:
            try:
                cursor.execute(f"SELECT COUNT(*) FROM {table};")
                count = cursor.fetchone()[0]
                print(f"  - {table}: {count} records")
            except:
                print(f"  - {table}: Table not found")
        
    except psycopg2.Error as e:
        print(f"❌ Database error: {str(e)}")
        if conn:
            conn.rollback()
    except Exception as e:
        print(f"❌ Migration failed: {str(e)}")
        if conn:
            conn.rollback()
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()
        print("\n🔌 Database connection closed.")

if __name__ == "__main__":
    run_migration()