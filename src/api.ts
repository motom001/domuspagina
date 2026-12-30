/** A JSON request; a refusal throws with the words of the server. */
export async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  const file = body instanceof Blob;
  const response = await fetch(path, {
    method,
    ...(body === undefined
      ? {}
      : {
          headers: { "content-type": file ? "application/zip" : "application/json" },
          body: file ? body : JSON.stringify(body),
        }),
  });
  const answer = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(answer.error);
  return answer;
}
