import json
import logging

from fastapi import HTTPException
from massive.exceptions import BadResponse

logger = logging.getLogger(__name__)


def massive_http_exception(error: BadResponse) -> HTTPException:
    try:
        detail = json.loads(str(error))
    except json.JSONDecodeError:
        detail = {"message": str(error)}

    if not isinstance(detail, dict):
        detail = {"message": str(error)}

    detail["source"] = "Massive API"
    logger.error("Massive API error: %s", detail.get("message", detail))

    return HTTPException(status_code=502, detail=detail)
