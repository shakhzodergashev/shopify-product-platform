import { toErrorBody } from './http-exception.filter.js';

describe('toErrorBody', () => {
  it('uses the HTTP status name as the default code', () => {
    expect(toErrorBody(404, { message: 'Store 5 not found' })).toEqual({
      error: { code: 'NOT_FOUND', message: 'Store 5 not found' },
    });
  });

  it('keeps a custom code chosen by the service', () => {
    expect(
      toErrorBody(409, {
        code: 'STORE_ALREADY_EXISTS',
        message: 'Already added',
      }),
    ).toEqual({
      error: { code: 'STORE_ALREADY_EXISTS', message: 'Already added' },
    });
  });

  it('joins validation messages into one string', () => {
    expect(
      toErrorBody(400, {
        message: ['domain must be a string', 'domain should not be empty'],
      }),
    ).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'domain must be a string; domain should not be empty',
      },
    });
  });

  it('accepts a plain string body', () => {
    expect(toErrorBody(403, 'Forbidden')).toEqual({
      error: { code: 'FORBIDDEN', message: 'Forbidden' },
    });
  });
});
