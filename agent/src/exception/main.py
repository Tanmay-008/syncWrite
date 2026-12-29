class AgentException(Exception):

    def __init__(
        self,
        message: str,
        what_failed: str,
        where_failed: str,
        line_number: int | None = None,
    ):
        super().__init__(message)

        self.what_failed = what_failed
        self.where_failed = where_failed
        self.why_failed = message
        self.line_number = line_number

