import uuid
from collections.abc import AsyncGenerator

from fastapi import Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.user import User

DEFAULT_USER_ID = "00000000-0000-0000-0000-000000000001"


async def get_current_user_id(
    db: AsyncSession = Depends(get_db),
) -> str:
    """For MVP, return a default user ID. Replace with JWT auth later.

    Ensures the default user exists in the database (auto-seed).
    """
    uid = uuid.UUID(DEFAULT_USER_ID)
    result = await db.execute(select(User).where(User.id == uid))
    user = result.scalar_one_or_none()
    if not user:
        user = User(
            id=uid,
            email="default@localhost",
            username="default_user",
            password_hash="not_set",
            display_name="默认用户",
        )
        db.add(user)
        await db.flush()
    return DEFAULT_USER_ID
