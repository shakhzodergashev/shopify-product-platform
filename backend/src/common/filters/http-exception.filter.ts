import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

// The error shape the task asks for.
export interface ErrorBody {
  error: { code: string; message: string };
}

// Catches EVERY error in the app and answers in one format:
//   { "error": { "code": "NOT_FOUND", "message": "Store 5 not found" } }
//
// Services can choose their own code:
//   throw new ConflictException({ code: 'STORE_ALREADY_EXISTS', message: '...' })
// If they don't, the code comes from the HTTP status (404 -> "NOT_FOUND").
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      res.status(status).json(toErrorBody(status, exception.getResponse()));
      return;
    }

    // Unknown error (a bug, a database crash...): log the details for us,
    // but never send them to the client.
    this.logger.error(exception);
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
    } satisfies ErrorBody);
  }
}

// Kept as a separate function so it is easy to unit test.
export function toErrorBody(status: number, body: string | object): ErrorBody {
  // Default code from the status: 404 -> "NOT_FOUND", 409 -> "CONFLICT".
  // (HttpStatus is a TypeScript enum, so HttpStatus[404] gives its name.)
  const defaultCode = (HttpStatus[status] as string | undefined) ?? 'ERROR';

  if (typeof body === 'string') {
    return { error: { code: defaultCode, message: body } };
  }

  const { code, message } = body as {
    code?: string;
    message?: string | string[];
  };

  // ValidationPipe sends a list of problems: ["domain must be a string", ...]
  if (Array.isArray(message)) {
    return { error: { code: 'VALIDATION_ERROR', message: message.join('; ') } };
  }

  return {
    error: {
      code: code ?? defaultCode,
      message: message ?? 'Unexpected error',
    },
  };
}
