import json

from alpha_server.core.massive_errors import massive_http_exception
from fastapi import HTTPException
from massive.exceptions import BadResponse


def test_massive_http_exception_preserves_vendor_error_payload():
    payload = {
        "status": "NOT_AUTHORIZED",
        "request_id": "test-request",
        "message": "You are not entitled to this data.",
    }

    error = massive_http_exception(BadResponse(json.dumps(payload)))

    assert error.status_code == 502
    assert error.detail == {**payload, "source": "Massive API"}


def test_massive_http_exception_handles_non_json_error():
    error = massive_http_exception(BadResponse("upstream request failed"))

    assert error.status_code == 502
    assert error.detail == {
        "message": "upstream request failed",
        "source": "Massive API",
    }
