import os
from pooling import pooled

def get_readonly_connection():
    return pooled("reader",
        host=os.getenv("DB_HOST"),
        port=int(os.getenv("DB_PORT", "5432")),
        dbname=os.getenv("DB_NAME"),
        user=os.environ["DB_READONLY_USER"],
        password=os.environ["DB_READONLY_PASSWORD"],
        options="-c default_transaction_read_only=on -c statement_timeout=5000 -c search_path=pg_catalog,public",
        connect_timeout=5,
        sslmode=os.getenv("DB_SSLMODE","prefer"),
    )

# All current endpoints only read data.
get_connection = get_readonly_connection
