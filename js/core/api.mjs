// /js/core/api.mjs — calls to the Market Mirror API.
import {apiURL, API_ORIGIN} from './config.mjs';

export async function request(path, body, fetcher = fetch) {
  const options = body === undefined ? {} : {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)};
  if (API_ORIGIN) Object.assign(options, {credentials: 'omit', signal: AbortSignal.timeout(30000)});
  let response;
  // FR-NET-01: explain a missing connection instead of showing a browser error.
  try { response = await fetcher(apiURL(path), options); }
  catch { throw new Error('Could not reach Market Mirror. Check your internet connection and try again.'); }
  if (!response.ok) {
    const data = await response.json().catch(() => ({detail: `The request did not complete (HTTP ${response.status}).`}));
    throw new Error(typeof data.detail === 'string' ? data.detail : 'Please check the entered values.');
  }
  return response.json();
}

// Download a file from the API (the PDF report).
export async function download(path, body, fetcher = fetch) {
  const response = await fetcher(apiURL(path), {...(API_ORIGIN ? {credentials: 'omit'} : {}), method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)})
    .catch(() => { throw new Error('Could not reach Market Mirror. Check your internet connection and try again.'); });
  if (!response.ok) throw new Error('The report could not be created. Please try again.');
  return response.blob();
}
