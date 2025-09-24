import psycopg2
import os
from dotenv import load_dotenv

load_dotenv()

def run_migration():
    # Database connection details from your .env
    DB_HOST = os.getenv("DB_HOST", "localhost")
    DB_PORT = os.getenv("DB_PORT", "5432")
    DB_NAME = os.getenv("DB_NAME", "codecritic_db")
    DB_USER = os.getenv("DB_USER", "codecritic_user")
    DB_PASSWORD = os.getenv("DB_PASSWORD", "checkfornow")
    
    conn = None
    cursor = None
    
    try:
        # Connect to database
        print(f"🚀 Connecting to database: {DB_NAME} at {DB_HOST}:{DB_PORT}")
        conn = psycopg2.connect(
            host=DB_HOST,
            port=DB_PORT,
            database=DB_NAME,
            user=DB_USER,
            password=DB_PASSWORD
        )
        
        cursor = conn.cursor()
        
        print("\n🔍 Checking current table structure...")
        try:
            cursor.execute("""
                SELECT column_name, data_type, is_nullable 
                FROM information_schema.columns 
                WHERE table_name = 'users' 
                ORDER BY ordinal_position;
            """)
            current_columns = cursor.fetchall()
            print("Current columns:")
            for col in current_columns:
                print(f"  - {col[0]}: {col[1]} ({'nullable' if col[2] == 'YES' else 'not null'})")
        except psycopg2.errors.UndefinedTable:
            print("Table 'users' does not exist. It will be created on application startup.")

        # Migration queries
        print("\n🔄 Running migrations...")
        queries = [
            # User table migrations
            ("Add full_name column to users", 
             "ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name VARCHAR(255);"),
            ("Add is_verified column to users", 
             "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT FALSE;"),
            ("Add verification_code column to users", 
             "ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_code VARCHAR(10);"),
            ("Add verification_code_created_at column to users", 
             "ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_code_created_at TIMESTAMP WITH TIME ZONE;"),
            ("Add google_id column to users", 
             "ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id VARCHAR(255);"),
            ("Make hashed_password nullable for users", 
             "ALTER TABLE users ALTER COLUMN hashed_password DROP NOT NULL;"),
            ("Add unique constraint to google_id", 
             "ALTER TABLE users ADD CONSTRAINT unique_google_id UNIQUE (google_id);"),
            
            # Suggestions table migrations
            ("Add state column to suggestions", 
             "ALTER TABLE suggestions ADD COLUMN IF NOT EXISTS state VARCHAR(50) DEFAULT 'pending';"),
            ("Add suggested_code column to suggestions", 
             "ALTER TABLE suggestions ADD COLUMN IF NOT EXISTS suggested_code TEXT;"),
            ("Add explanation column to suggestions", 
             "ALTER TABLE suggestions ADD COLUMN IF NOT EXISTS explanation TEXT;"),
        ]
        
        successful = 0
        for description, query in queries:
            try:
                print(f"  ⏳ {description}...")
                cursor.execute(query)
                successful += 1
                print(f"  ✅ {description} - Done")
                # Commit after each successful DDL command to prevent transaction abort
                conn.commit()
            except psycopg2.Error as e:
                # Rollback on error to unblock the transaction
                conn.rollback()
                if "already exists" in str(e):
                    print(f"  ⚠️  {description} - Already exists. Skipping.")
                else:
                    print(f"  ❌ {description} - Error: {str(e)}")
        
        print(f"\n✅ Migration completed! {successful}/{len(queries)} operations successful.")
        
        print("\n📋 Final table structure:")
        cursor.execute("""
            SELECT column_name, data_type, is_nullable 
            FROM information_schema.columns 
            WHERE table_name = 'users' 
            ORDER BY ordinal_position;
        """)
        final_columns = cursor.fetchall()
        for col in final_columns:
            print(f"  - {col[0]}: {col[1]} ({'nullable' if col[2] == 'YES' else 'not null'})")
            
        cursor.execute("SELECT COUNT(*) FROM users;")
        user_count = cursor.fetchone()[0]
        print(f"\n👥 Total users in database: {user_count}")
            
    except psycopg2.Error as e:
        print(f"❌ Database connection error: {str(e)}")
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
