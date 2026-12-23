// Every call goes to the same address as the website. In development, the "proxy"
// setting in package.json passes /api requests to the API on port 5000.
let handleSignedOut = () => {};
export const onSignedOut = (handler) => { handleSignedOut = handler; };

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export async function api(method, path, body) {
  const isForm = body instanceof FormData;
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body && !isForm ? { 'Content-Type': 'application/json' } : undefined,
      body: body && !isForm ? JSON.stringify(body) : body,
    });
  } catch (error) {
    throw new ApiError('Can\'t reach the server. Check your connection and try again.', 0);
  }
  const data = await response.json().catch(() => null);
  if (response.ok && data) return data;
  if (response.status === 401) handleSignedOut();
  throw new ApiError((data && data.message) || 'The server isn\'t responding. Try again in a moment.', response.status);
}
