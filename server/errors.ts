export class AppError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export function errorResponse(error: unknown) {
  if (error instanceof AppError) {
    return Response.json(
      { error: error.message, code: error.code },
      { status: error.status },
    );
  }
  // Provider errors can contain tokens, URLs, or personal metadata. Keep the
  // response and routine logs free of raw upstream error payloads.
  console.error(
    "Library request failed",
    error instanceof Error ? error.name : "UnknownError",
  );
  return Response.json(
    {
      error:
        "The library could not complete this request. Check server configuration and try again.",
      code: "internal",
    },
    { status: 500 },
  );
}
