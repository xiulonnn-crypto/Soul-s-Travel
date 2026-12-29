from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
import os

DB_PATH = os.path.join(os.path.dirname(__file__), "travel.db")
engine = create_engine(f"sqlite:///{DB_PATH}", echo=False)
Session = sessionmaker(bind=engine)
Base = declarative_base()


def get_session():
    return Session()


def init_db():
    from models import Trip, Leg, TripDay, Expense, TripEvaluation, UserProfile, WishlistPlace  # noqa: F401
    Base.metadata.create_all(engine, checkfirst=True)
    _migrate_add_is_deleted()
    _migrate_add_atlas_columns()


def _migrate_add_is_deleted():
    """Add is_deleted column to trips table if it doesn't exist."""
    from sqlalchemy import text, inspect
    insp = inspect(engine)
    columns = [c["name"] for c in insp.get_columns("trips")]
    if "is_deleted" not in columns:
        with engine.begin() as conn:
            conn.execute(text(
                "ALTER TABLE trips ADD COLUMN is_deleted BOOLEAN NOT NULL DEFAULT 0"
            ))


def _migrate_add_atlas_columns():
    """Idempotently add Travel Atlas v0.2 metadata columns to trips and user_profiles."""
    from sqlalchemy import text, inspect
    insp = inspect(engine)
    trip_cols = {c["name"] for c in insp.get_columns("trips")}
    profile_cols = {c["name"] for c in insp.get_columns("user_profiles")}

    statements = []
    if "tagline" not in trip_cols:
        statements.append("ALTER TABLE trips ADD COLUMN tagline TEXT DEFAULT ''")
    if "tags" not in trip_cols:
        statements.append("ALTER TABLE trips ADD COLUMN tags TEXT DEFAULT '[]'")
    if "is_featured" not in trip_cols:
        statements.append("ALTER TABLE trips ADD COLUMN is_featured BOOLEAN NOT NULL DEFAULT 0")
    if "is_public" not in trip_cols:
        statements.append("ALTER TABLE trips ADD COLUMN is_public BOOLEAN NOT NULL DEFAULT 1")

    if "display_name" not in profile_cols:
        statements.append("ALTER TABLE user_profiles ADD COLUMN display_name TEXT DEFAULT 'Soul'")
    if "bio" not in profile_cols:
        statements.append("ALTER TABLE user_profiles ADD COLUMN bio TEXT DEFAULT '记录每一次远行，把世界翻成自己的书'")
    if "home_city" not in profile_cols:
        statements.append("ALTER TABLE user_profiles ADD COLUMN home_city TEXT DEFAULT '北京'")

    if statements:
        with engine.begin() as conn:
            for stmt in statements:
                conn.execute(text(stmt))
