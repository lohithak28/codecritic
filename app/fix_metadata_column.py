import psycopg2
import os
from dotenv import load_dotenv

load_dotenv()

def fix_metadata_column():
    """Rename metadata column to submission_metadata"""
    DB_HOST = os.getenv("DB_HOST", "localhost")
    DB_PORT = os.getenv("DB_PORT", "5432")
    DB_NAME = os.getenv("DB_NAME", "codecritic_db")
    DB_USER = os.getenv("DB_USER", "codecritic_user")
    DB_PASSWORD = os.getenv("DB_PASSWORD", "checkfornow")
    
    conn = None
    cursor = None
    
    try:
        print(f"🚀 Connecting to {DB_NAME}")
        conn = psycopg2.connect(
            host=DB_HOST,
            port=DB_PORT,
            database=DB_NAME,
            user=DB_USER,
            password=DB_PASSWORD
        )
        
        cursor = conn.cursor()
        
        print("\n🔄 Renaming metadata column...")
        
        # Check if metadata column exists
        cursor.execute("""
            SELECT column_name 
            FROM information_schema.columns 
            WHERE table_name='code_submissions' 
            AND column_name='metadata';
        """)
        
        if cursor.fetchone():
            print("  ⏳ Renaming 'metadata' to 'submission_metadata'...")
            cursor.execute("""
                ALTER TABLE code_submissions 
                RENAME COLUMN metadata TO submission_metadata;
            """)
            conn.commit()
            print("  ✅ Column renamed successfully!")
        else:
            # Check if submission_metadata already exists
            cursor.execute("""
                SELECT column_name 
                FROM information_schema.columns 
                WHERE table_name='code_submissions' 
                AND column_name='submission_metadata';
            """)
            if cursor.fetchone():
                print("  ✅ Column 'submission_metadata' already exists!")
            else:
                print("  ⚠️  Neither column exists, adding submission_metadata...")
                cursor.execute("""
                    ALTER TABLE code_submissions 
                    ADD COLUMN submission_metadata JSONB;
                """)
                conn.commit()
                print("  ✅ Column added!")
        
        print("\n✅ Fix completed!")
        
    except psycopg2.Error as e:
        print(f"\n❌ Database error: {str(e)}")
        if conn:
            conn.rollback()
    except Exception as e:
        print(f"\n❌ Error: {str(e)}")
        if conn:
            conn.rollback()
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()
        print("\n🔌 Connection closed.")

if __name__ == "__main__":
    fix_metadata_column()