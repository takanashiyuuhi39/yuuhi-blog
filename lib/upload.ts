import { respond } from "./admin-request";

export async function readUpload(
  request: Request,
  maxFile: number,
  maxBody = maxFile + 65536,
) {
  const tooLarge = () => {
    const response = respond(
      { error: "单个文件不能超过 " + maxFile / 1048576 + " MiB。" },
      413,
    );
    // An aborted request body may leave bytes on an HTTP/1.1 connection.
    response.headers.set("Connection", "close");
    return response;
  };
  const length = request.headers.get("content-length");
  if (length !== null) {
    if (!/^\d+$/.test(length)) return respond({ error: "请求长度无效。" }, 400);
    if (Number(length) > maxBody) return tooLarge();
  }
  const type = request.headers.get("content-type") || "";
  if (
    !/^multipart\/form-data\s*;\s*boundary=(?:"[a-z0-9'()+_,.\/:=?-]{1,70}"|[a-z0-9'()+_,.\/:=?-]{1,70})\s*$/i.test(
      type,
    ) ||
    !request.body
  )
    return respond({ error: "请使用有效的上传表单。" }, 400);

  // Count actual bytes before multipart parsing, including chunked requests.
  const reader = request.body.getReader();
  let form: FormData;
  try {
    const buffer = new Uint8Array(length === null ? maxBody : Number(length));
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBody) {
        void reader.cancel().catch(() => {});
        return tooLarge();
      }
      if (total > buffer.length)
        return respond({ error: "请求长度无效。" }, 400);
      buffer.set(value, total - value.byteLength);
    }
    if (length !== null && total !== Number(length))
      return respond({ error: "上传内容不完整。" }, 400);
    form = await new Response(buffer.subarray(0, total), {
      headers: { "content-type": type },
    }).formData();
  } catch {
    return respond({ error: "无法解析上传表单。" }, 400);
  } finally {
    reader.releaseLock();
  }
  const file = form.get("file");
  if (
    Array.from(form.keys()).length !== 1 ||
    !(file instanceof File) ||
    !file.size
  )
    return respond({ error: "仅支持上传单个文件。" }, 400);

  return file.size > maxFile ? tooLarge() : file;
}
