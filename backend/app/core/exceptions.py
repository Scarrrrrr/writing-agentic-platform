class AppException(Exception):
    def __init__(self, status_code: int, detail: str, error_code: str):
        self.status_code = status_code
        self.detail = detail
        self.error_code = error_code


class NotFoundException(AppException):
    def __init__(self, resource: str, resource_id: str):
        super().__init__(404, f"{resource} {resource_id} not found", f"{resource.upper()}_NOT_FOUND")


class ValidationException(AppException):
    def __init__(self, detail: str):
        super().__init__(422, detail, "VALIDATION_ERROR")


class ConflictException(AppException):
    def __init__(self, detail: str):
        super().__init__(409, detail, "CONFLICT")
