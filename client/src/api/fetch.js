/******************************************************************************/


/* The base link to the API; where we talk depends on where we are deployed,
 * which is configured via an environment variable. This gets injected into
 * the file at build time, so that the final deployed version appears to be
 * "hard coded" to the correct value.
 *
 * The value is normally empty, which makes every call relative to wherever the
 * client itself was served from; that is what the cookie based authentication
 * wants, since the API and the UI are served from the same origin. An unset
 * value is treated as empty so a build without it cannot produce an
 * `/undefined/api/v1` path. */
const API = `${process.env.GAME_API_ROOT_URI ?? ''}/api/v1`;

/* Set the base options which can be extended by any options that the caller
 * provides when invoking the API.
 *
 * Specifically, if the API is being served from a different origin than we are,
 * the browser will not pass through the authorization JWT when we call fetch;
 * in such a case we need to override the default credentials. */
const baseOptions = (() => {
  // Get the location of the local and remote ends of our connection. The API
  // root is resolved against the current origin first, so that a relative root
  // (the normal case) resolves to our own origin.
  const local = new URL(window.location);
  const remote = new URL(API, window.location.origin);

  // When the origins are different, we need to explicitly turn on inclusion of
  // credentials in the call. This also requires that the API end allow our
  // origin specifically in the list of CORS origins.
  const options = {
    credentials: (local.origin === remote.origin) ? 'same-origin' : 'include'
  }

  return options;
})();


/******************************************************************************/


/* Convert an API response into the data that it carries.
 *
 * If the server does not know who we are, the session has lapsed (or we were
 * never logged in at all); boot the browser back into the login flow and
 * remember where we were so the user can be returned to the same page after
 * authenticating again. Any other error is raised with the API's message when
 * one is present. */
function apiResult(status, statusText, body) {
  if (status === 401) {
    const returnTo = encodeURIComponent(window.location.hash);
    window.location.assign(`/login?returnTo=${returnTo}`);
    throw new Error('the session has expired; redirecting to the login page');
  }

  let result = null;
  try {
    result = JSON.parse(body);
  }
  catch (error) {
    result = null;
  }

  // If the response is not valid, throw an error. This occurs when the error is
  // not strictly network related.
  if (status < 200 || status >= 300) {
    // If the response body has a message, that tells us what went wrong, so
    // use that in the exception.
    throw new Error(result?.message ?? `${status}: ${statusText}`);
  }

  // The ultimate result of this should be the data portion of the payload; if
  // it is not present, raise an error.
  if (result === null || result.data === undefined) {
    throw new Error('the returned data was not properly formatted');
  }

  return result.data;
}


/******************************************************************************/


/* This function will make a request to the underlying API at the endpoint
 * given, using the desired method. If provided, a body will be given in the
 * request.
 *
 * The method makes an appropriate options object for the fetch() call using the
 * provided details, and will mix in any provided options as well.
 *
 * The result of this will be the resulting JSON of the call. Any errors in
 * transmission or in the request as a whole will be handled by raising an error
 * for the outer code to handle as part of an error block in a load zone. */
async function api_call(method, endpoint, body, options) {
  // The exported API helpers spell methods in lower case. Browsers normalize
  // the common ones, but not every method (PATCH in particular reaches the
  // worker as lower case, which workerd rejects as unrecognized), so put the
  // method in the form an HTTP request expects before building the call.
  method = method.toUpperCase();

  console.log(method, endpoint, body ?? '', options ?? '');

  // If we got a body, trim away any fields that are undefined since they mess
  // up things downstream.
  if (body !== undefined) {
    // Trim the undefined keys.
    Object.keys(body).forEach(key => body[key] === undefined && delete body[key])

    // If the object is now empty, drop the body entirely.
    if (Object.keys(body).length === 0) {
      body = undefined;
    }
  }

  // If there is a body, then set a content type header and convert the body
  // data into JSON.
  const headers = {};
  if (body !== undefined && method !== 'GET') {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }

  // If the method is GET and there is a body, this should be set as URL search
  // parameters instead.
  if (method === 'GET' && body !== undefined) {
    // Convert the body into a query string and then drop the body, or it will
    // end up being transmitted, which gets fetch() real mad.
    const params = new URLSearchParams(body);
    body = undefined;

    // Adjust the endpoint so that it includes the query paramters.
    endpoint = `${endpoint}?${params.toString()}`
  }

  // Set up our options; these start with the base options, and then we overlay
  // anything else that's required onto them.
  options = {
    ...baseOptions,

    // Store the provided method and body
    method,
    body,
    headers,

    // Tack in any other options that were specifically requested
    ...options
  };

  // Perform the fetch using the provided options; if there is a network error,
  // this will throw right away. Otherwise, grab the data in the body.
  const response = await fetch(`${API}${endpoint}`, options);

  // Read the response body and convert it into the returned data, handling
  // authentication failures and API errors through the same helper as upload.
  return apiResult(response.status, response.statusText, await response.text());
}


/******************************************************************************/


/* Send a multipart form body and report upload progress.
 *
 * The fetch API only reports download progress, so uploads use an
 * XMLHttpRequest to observe the upload stream. onProgress receives
 *   { loaded, total }.
 *
 * total is null when the browser cannot measure the body. Like api_call(), the
 * resolved value is the data field of the JSON reply and a 401 redirects to the
 * login flow. */
export function upload(endpoint, form, { onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open('POST', `${API}${endpoint}`);
    xhr.withCredentials = (baseOptions.credentials === 'include');

    if (onProgress !== undefined) {
      xhr.upload.onprogress = event => {
        onProgress({
          loaded: event.loaded,
          total: event.lengthComputable ? event.total : null
        });
      };
    }

    xhr.onerror = () => reject(new Error('network error while uploading the file'));
    xhr.onabort = () => reject(new Error('the upload was cancelled'));

    xhr.onload = () => {
      try {
        resolve(apiResult(xhr.status, xhr.statusText, xhr.responseText));
      }
      catch (error) {
        reject(error);
      }
    };

    xhr.send(form);
  });
}


/******************************************************************************/


/* Fetch the build metadata that the worker is currently running.
 *
 * This deliberately does not use api_call(): the version endpoint lives behind
 * the normal API auth gate, and a background check that gets a 401 must return
 * null rather than booting the browser to the login page. */
export async function fetchVersion(options = {}) {
  const response = await fetch(`${API}/version`, {
    ...baseOptions,
    cache: 'no-store',
    headers: { 'Accept': 'application/json' },
    ...options,
  });

  if (response.status === 401 || response.ok === false) {
    return null;
  }

  const result = await response.json();
  return result.data ?? null;
}


/******************************************************************************/


/* Exported API action; this is a thin wrapper around the upper api call
 * mechanism that provides the appropriate method arguments, to make the call
 * point more expressive. */
const methods = ['get', 'put', 'post', 'delete', 'patch'];
export const raw = Object.fromEntries(methods.map(method => [
  method, (...args) => api_call(method, ...args)
]));


/******************************************************************************/
