import { BadRequestException, PipeTransform } from '@nestjs/common';
import type { z } from 'zod';

/** @Body(new ZodBody(schema)) — 400 with field messages on invalid input. */
export class ZodBody<T extends z.ZodType> implements PipeTransform {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.infer<T> {
    const res = this.schema.safeParse(value);
    if (!res.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: res.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      });
    }
    return res.data;
  }
}
