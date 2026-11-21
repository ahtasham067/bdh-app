// Vendored from bdh lib/client/__tests__/errors.test.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { errorMessage, responseErrorMessage, thrownErrorMessage, UserFacingError } from '../errors';

const order = { action: 'place your order' };

describe('errorMessage', () => {
  test('a rejected or missing session asks the user to log in', () => {
    expect(errorMessage(401, { error: 'Unauthorized' }, order)).toBe('Please log in to place your order.');
    expect(errorMessage(401, null, order)).toBe('Please log in to place your order.');
    // The order route answers any failure with "Order not found", whatever the status.
    expect(errorMessage(401, { message: 'Order not found' }, { action: 'see this order' })).toBe('Please log in to see this order.');
  });

  test('a login failure keeps the server wording, which tells the user what was wrong', () => {
    expect(errorMessage(401, { message: 'Invalid email/phone number or password' }, { action: 'log in' })).toBe(
      'Invalid email/phone number or password.',
    );
    expect(errorMessage(401, { message: 'Current password is incorrect' }, { action: 'change your password' })).toBe(
      'Current password is incorrect.',
    );
  });

  test('a role that may not do something is told so, never "Forbidden"', () => {
    expect(errorMessage(403, { error: 'Forbidden' }, { action: 'delete products' })).toBe(
      "Your account doesn't have permission to delete products.",
    );
  });

  test('validation messages pass through as sentences, several joined', () => {
    expect(errorMessage(422, { errors: ['Email has already been taken', 'Password is too short (minimum is 6 characters)'] }, { action: 'create your account' })).toBe(
      'Email has already been taken. Password is too short (minimum is 6 characters).',
    );
    expect(errorMessage(422, { message: 'First delete products against this category.', errors: ['First delete products against this category.'], code: 'category_has_products' }, { action: 'delete this category' })).toBe(
      'First delete products against this category.',
    );
  });

  test('known developer wording is reworded', () => {
    expect(errorMessage(422, { errors: ['Order items is invalid', 'Total must be greater than 0'] }, order)).toBe(
      'One or more items in this order are no longer available. Please review the items and try again. Total must be greater than 0.',
    );
    expect(errorMessage(422, { message: 'Reset token is invalid or has expired' }, { action: 'reset your password' })).toBe(
      'This password reset link is invalid or has expired. Please request a new one.',
    );
    expect(errorMessage(422, { errors: ['Image file should be less than 4MB'] }, { action: 'save this product' })).toBe(
      'This image is too large. Please upload an image smaller than 4 MB.',
    );
  });

  test.each([
    [422, { message: 'Missing required parameter: product', errors: ['Missing required parameter: product'] }],
    [422, { status: 422, error: 'Unprocessable Content' }],
    [400, { status: 400, error: 'Bad Request' }],
    [404, { status: 404, error: 'Not Found' }],
    [422, { message: 'Backend responded with status 500' }],
    [400, { message: 'Import failed: Unexpected token < in JSON at position 0' }],
    [422, { message: 'An error occurred' }],
    [422, { message: 'Failed to update product' }],
    [422, { error: '{"code":"PGRST116"}' }],
  ])('technical text is never shown (%s %j)', (status, body) => {
    const message = errorMessage(status, body, order);
    expect(message).not.toMatch(/Unprocessable|Bad Request|Not Found|parameter|status \d|JSON|PGRST|An error occurred|Failed to/);
  });

  test('server errors are described from the status, whatever their body says', () => {
    const expected = 'Something went wrong on our end while trying to send your message. Please try again in a moment.';
    const contact = { action: 'send your message' };
    expect(errorMessage(500, { status: 500, error: 'Internal Server Error' }, contact)).toBe(expected);
    expect(errorMessage(500, { message: 'Email service is not configured. Please contact the administrator.' }, contact)).toBe(expected);
    expect(errorMessage(500, { message: 'Import failed: Cannot read properties of undefined' }, contact)).toBe(expected);
    expect(errorMessage(502, null, contact)).toBe(expected);
  });

  test('fallbacks for a bad request and a missing record', () => {
    expect(errorMessage(422, {}, { action: 'save this category' })).toBe("We couldn't save this category. Please check the details and try again.");
    expect(errorMessage(404, { status: 404, error: 'Not Found' }, order)).toBe("We couldn't find what you're looking for. It may have been removed.");
  });

  test('a page can word a status itself', () => {
    const context = { action: 'load this order', byStatus: { 404: "We couldn't find this order." } };
    expect(errorMessage(404, { message: 'Order not found' }, context)).toBe("We couldn't find this order.");
    expect(errorMessage(500, null, context)).toBe('Something went wrong on our end while trying to load this order. Please try again in a moment.');
  });
});

describe('rate limits and oversized requests', () => {
  test('429 and 413 read as what to do next', () => {
    expect(errorMessage(429, { message: 'Too many attempts. Please wait a few minutes and try again.', error: 'Too Many Requests' }, { action: 'log in' })).toBe(
      'Too many attempts. Please wait a few minutes and try again.',
    );
    expect(errorMessage(413, null, { action: 'save this product' })).toBe("We couldn't save this product: the file is too large. Please use a smaller file.");
  });
});

describe('responseErrorMessage', () => {
  test('reads the JSON body', async () => {
    const response = new Response(JSON.stringify({ errors: ['Name has already been taken'] }), { status: 422 });
    await expect(responseErrorMessage(response, { action: 'save this category' })).resolves.toBe('Name has already been taken.');
  });

  test('copes with an empty or HTML body', async () => {
    await expect(responseErrorMessage(new Response(null, { status: 401 }), order)).resolves.toBe('Please log in to place your order.');
    await expect(responseErrorMessage(new Response('<html>oops</html>', { status: 500 }), order)).resolves.toBe(
      'Something went wrong on our end while trying to place your order. Please try again in a moment.',
    );
  });
});

describe('thrownErrorMessage', () => {
  test('shows a UserFacingError as it is', () => {
    expect(thrownErrorMessage(new UserFacingError('Please choose a file to import first.'), order)).toBe('Please choose a file to import first.');
  });

  test('never shows other errors, which come from the network or the code', () => {
    const offline = "We couldn't place your order. Please check your internet connection and try again.";
    expect(thrownErrorMessage(new TypeError('Failed to fetch'), order)).toBe(offline);
    expect(thrownErrorMessage(new SyntaxError('Unexpected token < in JSON at position 0'), order)).toBe(offline);
    expect(thrownErrorMessage('boom', order)).toBe(offline);
  });
});
