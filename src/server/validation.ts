import { z } from "zod";
import { BadRequest } from "./errors";

export const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().min(1).optional(),
});

export type Pagination = z.infer<typeof paginationSchema>;

/** Parse with a Zod schema, converting failures into a 400 AppError. */
export function parseOrThrow<S extends z.ZodTypeAny>(
  schema: S,
  input: unknown,
): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const first = result.error.issues[0];
    const detail = first
      ? `${first.path.join(".") || "input"}: ${first.message}`
      : "invalid input";
    throw BadRequest(`Invalid request (${detail})`);
  }
  return result.data;
}
