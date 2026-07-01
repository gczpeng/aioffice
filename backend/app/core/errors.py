"""统一错误码（方案 6.2）。

供 ``helpers.fail`` 与上层异常使用。现有 ``fail(code=1)`` 保持整数兼容；
新代码可传 ``ErrorCode`` 获得语义化错误码，并由 ``ERROR_HTTP_STATUS``
映射到合适的 HTTP 状态码。
"""

from enum import Enum


class ErrorCode(str, Enum):
    """统一业务错误码。值为响应信封里的 ``code`` 字符串。"""

    VALIDATION_ERROR = "VALIDATION_ERROR"
    NOT_FOUND = "NOT_FOUND"
    CONFLICT = "CONFLICT"
    FILE_TOO_LARGE = "FILE_TOO_LARGE"
    UNSUPPORTED_FILE_TYPE = "UNSUPPORTED_FILE_TYPE"
    AI_PROVIDER_ERROR = "AI_PROVIDER_ERROR"
    TASK_FAILED = "TASK_FAILED"
    PERMISSION_DENIED = "PERMISSION_DENIED"


# 错误码 → 建议 HTTP 状态码（供路由把业务错误映射到合适 HTTP 状态）。
ERROR_HTTP_STATUS = {
    ErrorCode.VALIDATION_ERROR: 400,
    ErrorCode.NOT_FOUND: 404,
    ErrorCode.CONFLICT: 409,
    ErrorCode.FILE_TOO_LARGE: 413,
    ErrorCode.UNSUPPORTED_FILE_TYPE: 415,
    ErrorCode.AI_PROVIDER_ERROR: 502,
    ErrorCode.TASK_FAILED: 500,
    ErrorCode.PERMISSION_DENIED: 403,
}


def code_value(code):
    """把 ErrorCode 或裸字符串/整数归一为响应 code 值（保持向后兼容）。"""
    if isinstance(code, ErrorCode):
        return code.value
    return code
