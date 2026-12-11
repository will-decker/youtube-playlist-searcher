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
  const code =
    error && typeof error === "object" && "code" in error
      ? String((error as { code?: unknown }).code || "")
      : "";
  console.error(
    "Library request failed",
    error instanceof Error ? error.name : "UnknownError",
    code || undefined,
  );
  if (["XX000", "ECONNREFUSED", "ETIMEDOUT", "ENOTFOUND"].includes(code)) {
    return Response.json(
      {
        error:
          "The database could not be reached. If you use Supabase Free, check whether the project is paused and restore it.",
        code: "database_unavailable",
      },
      { status: 503 },
    );
  }
  return Response.json(
    {
      error:
        "The library could not complete this request. Check server configuration and try again.",
      code: "internal",
    },
    { status: 500 },
  );
}
