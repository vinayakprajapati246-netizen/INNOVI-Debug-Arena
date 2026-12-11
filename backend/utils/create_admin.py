"""CLI script to securely create the initial administrator account in MongoDB.

Usage:
    python -m backend.utils.create_admin --email admin@innovi.edu --name "Dr. Kavya Nair"
"""

import argparse
import asyncio
from datetime import datetime, timezone
import getpass

from backend.database import close_mongo_connection, connect_to_mongo, get_database
from backend.utils.security import hash_password


async def create_admin_user(
    name: str, email: str, password: str, college: str, department: str
) -> None:
    await connect_to_mongo()
    try:
        db = get_database()
        normalized = email.strip().lower()
        existing = await db.users.find_one({"email": normalized})
        if existing:
            print(f"[ERROR] An account with email '{normalized}' already exists.")
            return

        now = datetime.now(timezone.utc)
        doc = {
            "name": name.strip(),
            "email": normalized,
            "password_hash": hash_password(password),
            "role": "admin",
            "college": college.strip(),
            "department": department.strip(),
            "contact": "",
            "status": "active",
            "created_at": now,
            "updated_at": now,
        }
        res = await db.users.insert_one(doc)
        print(f"[OK] Admin account created successfully with ID: {res.inserted_id}")
    finally:
        await close_mongo_connection()


def main() -> None:
    parser = argparse.ArgumentParser(description="Create an INNOVI Debug Arena administrator.")
    parser.add_argument("--name", required=True, help="Administrator full name")
    parser.add_argument("--email", required=True, help="Administrator email address")
    parser.add_argument("--college", default="INNOVI Institute of Technology", help="College name")
    parser.add_argument("--department", default="Organizing Committee", help="Department name")
    parser.add_argument("--password", default=None, help="Admin password (prompted securely if omitted)")
    args = parser.parse_args()

    password = args.password
    if not password:
        password = getpass.getpass("Enter strong admin password (min 8 chars): ")
        confirm = getpass.getpass("Confirm admin password: ")
        if password != confirm:
            raise SystemExit("[ERROR] Passwords do not match.")

    if len(password) < 8:
        raise SystemExit("[ERROR] Admin password must be at least 8 characters.")

    asyncio.run(create_admin_user(args.name, args.email, password, args.college, args.department))


if __name__ == "__main__":
    main()
