from collections.abc import AsyncGenerator

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db


async def get_current_user_id(
    db: AsyncSession = Depends(get_db),
) -> str:
    """For MVP, return a default user ID. Replace with JWT auth later."""
    return "00000000-0000-0000-0000-000000000001"
