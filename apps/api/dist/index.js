var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// ../../node_modules/.pnpm/hono@4.12.30/node_modules/hono/dist/compose.js
var compose = /* @__PURE__ */ __name((middleware, onError, onNotFound) => {
  return (context, next) => {
    let index = -1;
    return dispatch(0);
    async function dispatch(i) {
      if (i <= index) {
        throw new Error("next() called multiple times");
      }
      index = i;
      let res;
      let isError = false;
      let handler;
      if (middleware[i]) {
        handler = middleware[i][0][0];
        context.req.routeIndex = i;
      } else {
        handler = i === middleware.length && next || void 0;
      }
      if (handler) {
        try {
          res = await handler(context, () => dispatch(i + 1));
        } catch (err2) {
          if (err2 instanceof Error && onError) {
            context.error = err2;
            res = await onError(err2, context);
            isError = true;
          } else {
            throw err2;
          }
        }
      } else {
        if (context.finalized === false && onNotFound) {
          res = await onNotFound(context);
        }
      }
      if (res && (context.finalized === false || isError)) {
        context.res = res;
      }
      return context;
    }
    __name(dispatch, "dispatch");
  };
}, "compose");

// ../../node_modules/.pnpm/hono@4.12.30/node_modules/hono/dist/request/constants.js
var GET_MATCH_RESULT = /* @__PURE__ */ Symbol();

// ../../node_modules/.pnpm/hono@4.12.30/node_modules/hono/dist/utils/buffer.js
var bufferToFormData = /* @__PURE__ */ __name((arrayBuffer, contentType) => {
  const response = new Response(arrayBuffer, {
    headers: {
      // Normalize the media type (case-insensitive) while keeping parameters like the boundary
      "Content-Type": contentType.replace(/^[^;]+/, (mediaType) => mediaType.toLowerCase())
    }
  });
  return response.formData();
}, "bufferToFormData");

// ../../node_modules/.pnpm/hono@4.12.30/node_modules/hono/dist/utils/body.js
var isRawRequest = /* @__PURE__ */ __name((request) => "headers" in request, "isRawRequest");
var parseBody = /* @__PURE__ */ __name(async (request, options = /* @__PURE__ */ Object.create(null)) => {
  const { all = false, dot = false } = options;
  const headers = isRawRequest(request) ? request.headers : request.raw.headers;
  const contentType = headers.get("Content-Type");
  const mediaType = contentType?.split(";")[0].trim().toLowerCase();
  if (mediaType === "multipart/form-data" || mediaType === "application/x-www-form-urlencoded") {
    return parseFormData(request, { all, dot });
  }
  return {};
}, "parseBody");
async function parseFormData(request, options) {
  const headers = isRawRequest(request) ? request.headers : request.raw.headers;
  const arrayBuffer = await request.arrayBuffer();
  const formDataPromise = bufferToFormData(arrayBuffer, headers.get("Content-Type") || "");
  if (!isRawRequest(request)) {
    request.bodyCache.formData = formDataPromise;
  }
  const formData = await formDataPromise;
  if (formData) {
    return convertFormDataToBodyData(formData, options);
  }
  return {};
}
__name(parseFormData, "parseFormData");
function convertFormDataToBodyData(formData, options) {
  const form = /* @__PURE__ */ Object.create(null);
  formData.forEach((value, key) => {
    const shouldParseAllValues = options.all || key.endsWith("[]");
    if (!shouldParseAllValues) {
      form[key] = value;
    } else {
      handleParsingAllValues(form, key, value);
    }
  });
  if (options.dot) {
    Object.entries(form).forEach(([key, value]) => {
      const shouldParseDotValues = key.includes(".");
      if (shouldParseDotValues) {
        handleParsingNestedValues(form, key, value);
        delete form[key];
      }
    });
  }
  return form;
}
__name(convertFormDataToBodyData, "convertFormDataToBodyData");
var handleParsingAllValues = /* @__PURE__ */ __name((form, key, value) => {
  if (form[key] !== void 0) {
    if (Array.isArray(form[key])) {
      ;
      form[key].push(value);
    } else {
      form[key] = [form[key], value];
    }
  } else {
    if (!key.endsWith("[]")) {
      form[key] = value;
    } else {
      form[key] = [value];
    }
  }
}, "handleParsingAllValues");
var handleParsingNestedValues = /* @__PURE__ */ __name((form, key, value) => {
  if (/(?:^|\.)__proto__\./.test(key)) {
    return;
  }
  let nestedForm = form;
  const keys = key.split(".");
  keys.forEach((key2, index) => {
    if (index === keys.length - 1) {
      nestedForm[key2] = value;
    } else {
      if (!nestedForm[key2] || typeof nestedForm[key2] !== "object" || Array.isArray(nestedForm[key2]) || nestedForm[key2] instanceof File) {
        nestedForm[key2] = /* @__PURE__ */ Object.create(null);
      }
      nestedForm = nestedForm[key2];
    }
  });
}, "handleParsingNestedValues");

// ../../node_modules/.pnpm/hono@4.12.30/node_modules/hono/dist/utils/url.js
var splitPath = /* @__PURE__ */ __name((path) => {
  const paths = path.split("/");
  if (paths[0] === "") {
    paths.shift();
  }
  return paths;
}, "splitPath");
var splitRoutingPath = /* @__PURE__ */ __name((routePath) => {
  const { groups, path } = extractGroupsFromPath(routePath);
  const paths = splitPath(path);
  return replaceGroupMarks(paths, groups);
}, "splitRoutingPath");
var extractGroupsFromPath = /* @__PURE__ */ __name((path) => {
  const groups = [];
  path = path.replace(/\{[^}]+\}/g, (match2, index) => {
    const mark = `@${index}`;
    groups.push([mark, match2]);
    return mark;
  });
  return { groups, path };
}, "extractGroupsFromPath");
var replaceGroupMarks = /* @__PURE__ */ __name((paths, groups) => {
  for (let i = groups.length - 1; i >= 0; i--) {
    const [mark] = groups[i];
    for (let j = paths.length - 1; j >= 0; j--) {
      if (paths[j].includes(mark)) {
        paths[j] = paths[j].replace(mark, groups[i][1]);
        break;
      }
    }
  }
  return paths;
}, "replaceGroupMarks");
var patternCache = {};
var getPattern = /* @__PURE__ */ __name((label, next) => {
  if (label === "*") {
    return "*";
  }
  const match2 = label.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
  if (match2) {
    const cacheKey = `${label}#${next}`;
    if (!patternCache[cacheKey]) {
      if (match2[2]) {
        patternCache[cacheKey] = next && next[0] !== ":" && next[0] !== "*" ? [cacheKey, match2[1], new RegExp(`^${match2[2]}(?=/${next})`)] : [label, match2[1], new RegExp(`^${match2[2]}$`)];
      } else {
        patternCache[cacheKey] = [label, match2[1], true];
      }
    }
    return patternCache[cacheKey];
  }
  return null;
}, "getPattern");
var tryDecode = /* @__PURE__ */ __name((str, decoder) => {
  try {
    return decoder(str);
  } catch {
    return str.replace(/(?:%[0-9A-Fa-f]{2})+/g, (match2) => {
      try {
        return decoder(match2);
      } catch {
        return match2;
      }
    });
  }
}, "tryDecode");
var tryDecodeURI = /* @__PURE__ */ __name((str) => tryDecode(str, decodeURI), "tryDecodeURI");
var getPath = /* @__PURE__ */ __name((request) => {
  const url = request.url;
  const start = url.indexOf("/", url.indexOf(":") + 4);
  let i = start;
  for (; i < url.length; i++) {
    const charCode = url.charCodeAt(i);
    if (charCode === 37) {
      const queryIndex = url.indexOf("?", i);
      const hashIndex = url.indexOf("#", i);
      const end = queryIndex === -1 ? hashIndex === -1 ? void 0 : hashIndex : hashIndex === -1 ? queryIndex : Math.min(queryIndex, hashIndex);
      const path = url.slice(start, end);
      return tryDecodeURI(path.includes("%25") ? path.replace(/%25/g, "%2525") : path);
    } else if (charCode === 63 || charCode === 35) {
      break;
    }
  }
  return url.slice(start, i);
}, "getPath");
var getPathNoStrict = /* @__PURE__ */ __name((request) => {
  const result = getPath(request);
  return result.length > 1 && result.at(-1) === "/" ? result.slice(0, -1) : result;
}, "getPathNoStrict");
var mergePath = /* @__PURE__ */ __name((base, sub, ...rest) => {
  if (rest.length) {
    sub = mergePath(sub, ...rest);
  }
  return `${base?.[0] === "/" ? "" : "/"}${base}${sub === "/" ? "" : `${base?.at(-1) === "/" ? "" : "/"}${sub?.[0] === "/" ? sub.slice(1) : sub}`}`;
}, "mergePath");
var checkOptionalParameter = /* @__PURE__ */ __name((path) => {
  if (path.charCodeAt(path.length - 1) !== 63 || !path.includes(":")) {
    return null;
  }
  const segments = path.split("/");
  const results = [];
  let basePath = "";
  segments.forEach((segment) => {
    if (segment !== "" && !/\:/.test(segment)) {
      basePath += "/" + segment;
    } else if (/\:/.test(segment)) {
      if (/\?/.test(segment)) {
        if (results.length === 0 && basePath === "") {
          results.push("/");
        } else {
          results.push(basePath);
        }
        const optionalSegment = segment.replace("?", "");
        basePath += "/" + optionalSegment;
        results.push(basePath);
      } else {
        basePath += "/" + segment;
      }
    }
  });
  return results.filter((v, i, a) => a.indexOf(v) === i);
}, "checkOptionalParameter");
var _decodeURI = /* @__PURE__ */ __name((value) => {
  if (!/[%+]/.test(value)) {
    return value;
  }
  if (value.indexOf("+") !== -1) {
    value = value.replace(/\+/g, " ");
  }
  return value.indexOf("%") !== -1 ? tryDecode(value, decodeURIComponent_) : value;
}, "_decodeURI");
var _getQueryParam = /* @__PURE__ */ __name((url, key, multiple) => {
  let encoded;
  if (!multiple && key && !/[%+]/.test(key)) {
    let keyIndex2 = url.indexOf("?", 8);
    if (keyIndex2 === -1) {
      return void 0;
    }
    if (!url.startsWith(key, keyIndex2 + 1)) {
      keyIndex2 = url.indexOf(`&${key}`, keyIndex2 + 1);
    }
    while (keyIndex2 !== -1) {
      const trailingKeyCode = url.charCodeAt(keyIndex2 + key.length + 1);
      if (trailingKeyCode === 61) {
        const valueIndex = keyIndex2 + key.length + 2;
        const endIndex = url.indexOf("&", valueIndex);
        return _decodeURI(url.slice(valueIndex, endIndex === -1 ? void 0 : endIndex));
      } else if (trailingKeyCode == 38 || isNaN(trailingKeyCode)) {
        return "";
      }
      keyIndex2 = url.indexOf(`&${key}`, keyIndex2 + 1);
    }
    encoded = /[%+]/.test(url);
    if (!encoded) {
      return void 0;
    }
  }
  const results = {};
  encoded ??= /[%+]/.test(url);
  let keyIndex = url.indexOf("?", 8);
  while (keyIndex !== -1) {
    const nextKeyIndex = url.indexOf("&", keyIndex + 1);
    let valueIndex = url.indexOf("=", keyIndex);
    if (valueIndex > nextKeyIndex && nextKeyIndex !== -1) {
      valueIndex = -1;
    }
    let name = url.slice(
      keyIndex + 1,
      valueIndex === -1 ? nextKeyIndex === -1 ? void 0 : nextKeyIndex : valueIndex
    );
    if (encoded) {
      name = _decodeURI(name);
    }
    keyIndex = nextKeyIndex;
    if (name === "") {
      continue;
    }
    let value;
    if (valueIndex === -1) {
      value = "";
    } else {
      value = url.slice(valueIndex + 1, nextKeyIndex === -1 ? void 0 : nextKeyIndex);
      if (encoded) {
        value = _decodeURI(value);
      }
    }
    if (multiple) {
      if (!(results[name] && Array.isArray(results[name]))) {
        results[name] = [];
      }
      ;
      results[name].push(value);
    } else {
      results[name] ??= value;
    }
  }
  return key ? results[key] : results;
}, "_getQueryParam");
var getQueryParam = _getQueryParam;
var getQueryParams = /* @__PURE__ */ __name((url, key) => {
  return _getQueryParam(url, key, true);
}, "getQueryParams");
var decodeURIComponent_ = decodeURIComponent;

// ../../node_modules/.pnpm/hono@4.12.30/node_modules/hono/dist/request.js
var tryDecodeURIComponent = /* @__PURE__ */ __name((str) => tryDecode(str, decodeURIComponent_), "tryDecodeURIComponent");
var HonoRequest = class {
  static {
    __name(this, "HonoRequest");
  }
  /**
   * `.raw` can get the raw Request object.
   *
   * @see {@link https://hono.dev/docs/api/request#raw}
   *
   * @example
   * ```ts
   * // For Cloudflare Workers
   * app.post('/', async (c) => {
   *   const metadata = c.req.raw.cf?.hostMetadata?
   *   ...
   * })
   * ```
   */
  raw;
  #validatedData;
  // Short name of validatedData
  #matchResult;
  routeIndex = 0;
  /**
   * `.path` can get the pathname of the request.
   *
   * @see {@link https://hono.dev/docs/api/request#path}
   *
   * @example
   * ```ts
   * app.get('/about/me', (c) => {
   *   const pathname = c.req.path // `/about/me`
   * })
   * ```
   */
  path;
  bodyCache = {};
  constructor(request, path = "/", matchResult = [[]]) {
    this.raw = request;
    this.path = path;
    this.#matchResult = matchResult;
    this.#validatedData = {};
  }
  param(key) {
    return key ? this.#getDecodedParam(key) : this.#getAllDecodedParams();
  }
  #getDecodedParam(key) {
    const paramKey = this.#matchResult[0][this.routeIndex][1][key];
    const param = this.#getParamValue(paramKey);
    return param && /\%/.test(param) ? tryDecodeURIComponent(param) : param;
  }
  #getAllDecodedParams() {
    const decoded = {};
    const keys = Object.keys(this.#matchResult[0][this.routeIndex][1]);
    for (const key of keys) {
      const value = this.#getParamValue(this.#matchResult[0][this.routeIndex][1][key]);
      if (value !== void 0) {
        decoded[key] = /\%/.test(value) ? tryDecodeURIComponent(value) : value;
      }
    }
    return decoded;
  }
  #getParamValue(paramKey) {
    return this.#matchResult[1] ? this.#matchResult[1][paramKey] : paramKey;
  }
  query(key) {
    return getQueryParam(this.url, key);
  }
  queries(key) {
    return getQueryParams(this.url, key);
  }
  header(name) {
    if (name) {
      return this.raw.headers.get(name) ?? void 0;
    }
    const headerData = {};
    this.raw.headers.forEach((value, key) => {
      headerData[key] = value;
    });
    return headerData;
  }
  async parseBody(options) {
    return parseBody(this, options);
  }
  #cachedBody = /* @__PURE__ */ __name((key) => {
    const { bodyCache, raw: raw2 } = this;
    const cachedBody = bodyCache[key];
    if (cachedBody) {
      return cachedBody;
    }
    const anyCachedKey = Object.keys(bodyCache)[0];
    if (anyCachedKey) {
      return bodyCache[anyCachedKey].then((body) => {
        if (anyCachedKey === "json") {
          body = JSON.stringify(body);
        }
        return new Response(body)[key]();
      });
    }
    return bodyCache[key] = raw2[key]();
  }, "#cachedBody");
  /**
   * `.json()` can parse Request body of type `application/json`
   *
   * @see {@link https://hono.dev/docs/api/request#json}
   *
   * @example
   * ```ts
   * app.post('/entry', async (c) => {
   *   const body = await c.req.json()
   * })
   * ```
   */
  json() {
    return this.#cachedBody("text").then((text) => JSON.parse(text));
  }
  /**
   * `.text()` can parse Request body of type `text/plain`
   *
   * @see {@link https://hono.dev/docs/api/request#text}
   *
   * @example
   * ```ts
   * app.post('/entry', async (c) => {
   *   const body = await c.req.text()
   * })
   * ```
   */
  text() {
    return this.#cachedBody("text");
  }
  /**
   * `.arrayBuffer()` parse Request body as an `ArrayBuffer`
   *
   * @see {@link https://hono.dev/docs/api/request#arraybuffer}
   *
   * @example
   * ```ts
   * app.post('/entry', async (c) => {
   *   const body = await c.req.arrayBuffer()
   * })
   * ```
   */
  arrayBuffer() {
    return this.#cachedBody("arrayBuffer");
  }
  /**
   * `.bytes()` parses the request body as a `Uint8Array`.
   *
   * @see {@link https://hono.dev/docs/api/request#bytes}
   *
   * @example
   * ```ts
   * app.post('/entry', async (c) => {
   *   const body = await c.req.bytes()
   * })
   * ```
   */
  bytes() {
    return this.#cachedBody("arrayBuffer").then((buffer) => new Uint8Array(buffer));
  }
  /**
   * Parses the request body as a `Blob`.
   * @example
   * ```ts
   * app.post('/entry', async (c) => {
   *   const body = await c.req.blob();
   * });
   * ```
   * @see https://hono.dev/docs/api/request#blob
   */
  blob() {
    return this.#cachedBody("blob");
  }
  /**
   * Parses the request body as `FormData`.
   * @example
   * ```ts
   * app.post('/entry', async (c) => {
   *   const body = await c.req.formData();
   * });
   * ```
   * @see https://hono.dev/docs/api/request#formdata
   */
  formData() {
    return this.#cachedBody("formData");
  }
  /**
   * Adds validated data to the request.
   *
   * @param target - The target of the validation.
   * @param data - The validated data to add.
   */
  addValidatedData(target, data) {
    this.#validatedData[target] = data;
  }
  valid(target) {
    return this.#validatedData[target];
  }
  /**
   * `.url()` can get the request url strings.
   *
   * @see {@link https://hono.dev/docs/api/request#url}
   *
   * @example
   * ```ts
   * app.get('/about/me', (c) => {
   *   const url = c.req.url // `http://localhost:8787/about/me`
   *   ...
   * })
   * ```
   */
  get url() {
    return this.raw.url;
  }
  /**
   * `.method()` can get the method name of the request.
   *
   * @see {@link https://hono.dev/docs/api/request#method}
   *
   * @example
   * ```ts
   * app.get('/about/me', (c) => {
   *   const method = c.req.method // `GET`
   * })
   * ```
   */
  get method() {
    return this.raw.method;
  }
  get [GET_MATCH_RESULT]() {
    return this.#matchResult;
  }
  /**
   * `.matchedRoutes()` can return a matched route in the handler
   *
   * @deprecated
   *
   * Use matchedRoutes helper defined in "hono/route" instead.
   *
   * @see {@link https://hono.dev/docs/api/request#matchedroutes}
   *
   * @example
   * ```ts
   * app.use('*', async function logger(c, next) {
   *   await next()
   *   c.req.matchedRoutes.forEach(({ handler, method, path }, i) => {
   *     const name = handler.name || (handler.length < 2 ? '[handler]' : '[middleware]')
   *     console.log(
   *       method,
   *       ' ',
   *       path,
   *       ' '.repeat(Math.max(10 - path.length, 0)),
   *       name,
   *       i === c.req.routeIndex ? '<- respond from here' : ''
   *     )
   *   })
   * })
   * ```
   */
  get matchedRoutes() {
    return this.#matchResult[0].map(([[, route]]) => route);
  }
  /**
   * `routePath()` can retrieve the path registered within the handler
   *
   * @deprecated
   *
   * Use routePath helper defined in "hono/route" instead.
   *
   * @see {@link https://hono.dev/docs/api/request#routepath}
   *
   * @example
   * ```ts
   * app.get('/posts/:id', (c) => {
   *   return c.json({ path: c.req.routePath })
   * })
   * ```
   */
  get routePath() {
    return this.#matchResult[0].map(([[, route]]) => route)[this.routeIndex].path;
  }
};

// ../../node_modules/.pnpm/hono@4.12.30/node_modules/hono/dist/utils/html.js
var HtmlEscapedCallbackPhase = {
  Stringify: 1,
  BeforeStream: 2,
  Stream: 3
};
var raw = /* @__PURE__ */ __name((value, callbacks) => {
  const escapedString = new String(value);
  escapedString.isEscaped = true;
  escapedString.callbacks = callbacks;
  return escapedString;
}, "raw");
var resolveCallback = /* @__PURE__ */ __name(async (str, phase, preserveCallbacks, context, buffer) => {
  if (typeof str === "object" && !(str instanceof String)) {
    if (!(str instanceof Promise)) {
      str = str.toString();
    }
    if (str instanceof Promise) {
      str = await str;
    }
  }
  const callbacks = str.callbacks;
  if (!callbacks?.length) {
    return Promise.resolve(str);
  }
  if (buffer) {
    buffer[0] += str;
  } else {
    buffer = [str];
  }
  const resStr = Promise.all(callbacks.map((c) => c({ phase, buffer, context }))).then(
    (res) => Promise.all(
      res.filter(Boolean).map((str2) => resolveCallback(str2, phase, false, context, buffer))
    ).then(() => buffer[0])
  );
  if (preserveCallbacks) {
    return raw(await resStr, callbacks);
  } else {
    return resStr;
  }
}, "resolveCallback");

// ../../node_modules/.pnpm/hono@4.12.30/node_modules/hono/dist/context.js
var TEXT_PLAIN = "text/plain; charset=UTF-8";
var setDefaultContentType = /* @__PURE__ */ __name((contentType, headers) => {
  return {
    "Content-Type": contentType,
    ...headers
  };
}, "setDefaultContentType");
var createResponseInstance = /* @__PURE__ */ __name((body, init) => new Response(body, init), "createResponseInstance");
var Context = class {
  static {
    __name(this, "Context");
  }
  #rawRequest;
  #req;
  /**
   * `.env` can get bindings (environment variables, secrets, KV namespaces, D1 database, R2 bucket etc.) in Cloudflare Workers.
   *
   * @see {@link https://hono.dev/docs/api/context#env}
   *
   * @example
   * ```ts
   * // Environment object for Cloudflare Workers
   * app.get('*', async c => {
   *   const counter = c.env.COUNTER
   * })
   * ```
   */
  env = {};
  #var;
  finalized = false;
  /**
   * `.error` can get the error object from the middleware if the Handler throws an error.
   *
   * @see {@link https://hono.dev/docs/api/context#error}
   *
   * @example
   * ```ts
   * app.use('*', async (c, next) => {
   *   await next()
   *   if (c.error) {
   *     // do something...
   *   }
   * })
   * ```
   */
  error;
  #status;
  #executionCtx;
  #res;
  #layout;
  #renderer;
  #notFoundHandler;
  #preparedHeaders;
  #matchResult;
  #path;
  /**
   * Creates an instance of the Context class.
   *
   * @param req - The Request object.
   * @param options - Optional configuration options for the context.
   */
  constructor(req, options) {
    this.#rawRequest = req;
    if (options) {
      this.#executionCtx = options.executionCtx;
      this.env = options.env;
      this.#notFoundHandler = options.notFoundHandler;
      this.#path = options.path;
      this.#matchResult = options.matchResult;
    }
  }
  /**
   * `.req` is the instance of {@link HonoRequest}.
   */
  get req() {
    this.#req ??= new HonoRequest(this.#rawRequest, this.#path, this.#matchResult);
    return this.#req;
  }
  /**
   * @see {@link https://hono.dev/docs/api/context#event}
   * The FetchEvent associated with the current request.
   *
   * @throws Will throw an error if the context does not have a FetchEvent.
   */
  get event() {
    if (this.#executionCtx && "respondWith" in this.#executionCtx) {
      return this.#executionCtx;
    } else {
      throw Error("This context has no FetchEvent");
    }
  }
  /**
   * @see {@link https://hono.dev/docs/api/context#executionctx}
   * The ExecutionContext associated with the current request.
   *
   * @throws Will throw an error if the context does not have an ExecutionContext.
   */
  get executionCtx() {
    if (this.#executionCtx) {
      return this.#executionCtx;
    } else {
      throw Error("This context has no ExecutionContext");
    }
  }
  /**
   * @see {@link https://hono.dev/docs/api/context#res}
   * The Response object for the current request.
   */
  get res() {
    return this.#res ||= createResponseInstance(null, {
      headers: this.#preparedHeaders ??= new Headers()
    });
  }
  /**
   * Sets the Response object for the current request.
   *
   * @param _res - The Response object to set.
   */
  set res(_res) {
    if (this.#res && _res) {
      _res = createResponseInstance(_res.body, _res);
      for (const [k, v] of this.#res.headers.entries()) {
        if (k === "content-type") {
          continue;
        }
        if (k === "set-cookie") {
          const cookies = this.#res.headers.getSetCookie();
          _res.headers.delete("set-cookie");
          for (const cookie of cookies) {
            _res.headers.append("set-cookie", cookie);
          }
        } else {
          _res.headers.set(k, v);
        }
      }
    }
    this.#res = _res;
    this.finalized = true;
  }
  /**
   * `.render()` can create a response within a layout.
   *
   * @see {@link https://hono.dev/docs/api/context#render-setrenderer}
   *
   * @example
   * ```ts
   * app.get('/', (c) => {
   *   return c.render('Hello!')
   * })
   * ```
   */
  render = /* @__PURE__ */ __name((...args) => {
    this.#renderer ??= (content) => this.html(content);
    return this.#renderer(...args);
  }, "render");
  /**
   * Sets the layout for the response.
   *
   * @param layout - The layout to set.
   * @returns The layout function.
   */
  setLayout = /* @__PURE__ */ __name((layout) => this.#layout = layout, "setLayout");
  /**
   * Gets the current layout for the response.
   *
   * @returns The current layout function.
   */
  getLayout = /* @__PURE__ */ __name(() => this.#layout, "getLayout");
  /**
   * `.setRenderer()` can set the layout in the custom middleware.
   *
   * @see {@link https://hono.dev/docs/api/context#render-setrenderer}
   *
   * @example
   * ```tsx
   * app.use('*', async (c, next) => {
   *   c.setRenderer((content) => {
   *     return c.html(
   *       <html>
   *         <body>
   *           <p>{content}</p>
   *         </body>
   *       </html>
   *     )
   *   })
   *   await next()
   * })
   * ```
   */
  setRenderer = /* @__PURE__ */ __name((renderer) => {
    this.#renderer = renderer;
  }, "setRenderer");
  /**
   * `.header()` can set headers.
   *
   * @see {@link https://hono.dev/docs/api/context#header}
   *
   * @example
   * ```ts
   * app.get('/welcome', (c) => {
   *   // Set headers
   *   c.header('X-Message', 'Hello!')
   *   c.header('Content-Type', 'text/plain')
   *
   *   return c.body('Thank you for coming')
   * })
   * ```
   */
  header = /* @__PURE__ */ __name((name, value, options) => {
    if (this.finalized) {
      this.#res = createResponseInstance(this.#res.body, this.#res);
    }
    const headers = this.#res ? this.#res.headers : this.#preparedHeaders ??= new Headers();
    if (value === void 0) {
      headers.delete(name);
    } else if (options?.append) {
      headers.append(name, value);
    } else {
      headers.set(name, value);
    }
  }, "header");
  status = /* @__PURE__ */ __name((status) => {
    this.#status = status;
  }, "status");
  /**
   * `.set()` can set the value specified by the key.
   *
   * @see {@link https://hono.dev/docs/api/context#set-get}
   *
   * @example
   * ```ts
   * app.use('*', async (c, next) => {
   *   c.set('message', 'Hono is hot!!')
   *   await next()
   * })
   * ```
   */
  set = /* @__PURE__ */ __name((key, value) => {
    this.#var ??= /* @__PURE__ */ new Map();
    this.#var.set(key, value);
  }, "set");
  /**
   * `.get()` can use the value specified by the key.
   *
   * @see {@link https://hono.dev/docs/api/context#set-get}
   *
   * @example
   * ```ts
   * app.get('/', (c) => {
   *   const message = c.get('message')
   *   return c.text(`The message is "${message}"`)
   * })
   * ```
   */
  get = /* @__PURE__ */ __name((key) => {
    return this.#var ? this.#var.get(key) : void 0;
  }, "get");
  /**
   * `.var` can access the value of a variable.
   *
   * @see {@link https://hono.dev/docs/api/context#var}
   *
   * @example
   * ```ts
   * const result = c.var.client.oneMethod()
   * ```
   */
  // c.var.propName is a read-only
  get var() {
    if (!this.#var) {
      return {};
    }
    return Object.fromEntries(this.#var);
  }
  #newResponse(data, arg, headers) {
    const responseHeaders = this.#res ? new Headers(this.#res.headers) : this.#preparedHeaders ?? new Headers();
    if (typeof arg === "object" && "headers" in arg) {
      const argHeaders = arg.headers instanceof Headers ? arg.headers : new Headers(arg.headers);
      for (const [key, value] of argHeaders) {
        if (key.toLowerCase() === "set-cookie") {
          responseHeaders.append(key, value);
        } else {
          responseHeaders.set(key, value);
        }
      }
    }
    if (headers) {
      for (const [k, v] of Object.entries(headers)) {
        if (typeof v === "string") {
          responseHeaders.set(k, v);
        } else {
          responseHeaders.delete(k);
          for (const v2 of v) {
            responseHeaders.append(k, v2);
          }
        }
      }
    }
    const status = typeof arg === "number" ? arg : arg?.status ?? this.#status;
    return createResponseInstance(data, { status, headers: responseHeaders });
  }
  newResponse = /* @__PURE__ */ __name((...args) => this.#newResponse(...args), "newResponse");
  /**
   * `.body()` can return the HTTP response.
   * You can set headers with `.header()` and set HTTP status code with `.status`.
   * This can also be set in `.text()`, `.json()` and so on.
   *
   * @see {@link https://hono.dev/docs/api/context#body}
   *
   * @example
   * ```ts
   * app.get('/welcome', (c) => {
   *   // Set headers
   *   c.header('X-Message', 'Hello!')
   *   c.header('Content-Type', 'text/plain')
   *   // Set HTTP status code
   *   c.status(201)
   *
   *   // Return the response body
   *   return c.body('Thank you for coming')
   * })
   * ```
   */
  body = /* @__PURE__ */ __name((data, arg, headers) => this.#newResponse(data, arg, headers), "body");
  /**
   * `.text()` can render text as `Content-Type:text/plain`.
   *
   * @see {@link https://hono.dev/docs/api/context#text}
   *
   * @example
   * ```ts
   * app.get('/say', (c) => {
   *   return c.text('Hello!')
   * })
   * ```
   */
  text = /* @__PURE__ */ __name((text, arg, headers) => {
    return !this.#preparedHeaders && !this.#status && !arg && !headers && !this.finalized ? new Response(text) : this.#newResponse(
      text,
      arg,
      setDefaultContentType(TEXT_PLAIN, headers)
    );
  }, "text");
  /**
   * `.json()` can render JSON as `Content-Type:application/json`.
   *
   * @see {@link https://hono.dev/docs/api/context#json}
   *
   * @example
   * ```ts
   * app.get('/api', (c) => {
   *   return c.json({ message: 'Hello!' })
   * })
   * ```
   */
  json = /* @__PURE__ */ __name((object, arg, headers) => {
    return this.#newResponse(
      JSON.stringify(object),
      arg,
      setDefaultContentType("application/json", headers)
    );
  }, "json");
  html = /* @__PURE__ */ __name((html, arg, headers) => {
    const res = /* @__PURE__ */ __name((html2) => this.#newResponse(html2, arg, setDefaultContentType("text/html; charset=UTF-8", headers)), "res");
    return typeof html === "object" ? resolveCallback(html, HtmlEscapedCallbackPhase.Stringify, false, {}).then(res) : res(html);
  }, "html");
  /**
   * `.redirect()` can Redirect, default status code is 302.
   *
   * @see {@link https://hono.dev/docs/api/context#redirect}
   *
   * @example
   * ```ts
   * app.get('/redirect', (c) => {
   *   return c.redirect('/')
   * })
   * app.get('/redirect-permanently', (c) => {
   *   return c.redirect('/', 301)
   * })
   * ```
   */
  redirect = /* @__PURE__ */ __name((location, status) => {
    const locationString = String(location);
    this.header(
      "Location",
      // Multibyes should be encoded
      // eslint-disable-next-line no-control-regex
      !/[^\x00-\xFF]/.test(locationString) ? locationString : encodeURI(locationString)
    );
    return this.newResponse(null, status ?? 302);
  }, "redirect");
  /**
   * `.notFound()` can return the Not Found Response.
   *
   * @see {@link https://hono.dev/docs/api/context#notfound}
   *
   * @example
   * ```ts
   * app.get('/notfound', (c) => {
   *   return c.notFound()
   * })
   * ```
   */
  notFound = /* @__PURE__ */ __name(() => {
    this.#notFoundHandler ??= () => createResponseInstance();
    return this.#notFoundHandler(this);
  }, "notFound");
};

// ../../node_modules/.pnpm/hono@4.12.30/node_modules/hono/dist/router.js
var METHOD_NAME_ALL = "ALL";
var METHOD_NAME_ALL_LOWERCASE = "all";
var METHODS = ["get", "post", "put", "delete", "options", "patch"];
var MESSAGE_MATCHER_IS_ALREADY_BUILT = "Can not add a route since the matcher is already built.";
var UnsupportedPathError = class extends Error {
  static {
    __name(this, "UnsupportedPathError");
  }
};

// ../../node_modules/.pnpm/hono@4.12.30/node_modules/hono/dist/utils/constants.js
var COMPOSED_HANDLER = "__COMPOSED_HANDLER";

// ../../node_modules/.pnpm/hono@4.12.30/node_modules/hono/dist/hono-base.js
var notFoundHandler = /* @__PURE__ */ __name((c) => {
  return c.text("404 Not Found", 404);
}, "notFoundHandler");
var errorHandler = /* @__PURE__ */ __name((err2, c) => {
  if ("getResponse" in err2) {
    const res = err2.getResponse();
    return c.newResponse(res.body, res);
  }
  console.error(err2);
  return c.text("Internal Server Error", 500);
}, "errorHandler");
var Hono = class _Hono {
  static {
    __name(this, "_Hono");
  }
  get;
  post;
  put;
  delete;
  options;
  patch;
  all;
  on;
  use;
  /*
    This class is like an abstract class and does not have a router.
    To use it, inherit the class and implement router in the constructor.
  */
  router;
  getPath;
  // Cannot use `#` because it requires visibility at JavaScript runtime.
  _basePath = "/";
  #path = "/";
  routes = [];
  constructor(options = {}) {
    const allMethods = [...METHODS, METHOD_NAME_ALL_LOWERCASE];
    allMethods.forEach((method) => {
      this[method] = (args1, ...args) => {
        if (typeof args1 === "string") {
          this.#path = args1;
        } else {
          this.#addRoute(method, this.#path, args1);
        }
        args.forEach((handler) => {
          this.#addRoute(method, this.#path, handler);
        });
        return this;
      };
    });
    this.on = (method, path, ...handlers) => {
      for (const p of [path].flat()) {
        this.#path = p;
        for (const m of [method].flat()) {
          handlers.map((handler) => {
            this.#addRoute(m.toUpperCase(), this.#path, handler);
          });
        }
      }
      return this;
    };
    this.use = (arg1, ...handlers) => {
      if (typeof arg1 === "string") {
        this.#path = arg1;
      } else {
        this.#path = "*";
        handlers.unshift(arg1);
      }
      handlers.forEach((handler) => {
        this.#addRoute(METHOD_NAME_ALL, this.#path, handler);
      });
      return this;
    };
    const { strict, ...optionsWithoutStrict } = options;
    Object.assign(this, optionsWithoutStrict);
    this.getPath = strict ?? true ? options.getPath ?? getPath : getPathNoStrict;
  }
  #clone() {
    const clone = new _Hono({
      router: this.router,
      getPath: this.getPath
    });
    clone.errorHandler = this.errorHandler;
    clone.#notFoundHandler = this.#notFoundHandler;
    clone.routes = this.routes;
    return clone;
  }
  #notFoundHandler = notFoundHandler;
  // Cannot use `#` because it requires visibility at JavaScript runtime.
  errorHandler = errorHandler;
  /**
   * `.route()` allows grouping other Hono instance in routes.
   *
   * @see {@link https://hono.dev/docs/api/routing#grouping}
   *
   * @param {string} path - base Path
   * @param {Hono} app - other Hono instance
   * @returns {Hono} routed Hono instance
   *
   * @example
   * ```ts
   * const app = new Hono()
   * const app2 = new Hono()
   *
   * app2.get("/user", (c) => c.text("user"))
   * app.route("/api", app2) // GET /api/user
   * ```
   */
  route(path, app2) {
    const subApp = this.basePath(path);
    app2.routes.map((r) => {
      let handler;
      if (app2.errorHandler === errorHandler) {
        handler = r.handler;
      } else {
        handler = /* @__PURE__ */ __name(async (c, next) => (await compose([], app2.errorHandler)(c, () => r.handler(c, next))).res, "handler");
        handler[COMPOSED_HANDLER] = r.handler;
      }
      subApp.#addRoute(r.method, r.path, handler, r.basePath);
    });
    return this;
  }
  /**
   * `.basePath()` allows base paths to be specified.
   *
   * @see {@link https://hono.dev/docs/api/routing#base-path}
   *
   * @param {string} path - base Path
   * @returns {Hono} changed Hono instance
   *
   * @example
   * ```ts
   * const api = new Hono().basePath('/api')
   * ```
   */
  basePath(path) {
    const subApp = this.#clone();
    subApp._basePath = mergePath(this._basePath, path);
    return subApp;
  }
  /**
   * `.onError()` handles an error and returns a customized Response.
   *
   * @see {@link https://hono.dev/docs/api/hono#error-handling}
   *
   * @param {ErrorHandler} handler - request Handler for error
   * @returns {Hono} changed Hono instance
   *
   * @example
   * ```ts
   * app.onError((err, c) => {
   *   console.error(`${err}`)
   *   return c.text('Custom Error Message', 500)
   * })
   * ```
   */
  onError = /* @__PURE__ */ __name((handler) => {
    this.errorHandler = handler;
    return this;
  }, "onError");
  /**
   * `.notFound()` allows you to customize a Not Found Response.
   *
   * @see {@link https://hono.dev/docs/api/hono#not-found}
   *
   * @param {NotFoundHandler} handler - request handler for not-found
   * @returns {Hono} changed Hono instance
   *
   * @example
   * ```ts
   * app.notFound((c) => {
   *   return c.text('Custom 404 Message', 404)
   * })
   * ```
   */
  notFound = /* @__PURE__ */ __name((handler) => {
    this.#notFoundHandler = handler;
    return this;
  }, "notFound");
  /**
   * `.mount()` allows you to mount applications built with other frameworks into your Hono application.
   *
   * @see {@link https://hono.dev/docs/api/hono#mount}
   *
   * @param {string} path - base Path
   * @param {Function} applicationHandler - other Request Handler
   * @param {MountOptions} [options] - options of `.mount()`
   * @returns {Hono} mounted Hono instance
   *
   * @example
   * ```ts
   * import { Router as IttyRouter } from 'itty-router'
   * import { Hono } from 'hono'
   * // Create itty-router application
   * const ittyRouter = IttyRouter()
   * // GET /itty-router/hello
   * ittyRouter.get('/hello', () => new Response('Hello from itty-router'))
   *
   * const app = new Hono()
   * app.mount('/itty-router', ittyRouter.handle)
   * ```
   *
   * @example
   * ```ts
   * const app = new Hono()
   * // Send the request to another application without modification.
   * app.mount('/app', anotherApp, {
   *   replaceRequest: (req) => req,
   * })
   * ```
   */
  mount(path, applicationHandler, options) {
    let replaceRequest;
    let optionHandler;
    if (options) {
      if (typeof options === "function") {
        optionHandler = options;
      } else {
        optionHandler = options.optionHandler;
        if (options.replaceRequest === false) {
          replaceRequest = /* @__PURE__ */ __name((request) => request, "replaceRequest");
        } else {
          replaceRequest = options.replaceRequest;
        }
      }
    }
    const getOptions = optionHandler ? (c) => {
      const options2 = optionHandler(c);
      return Array.isArray(options2) ? options2 : [options2];
    } : (c) => {
      let executionContext = void 0;
      try {
        executionContext = c.executionCtx;
      } catch {
      }
      return [c.env, executionContext];
    };
    replaceRequest ||= (() => {
      const mergedPath = mergePath(this._basePath, path);
      const pathPrefixLength = mergedPath === "/" ? 0 : mergedPath.length;
      return (request) => {
        const url = new URL(request.url);
        url.pathname = this.getPath(request).slice(pathPrefixLength) || "/";
        return new Request(url, request);
      };
    })();
    const handler = /* @__PURE__ */ __name(async (c, next) => {
      const res = await applicationHandler(replaceRequest(c.req.raw), ...getOptions(c));
      if (res) {
        return res;
      }
      await next();
    }, "handler");
    this.#addRoute(METHOD_NAME_ALL, mergePath(path, "*"), handler);
    return this;
  }
  #addRoute(method, path, handler, baseRoutePath) {
    method = method.toUpperCase();
    path = mergePath(this._basePath, path);
    const r = {
      basePath: baseRoutePath !== void 0 ? mergePath(this._basePath, baseRoutePath) : this._basePath,
      path,
      method,
      handler
    };
    this.router.add(method, path, [handler, r]);
    this.routes.push(r);
  }
  #handleError(err2, c) {
    if (err2 instanceof Error) {
      return this.errorHandler(err2, c);
    }
    throw err2;
  }
  #dispatch(request, executionCtx, env, method) {
    if (method === "HEAD") {
      return (async () => new Response(null, await this.#dispatch(request, executionCtx, env, "GET")))();
    }
    const path = this.getPath(request, { env });
    const matchResult = this.router.match(method, path);
    const c = new Context(request, {
      path,
      matchResult,
      env,
      executionCtx,
      notFoundHandler: this.#notFoundHandler
    });
    if (matchResult[0].length === 1) {
      let res;
      try {
        res = matchResult[0][0][0][0](c, async () => {
          c.res = await this.#notFoundHandler(c);
        });
      } catch (err2) {
        return this.#handleError(err2, c);
      }
      return res instanceof Promise ? res.then(
        (resolved) => resolved || (c.finalized ? c.res : this.#notFoundHandler(c))
      ).catch((err2) => this.#handleError(err2, c)) : res ?? this.#notFoundHandler(c);
    }
    const composed = compose(matchResult[0], this.errorHandler, this.#notFoundHandler);
    return (async () => {
      try {
        const context = await composed(c);
        if (!context.finalized) {
          throw new Error(
            "Context is not finalized. Did you forget to return a Response object or `await next()`?"
          );
        }
        return context.res;
      } catch (err2) {
        return this.#handleError(err2, c);
      }
    })();
  }
  /**
   * `.fetch()` will be entry point of your app.
   *
   * @see {@link https://hono.dev/docs/api/hono#fetch}
   *
   * @param {Request} request - request Object of request
   * @param {Env} Env - env Object
   * @param {ExecutionContext} - context of execution
   * @returns {Response | Promise<Response>} response of request
   *
   */
  fetch = /* @__PURE__ */ __name((request, ...rest) => {
    return this.#dispatch(request, rest[1], rest[0], request.method);
  }, "fetch");
  /**
   * `.request()` is a useful method for testing.
   * You can pass a URL or pathname to send a GET request.
   * app will return a Response object.
   * ```ts
   * test('GET /hello is ok', async () => {
   *   const res = await app.request('/hello')
   *   expect(res.status).toBe(200)
   * })
   * ```
   * @see https://hono.dev/docs/api/hono#request
   */
  request = /* @__PURE__ */ __name((input, requestInit, Env, executionCtx) => {
    if (input instanceof Request) {
      return this.fetch(requestInit ? new Request(input, requestInit) : input, Env, executionCtx);
    }
    input = input.toString();
    return this.fetch(
      new Request(
        /^https?:\/\//.test(input) ? input : `http://localhost${mergePath("/", input)}`,
        requestInit
      ),
      Env,
      executionCtx
    );
  }, "request");
  /**
   * `.fire()` automatically adds a global fetch event listener.
   * This can be useful for environments that adhere to the Service Worker API, such as non-ES module Cloudflare Workers.
   * @deprecated
   * Use `fire` from `hono/service-worker` instead.
   * ```ts
   * import { Hono } from 'hono'
   * import { fire } from 'hono/service-worker'
   *
   * const app = new Hono()
   * // ...
   * fire(app)
   * ```
   * @see https://hono.dev/docs/api/hono#fire
   * @see https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API
   * @see https://developers.cloudflare.com/workers/reference/migrate-to-module-workers/
   */
  fire = /* @__PURE__ */ __name(() => {
    addEventListener("fetch", (event) => {
      event.respondWith(this.#dispatch(event.request, event, void 0, event.request.method));
    });
  }, "fire");
};

// ../../node_modules/.pnpm/hono@4.12.30/node_modules/hono/dist/router/reg-exp-router/matcher.js
var emptyParam = [];
function match(method, path) {
  const matchers = this.buildAllMatchers();
  const match2 = /* @__PURE__ */ __name(((method2, path2) => {
    const matcher = matchers[method2] || matchers[METHOD_NAME_ALL];
    const staticMatch = matcher[2][path2];
    if (staticMatch) {
      return staticMatch;
    }
    const match3 = path2.match(matcher[0]);
    if (!match3) {
      return [[], emptyParam];
    }
    const index = match3.indexOf("", 1);
    return [matcher[1][index], match3];
  }), "match2");
  this.match = match2;
  return match2(method, path);
}
__name(match, "match");

// ../../node_modules/.pnpm/hono@4.12.30/node_modules/hono/dist/router/reg-exp-router/node.js
var LABEL_REG_EXP_STR = "[^/]+";
var ONLY_WILDCARD_REG_EXP_STR = ".*";
var TAIL_WILDCARD_REG_EXP_STR = "(?:|/.*)";
var PATH_ERROR = /* @__PURE__ */ Symbol();
var regExpMetaChars = new Set(".\\+*[^]$()");
function compareKey(a, b) {
  if (a.length === 1) {
    return b.length === 1 ? a < b ? -1 : 1 : -1;
  }
  if (b.length === 1) {
    return 1;
  }
  if (a === ONLY_WILDCARD_REG_EXP_STR || a === TAIL_WILDCARD_REG_EXP_STR) {
    return 1;
  } else if (b === ONLY_WILDCARD_REG_EXP_STR || b === TAIL_WILDCARD_REG_EXP_STR) {
    return -1;
  }
  if (a === LABEL_REG_EXP_STR) {
    return 1;
  } else if (b === LABEL_REG_EXP_STR) {
    return -1;
  }
  return a.length === b.length ? a < b ? -1 : 1 : b.length - a.length;
}
__name(compareKey, "compareKey");
var Node = class _Node {
  static {
    __name(this, "_Node");
  }
  #index;
  #varIndex;
  #children = /* @__PURE__ */ Object.create(null);
  insert(tokens, index, paramMap, context, pathErrorCheckOnly) {
    if (tokens.length === 0) {
      if (this.#index !== void 0) {
        throw PATH_ERROR;
      }
      if (pathErrorCheckOnly) {
        return;
      }
      this.#index = index;
      return;
    }
    const [token, ...restTokens] = tokens;
    const pattern = token === "*" ? restTokens.length === 0 ? ["", "", ONLY_WILDCARD_REG_EXP_STR] : ["", "", LABEL_REG_EXP_STR] : token === "/*" ? ["", "", TAIL_WILDCARD_REG_EXP_STR] : token.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
    let node;
    if (pattern) {
      const name = pattern[1];
      let regexpStr = pattern[2] || LABEL_REG_EXP_STR;
      if (name && pattern[2]) {
        if (regexpStr === ".*") {
          throw PATH_ERROR;
        }
        regexpStr = regexpStr.replace(/^\((?!\?:)(?=[^)]+\)$)/, "(?:");
        if (/\((?!\?:)/.test(regexpStr)) {
          throw PATH_ERROR;
        }
      }
      node = this.#children[regexpStr];
      if (!node) {
        if (Object.keys(this.#children).some(
          (k) => k !== ONLY_WILDCARD_REG_EXP_STR && k !== TAIL_WILDCARD_REG_EXP_STR
        )) {
          throw PATH_ERROR;
        }
        if (pathErrorCheckOnly) {
          return;
        }
        node = this.#children[regexpStr] = new _Node();
        if (name !== "") {
          node.#varIndex = context.varIndex++;
        }
      }
      if (!pathErrorCheckOnly && name !== "") {
        paramMap.push([name, node.#varIndex]);
      }
    } else {
      node = this.#children[token];
      if (!node) {
        if (Object.keys(this.#children).some(
          (k) => k.length > 1 && k !== ONLY_WILDCARD_REG_EXP_STR && k !== TAIL_WILDCARD_REG_EXP_STR
        )) {
          throw PATH_ERROR;
        }
        if (pathErrorCheckOnly) {
          return;
        }
        node = this.#children[token] = new _Node();
      }
    }
    node.insert(restTokens, index, paramMap, context, pathErrorCheckOnly);
  }
  buildRegExpStr() {
    const childKeys = Object.keys(this.#children).sort(compareKey);
    const strList = childKeys.map((k) => {
      const c = this.#children[k];
      return (typeof c.#varIndex === "number" ? `(${k})@${c.#varIndex}` : regExpMetaChars.has(k) ? `\\${k}` : k) + c.buildRegExpStr();
    });
    if (typeof this.#index === "number") {
      strList.unshift(`#${this.#index}`);
    }
    if (strList.length === 0) {
      return "";
    }
    if (strList.length === 1) {
      return strList[0];
    }
    return "(?:" + strList.join("|") + ")";
  }
};

// ../../node_modules/.pnpm/hono@4.12.30/node_modules/hono/dist/router/reg-exp-router/trie.js
var Trie = class {
  static {
    __name(this, "Trie");
  }
  #context = { varIndex: 0 };
  #root = new Node();
  insert(path, index, pathErrorCheckOnly) {
    const paramAssoc = [];
    const groups = [];
    for (let i = 0; ; ) {
      let replaced = false;
      path = path.replace(/\{[^}]+\}/g, (m) => {
        const mark = `@\\${i}`;
        groups[i] = [mark, m];
        i++;
        replaced = true;
        return mark;
      });
      if (!replaced) {
        break;
      }
    }
    const tokens = path.match(/(?::[^\/]+)|(?:\/\*$)|./g) || [];
    for (let i = groups.length - 1; i >= 0; i--) {
      const [mark] = groups[i];
      for (let j = tokens.length - 1; j >= 0; j--) {
        if (tokens[j].indexOf(mark) !== -1) {
          tokens[j] = tokens[j].replace(mark, groups[i][1]);
          break;
        }
      }
    }
    this.#root.insert(tokens, index, paramAssoc, this.#context, pathErrorCheckOnly);
    return paramAssoc;
  }
  buildRegExp() {
    let regexp = this.#root.buildRegExpStr();
    if (regexp === "") {
      return [/^$/, [], []];
    }
    let captureIndex = 0;
    const indexReplacementMap = [];
    const paramReplacementMap = [];
    regexp = regexp.replace(/#(\d+)|@(\d+)|\.\*\$/g, (_, handlerIndex, paramIndex) => {
      if (handlerIndex !== void 0) {
        indexReplacementMap[++captureIndex] = Number(handlerIndex);
        return "$()";
      }
      if (paramIndex !== void 0) {
        paramReplacementMap[Number(paramIndex)] = ++captureIndex;
        return "";
      }
      return "";
    });
    return [new RegExp(`^${regexp}`), indexReplacementMap, paramReplacementMap];
  }
};

// ../../node_modules/.pnpm/hono@4.12.30/node_modules/hono/dist/router/reg-exp-router/router.js
var nullMatcher = [/^$/, [], /* @__PURE__ */ Object.create(null)];
var wildcardRegExpCache = /* @__PURE__ */ Object.create(null);
function buildWildcardRegExp(path) {
  return wildcardRegExpCache[path] ??= new RegExp(
    path === "*" ? "" : `^${path.replace(
      /\/\*$|([.\\+*[^\]$()])/g,
      (_, metaChar) => metaChar ? `\\${metaChar}` : "(?:|/.*)"
    )}$`
  );
}
__name(buildWildcardRegExp, "buildWildcardRegExp");
function clearWildcardRegExpCache() {
  wildcardRegExpCache = /* @__PURE__ */ Object.create(null);
}
__name(clearWildcardRegExpCache, "clearWildcardRegExpCache");
function buildMatcherFromPreprocessedRoutes(routes) {
  const trie = new Trie();
  const handlerData = [];
  if (routes.length === 0) {
    return nullMatcher;
  }
  const routesWithStaticPathFlag = routes.map(
    (route) => [!/\*|\/:/.test(route[0]), ...route]
  ).sort(
    ([isStaticA, pathA], [isStaticB, pathB]) => isStaticA ? 1 : isStaticB ? -1 : pathA.length - pathB.length
  );
  const staticMap = /* @__PURE__ */ Object.create(null);
  for (let i = 0, j = -1, len = routesWithStaticPathFlag.length; i < len; i++) {
    const [pathErrorCheckOnly, path, handlers] = routesWithStaticPathFlag[i];
    if (pathErrorCheckOnly) {
      staticMap[path] = [handlers.map(([h]) => [h, /* @__PURE__ */ Object.create(null)]), emptyParam];
    } else {
      j++;
    }
    let paramAssoc;
    try {
      paramAssoc = trie.insert(path, j, pathErrorCheckOnly);
    } catch (e) {
      throw e === PATH_ERROR ? new UnsupportedPathError(path) : e;
    }
    if (pathErrorCheckOnly) {
      continue;
    }
    handlerData[j] = handlers.map(([h, paramCount]) => {
      const paramIndexMap = /* @__PURE__ */ Object.create(null);
      paramCount -= 1;
      for (; paramCount >= 0; paramCount--) {
        const [key, value] = paramAssoc[paramCount];
        paramIndexMap[key] = value;
      }
      return [h, paramIndexMap];
    });
  }
  const [regexp, indexReplacementMap, paramReplacementMap] = trie.buildRegExp();
  for (let i = 0, len = handlerData.length; i < len; i++) {
    for (let j = 0, len2 = handlerData[i].length; j < len2; j++) {
      const map = handlerData[i][j]?.[1];
      if (!map) {
        continue;
      }
      const keys = Object.keys(map);
      for (let k = 0, len3 = keys.length; k < len3; k++) {
        map[keys[k]] = paramReplacementMap[map[keys[k]]];
      }
    }
  }
  const handlerMap = [];
  for (const i in indexReplacementMap) {
    handlerMap[i] = handlerData[indexReplacementMap[i]];
  }
  return [regexp, handlerMap, staticMap];
}
__name(buildMatcherFromPreprocessedRoutes, "buildMatcherFromPreprocessedRoutes");
function findMiddleware(middleware, path) {
  if (!middleware) {
    return void 0;
  }
  for (const k of Object.keys(middleware).sort((a, b) => b.length - a.length)) {
    if (buildWildcardRegExp(k).test(path)) {
      return [...middleware[k]];
    }
  }
  return void 0;
}
__name(findMiddleware, "findMiddleware");
var RegExpRouter = class {
  static {
    __name(this, "RegExpRouter");
  }
  name = "RegExpRouter";
  #middleware;
  #routes;
  constructor() {
    this.#middleware = { [METHOD_NAME_ALL]: /* @__PURE__ */ Object.create(null) };
    this.#routes = { [METHOD_NAME_ALL]: /* @__PURE__ */ Object.create(null) };
  }
  add(method, path, handler) {
    const middleware = this.#middleware;
    const routes = this.#routes;
    if (!middleware || !routes) {
      throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    }
    if (!middleware[method]) {
      ;
      [middleware, routes].forEach((handlerMap) => {
        handlerMap[method] = /* @__PURE__ */ Object.create(null);
        Object.keys(handlerMap[METHOD_NAME_ALL]).forEach((p) => {
          handlerMap[method][p] = [...handlerMap[METHOD_NAME_ALL][p]];
        });
      });
    }
    if (path === "/*") {
      path = "*";
    }
    const paramCount = (path.match(/\/:/g) || []).length;
    if (/\*$/.test(path)) {
      const re = buildWildcardRegExp(path);
      if (method === METHOD_NAME_ALL) {
        Object.keys(middleware).forEach((m) => {
          middleware[m][path] ||= findMiddleware(middleware[m], path) || findMiddleware(middleware[METHOD_NAME_ALL], path) || [];
        });
      } else {
        middleware[method][path] ||= findMiddleware(middleware[method], path) || findMiddleware(middleware[METHOD_NAME_ALL], path) || [];
      }
      Object.keys(middleware).forEach((m) => {
        if (method === METHOD_NAME_ALL || method === m) {
          Object.keys(middleware[m]).forEach((p) => {
            re.test(p) && middleware[m][p].push([handler, paramCount]);
          });
        }
      });
      Object.keys(routes).forEach((m) => {
        if (method === METHOD_NAME_ALL || method === m) {
          Object.keys(routes[m]).forEach(
            (p) => re.test(p) && routes[m][p].push([handler, paramCount])
          );
        }
      });
      return;
    }
    const paths = checkOptionalParameter(path) || [path];
    for (let i = 0, len = paths.length; i < len; i++) {
      const path2 = paths[i];
      Object.keys(routes).forEach((m) => {
        if (method === METHOD_NAME_ALL || method === m) {
          routes[m][path2] ||= [
            ...findMiddleware(middleware[m], path2) || findMiddleware(middleware[METHOD_NAME_ALL], path2) || []
          ];
          routes[m][path2].push([handler, paramCount - len + i + 1]);
        }
      });
    }
  }
  match = match;
  buildAllMatchers() {
    const matchers = /* @__PURE__ */ Object.create(null);
    Object.keys(this.#routes).concat(Object.keys(this.#middleware)).forEach((method) => {
      matchers[method] ||= this.#buildMatcher(method);
    });
    this.#middleware = this.#routes = void 0;
    clearWildcardRegExpCache();
    return matchers;
  }
  #buildMatcher(method) {
    const routes = [];
    let hasOwnRoute = method === METHOD_NAME_ALL;
    [this.#middleware, this.#routes].forEach((r) => {
      const ownRoute = r[method] ? Object.keys(r[method]).map((path) => [path, r[method][path]]) : [];
      if (ownRoute.length !== 0) {
        hasOwnRoute ||= true;
        routes.push(...ownRoute);
      } else if (method !== METHOD_NAME_ALL) {
        routes.push(
          ...Object.keys(r[METHOD_NAME_ALL]).map((path) => [path, r[METHOD_NAME_ALL][path]])
        );
      }
    });
    if (!hasOwnRoute) {
      return null;
    } else {
      return buildMatcherFromPreprocessedRoutes(routes);
    }
  }
};

// ../../node_modules/.pnpm/hono@4.12.30/node_modules/hono/dist/router/smart-router/router.js
var SmartRouter = class {
  static {
    __name(this, "SmartRouter");
  }
  name = "SmartRouter";
  #routers = [];
  #routes = [];
  constructor(init) {
    this.#routers = init.routers;
  }
  add(method, path, handler) {
    if (!this.#routes) {
      throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    }
    this.#routes.push([method, path, handler]);
  }
  match(method, path) {
    if (!this.#routes) {
      throw new Error("Fatal error");
    }
    const routers = this.#routers;
    const routes = this.#routes;
    const len = routers.length;
    let i = 0;
    let res;
    for (; i < len; i++) {
      const router = routers[i];
      try {
        for (let i2 = 0, len2 = routes.length; i2 < len2; i2++) {
          router.add(...routes[i2]);
        }
        res = router.match(method, path);
      } catch (e) {
        if (e instanceof UnsupportedPathError) {
          continue;
        }
        throw e;
      }
      this.match = router.match.bind(router);
      this.#routers = [router];
      this.#routes = void 0;
      break;
    }
    if (i === len) {
      throw new Error("Fatal error");
    }
    this.name = `SmartRouter + ${this.activeRouter.name}`;
    return res;
  }
  get activeRouter() {
    if (this.#routes || this.#routers.length !== 1) {
      throw new Error("No active router has been determined yet.");
    }
    return this.#routers[0];
  }
};

// ../../node_modules/.pnpm/hono@4.12.30/node_modules/hono/dist/router/trie-router/node.js
var emptyParams = /* @__PURE__ */ Object.create(null);
var hasChildren = /* @__PURE__ */ __name((children) => {
  for (const _ in children) {
    return true;
  }
  return false;
}, "hasChildren");
var Node2 = class _Node2 {
  static {
    __name(this, "_Node");
  }
  #methods;
  #children;
  #patterns;
  #order = 0;
  #params = emptyParams;
  constructor(method, handler, children) {
    this.#children = children || /* @__PURE__ */ Object.create(null);
    this.#methods = [];
    if (method && handler) {
      const m = /* @__PURE__ */ Object.create(null);
      m[method] = { handler, possibleKeys: [], score: 0 };
      this.#methods = [m];
    }
    this.#patterns = [];
  }
  insert(method, path, handler) {
    this.#order = ++this.#order;
    let curNode = this;
    const parts = splitRoutingPath(path);
    const possibleKeys = [];
    for (let i = 0, len = parts.length; i < len; i++) {
      const p = parts[i];
      const nextP = parts[i + 1];
      const pattern = getPattern(p, nextP);
      const key = Array.isArray(pattern) ? pattern[0] : p;
      if (key in curNode.#children) {
        curNode = curNode.#children[key];
        if (pattern) {
          possibleKeys.push(pattern[1]);
        }
        continue;
      }
      curNode.#children[key] = new _Node2();
      if (pattern) {
        curNode.#patterns.push(pattern);
        possibleKeys.push(pattern[1]);
      }
      curNode = curNode.#children[key];
    }
    curNode.#methods.push({
      [method]: {
        handler,
        possibleKeys: possibleKeys.filter((v, i, a) => a.indexOf(v) === i),
        score: this.#order
      }
    });
    return curNode;
  }
  #pushHandlerSets(handlerSets, node, method, nodeParams, params) {
    for (let i = 0, len = node.#methods.length; i < len; i++) {
      const m = node.#methods[i];
      const handlerSet = m[method] || m[METHOD_NAME_ALL];
      const processedSet = {};
      if (handlerSet !== void 0) {
        handlerSet.params = /* @__PURE__ */ Object.create(null);
        handlerSets.push(handlerSet);
        if (nodeParams !== emptyParams || params && params !== emptyParams) {
          for (let i2 = 0, len2 = handlerSet.possibleKeys.length; i2 < len2; i2++) {
            const key = handlerSet.possibleKeys[i2];
            const processed = processedSet[handlerSet.score];
            handlerSet.params[key] = params?.[key] && !processed ? params[key] : nodeParams[key] ?? params?.[key];
            processedSet[handlerSet.score] = true;
          }
        }
      }
    }
  }
  search(method, path) {
    const handlerSets = [];
    this.#params = emptyParams;
    const curNode = this;
    let curNodes = [curNode];
    const parts = splitPath(path);
    const curNodesQueue = [];
    const len = parts.length;
    let partOffsets = null;
    for (let i = 0; i < len; i++) {
      const part = parts[i];
      const isLast = i === len - 1;
      const tempNodes = [];
      for (let j = 0, len2 = curNodes.length; j < len2; j++) {
        const node = curNodes[j];
        const nextNode = node.#children[part];
        if (nextNode) {
          nextNode.#params = node.#params;
          if (isLast) {
            if (nextNode.#children["*"]) {
              this.#pushHandlerSets(handlerSets, nextNode.#children["*"], method, node.#params);
            }
            this.#pushHandlerSets(handlerSets, nextNode, method, node.#params);
          } else {
            tempNodes.push(nextNode);
          }
        }
        for (let k = 0, len3 = node.#patterns.length; k < len3; k++) {
          const pattern = node.#patterns[k];
          const params = node.#params === emptyParams ? {} : { ...node.#params };
          if (pattern === "*") {
            const astNode = node.#children["*"];
            if (astNode) {
              this.#pushHandlerSets(handlerSets, astNode, method, node.#params);
              astNode.#params = params;
              tempNodes.push(astNode);
            }
            continue;
          }
          const [key, name, matcher] = pattern;
          if (!part && !(matcher instanceof RegExp)) {
            continue;
          }
          const child = node.#children[key];
          if (matcher instanceof RegExp) {
            if (partOffsets === null) {
              partOffsets = new Array(len);
              let offset = path[0] === "/" ? 1 : 0;
              for (let p = 0; p < len; p++) {
                partOffsets[p] = offset;
                offset += parts[p].length + 1;
              }
            }
            const restPathString = path.substring(partOffsets[i]);
            const m = matcher.exec(restPathString);
            if (m) {
              params[name] = m[0];
              this.#pushHandlerSets(handlerSets, child, method, node.#params, params);
              if (m[0].length === restPathString.length && child.#children["*"]) {
                this.#pushHandlerSets(
                  handlerSets,
                  child.#children["*"],
                  method,
                  node.#params,
                  params
                );
              }
              if (hasChildren(child.#children)) {
                child.#params = params;
                const componentCount = m[0].match(/\//)?.length ?? 0;
                const targetCurNodes = curNodesQueue[componentCount] ||= [];
                targetCurNodes.push(child);
              }
              continue;
            }
          }
          if (matcher === true || matcher.test(part)) {
            params[name] = part;
            if (isLast) {
              this.#pushHandlerSets(handlerSets, child, method, params, node.#params);
              if (child.#children["*"]) {
                this.#pushHandlerSets(
                  handlerSets,
                  child.#children["*"],
                  method,
                  params,
                  node.#params
                );
              }
            } else {
              child.#params = params;
              tempNodes.push(child);
            }
          }
        }
      }
      const shifted = curNodesQueue.shift();
      curNodes = shifted ? tempNodes.concat(shifted) : tempNodes;
    }
    if (handlerSets.length > 1) {
      handlerSets.sort((a, b) => {
        return a.score - b.score;
      });
    }
    return [handlerSets.map(({ handler, params }) => [handler, params])];
  }
};

// ../../node_modules/.pnpm/hono@4.12.30/node_modules/hono/dist/router/trie-router/router.js
var TrieRouter = class {
  static {
    __name(this, "TrieRouter");
  }
  name = "TrieRouter";
  #node;
  constructor() {
    this.#node = new Node2();
  }
  add(method, path, handler) {
    const results = checkOptionalParameter(path);
    if (results) {
      for (let i = 0, len = results.length; i < len; i++) {
        this.#node.insert(method, results[i], handler);
      }
      return;
    }
    this.#node.insert(method, path, handler);
  }
  match(method, path) {
    return this.#node.search(method, path);
  }
};

// ../../node_modules/.pnpm/hono@4.12.30/node_modules/hono/dist/hono.js
var Hono2 = class extends Hono {
  static {
    __name(this, "Hono");
  }
  /**
   * Creates an instance of the Hono class.
   *
   * @param options - Optional configuration options for the Hono instance.
   */
  constructor(options = {}) {
    super(options);
    this.router = options.router ?? new SmartRouter({
      routers: [new RegExpRouter(), new TrieRouter()]
    });
  }
};

// src/middleware/logger.ts
var SLOW_MS = 200;
function clientIp(c) {
  return c.req.header("CF-Connecting-IP") ?? c.req.header("X-Forwarded-For")?.split(",")[0]?.trim();
}
__name(clientIp, "clientIp");
function traceId(c) {
  return c.get("traceId") ?? crypto.randomUUID();
}
__name(traceId, "traceId");
function logJson(level, message, fields = {}, tid) {
  console.log(
    JSON.stringify({
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      level,
      service: "classsync-api",
      trace_id: tid ?? crypto.randomUUID(),
      message,
      ...fields
    })
  );
}
__name(logJson, "logJson");
function logAuthFailure(c, reason, route) {
  logJson(
    "WARN",
    "auth failure",
    {
      route,
      reason,
      client_ip: clientIp(c)
    },
    traceId(c)
  );
}
__name(logAuthFailure, "logAuthFailure");
function logFeatureSuccess(c, feature, action, fields = {}) {
  logJson(
    "INFO",
    `${feature} ${action}`,
    { feature, action, ...fields },
    traceId(c)
  );
}
__name(logFeatureSuccess, "logFeatureSuccess");
function logFeatureError(c, feature, action, err2, fields = {}) {
  const message = err2 instanceof Error ? err2.message : String(err2);
  logJson(
    "ERROR",
    `${feature} ${action} failed`,
    {
      feature,
      action,
      error: message,
      ...fields
    },
    traceId(c)
  );
}
__name(logFeatureError, "logFeatureError");
function logger() {
  return async (c, next) => {
    c.set("traceId", crypto.randomUUID());
    const start = Date.now();
    try {
      await next();
    } catch (err2) {
      logFeatureError(c, "api", c.req.method + " " + c.req.path, err2);
      throw err2;
    } finally {
      const duration_ms = Date.now() - start;
      const route = `${c.req.method} ${c.req.path}`;
      const status = c.res.status;
      logJson(
        "INFO",
        "request complete",
        { route, duration_ms, status },
        traceId(c)
      );
      if (duration_ms > SLOW_MS) {
        logJson(
          "WARN",
          "slow request",
          { route, duration_ms, threshold_ms: SLOW_MS },
          traceId(c)
        );
      }
    }
  };
}
__name(logger, "logger");
function logStartup(environment) {
  logJson("INFO", "worker cold start", { environment, d1_binding: "DB" });
}
__name(logStartup, "logStartup");

// ../../node_modules/.pnpm/hono@4.12.30/node_modules/hono/dist/utils/cookie.js
var validCookieNameRegEx = /^[\w!#$%&'*.^`|~+-]+$/;
var validCookieValueRegEx = /^[ !#-:<-[\]-~]*$/;
var trimCookieWhitespace = /* @__PURE__ */ __name((value) => {
  let start = 0;
  let end = value.length;
  while (start < end) {
    const charCode = value.charCodeAt(start);
    if (charCode !== 32 && charCode !== 9) {
      break;
    }
    start++;
  }
  while (end > start) {
    const charCode = value.charCodeAt(end - 1);
    if (charCode !== 32 && charCode !== 9) {
      break;
    }
    end--;
  }
  return start === 0 && end === value.length ? value : value.slice(start, end);
}, "trimCookieWhitespace");
var parse = /* @__PURE__ */ __name((cookie, name) => {
  if (name && cookie.indexOf(name) === -1) {
    return {};
  }
  const pairs = cookie.split(";");
  const parsedCookie = /* @__PURE__ */ Object.create(null);
  for (const pairStr of pairs) {
    const valueStartPos = pairStr.indexOf("=");
    if (valueStartPos === -1) {
      continue;
    }
    const cookieName = trimCookieWhitespace(pairStr.substring(0, valueStartPos));
    if (name && name !== cookieName || !validCookieNameRegEx.test(cookieName) || cookieName in parsedCookie) {
      continue;
    }
    let cookieValue = trimCookieWhitespace(pairStr.substring(valueStartPos + 1));
    if (cookieValue.startsWith('"') && cookieValue.endsWith('"')) {
      cookieValue = cookieValue.slice(1, -1);
    }
    if (validCookieValueRegEx.test(cookieValue)) {
      parsedCookie[cookieName] = cookieValue.indexOf("%") !== -1 ? tryDecode(cookieValue, decodeURIComponent_) : cookieValue;
      if (name) {
        break;
      }
    }
  }
  return parsedCookie;
}, "parse");
var _serialize = /* @__PURE__ */ __name((name, value, opt = {}) => {
  if (!validCookieNameRegEx.test(name)) {
    throw new Error("Invalid cookie name");
  }
  let cookie = `${name}=${value}`;
  if (name.startsWith("__Secure-") && !opt.secure) {
    throw new Error("__Secure- Cookie must have Secure attributes");
  }
  if (name.startsWith("__Host-")) {
    if (!opt.secure) {
      throw new Error("__Host- Cookie must have Secure attributes");
    }
    if (opt.path !== "/") {
      throw new Error('__Host- Cookie must have Path attributes with "/"');
    }
    if (opt.domain) {
      throw new Error("__Host- Cookie must not have Domain attributes");
    }
  }
  for (const key of ["domain", "path", "sameSite", "priority"]) {
    if (opt[key] && /[;\r\n]/.test(opt[key])) {
      throw new Error(`${key} must not contain ";", "\\r", or "\\n"`);
    }
  }
  if (opt && typeof opt.maxAge === "number" && opt.maxAge >= 0) {
    if (opt.maxAge > 3456e4) {
      throw new Error(
        "Cookies Max-Age SHOULD NOT be greater than 400 days (34560000 seconds) in duration."
      );
    }
    cookie += `; Max-Age=${opt.maxAge | 0}`;
  }
  if (opt.domain && opt.prefix !== "host") {
    cookie += `; Domain=${opt.domain}`;
  }
  if (opt.path) {
    cookie += `; Path=${opt.path}`;
  }
  if (opt.expires) {
    if (opt.expires.getTime() - Date.now() > 3456e7) {
      throw new Error(
        "Cookies Expires SHOULD NOT be greater than 400 days (34560000 seconds) in the future."
      );
    }
    cookie += `; Expires=${opt.expires.toUTCString()}`;
  }
  if (opt.httpOnly) {
    cookie += "; HttpOnly";
  }
  if (opt.secure) {
    cookie += "; Secure";
  }
  if (opt.sameSite) {
    cookie += `; SameSite=${opt.sameSite.charAt(0).toUpperCase() + opt.sameSite.slice(1)}`;
  }
  if (opt.priority) {
    cookie += `; Priority=${opt.priority.charAt(0).toUpperCase() + opt.priority.slice(1)}`;
  }
  if (opt.partitioned) {
    if (!opt.secure) {
      throw new Error("Partitioned Cookie must have Secure attributes");
    }
    cookie += "; Partitioned";
  }
  return cookie;
}, "_serialize");
var serialize = /* @__PURE__ */ __name((name, value, opt) => {
  value = encodeURIComponent(value);
  return _serialize(name, value, opt);
}, "serialize");

// ../../node_modules/.pnpm/hono@4.12.30/node_modules/hono/dist/helper/cookie/index.js
var getCookie = /* @__PURE__ */ __name((c, key, prefix) => {
  const cookie = c.req.raw.headers.get("Cookie");
  if (typeof key === "string") {
    if (!cookie) {
      return void 0;
    }
    let finalKey = key;
    if (prefix === "secure") {
      finalKey = "__Secure-" + key;
    } else if (prefix === "host") {
      finalKey = "__Host-" + key;
    }
    const obj2 = parse(cookie, finalKey);
    return obj2[finalKey];
  }
  if (!cookie) {
    return {};
  }
  const obj = parse(cookie);
  return obj;
}, "getCookie");
var generateCookie = /* @__PURE__ */ __name((name, value, opt) => {
  let cookie;
  if (opt?.prefix === "secure") {
    cookie = serialize("__Secure-" + name, value, { path: "/", ...opt, secure: true });
  } else if (opt?.prefix === "host") {
    cookie = serialize("__Host-" + name, value, {
      ...opt,
      path: "/",
      secure: true,
      domain: void 0
    });
  } else {
    cookie = serialize(name, value, { path: "/", ...opt });
  }
  return cookie;
}, "generateCookie");
var setCookie = /* @__PURE__ */ __name((c, name, value, opt) => {
  const cookie = generateCookie(name, value, opt);
  c.header("Set-Cookie", cookie, { append: true });
}, "setCookie");
var deleteCookie = /* @__PURE__ */ __name((c, name, opt) => {
  const deletedCookie = getCookie(c, name, opt?.prefix);
  setCookie(c, name, "", { ...opt, maxAge: 0 });
  return deletedCookie;
}, "deleteCookie");

// src/modules/auth/user-store.ts
var USER_PREFIX = "user:";
var ID_PREFIX = "user_id:";
var SEED_PASSWORD = "CorrectHorseBattery1!";
var SEEDS = [
  {
    id: "usr_seed_admin",
    email: "admin@classsync.school",
    phone: null,
    display_name: "Admin",
    roles: ["Admin"]
  },
  {
    id: "usr_seed_teacher",
    email: "teacher@classsync.school",
    phone: null,
    display_name: "Teacher",
    roles: ["Teacher"]
  },
  {
    id: "usr_seed_parent",
    email: "parent@classsync.school",
    phone: null,
    display_name: "Parent",
    roles: ["LinkedContact"]
  },
  {
    id: "usr_seed_dual",
    email: "dual@classsync.school",
    phone: null,
    display_name: "Dual Role",
    roles: ["Teacher", "LinkedContact"]
  }
];
async function pbkdf2Hash(password, saltB64) {
  const enc = new TextEncoder();
  const salt = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0));
  const keyMaterial = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, [
    "deriveBits"
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 1e5, hash: "SHA-256" },
    keyMaterial,
    256
  );
  const hash = btoa(String.fromCharCode(...new Uint8Array(bits)));
  return `pbkdf2:100000:${saltB64}:${hash}`;
}
__name(pbkdf2Hash, "pbkdf2Hash");
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const saltB64 = btoa(String.fromCharCode(...salt));
  return pbkdf2Hash(password, saltB64);
}
__name(hashPassword, "hashPassword");
async function verifyPassword(password, stored) {
  const parts = stored.split(":");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const [, , saltB64, expect] = parts;
  const next = await pbkdf2Hash(password, saltB64);
  return next.split(":")[3] === expect;
}
__name(verifyPassword, "verifyPassword");
function keyFor(identifier) {
  return `${USER_PREFIX}${identifier.toLowerCase()}`;
}
__name(keyFor, "keyFor");
async function putUser(kv, user) {
  await kv.put(keyFor(user.email), JSON.stringify(user));
  await kv.put(`${ID_PREFIX}${user.id}`, JSON.stringify(user));
  if (user.phone) await kv.put(keyFor(user.phone), JSON.stringify(user));
}
__name(putUser, "putUser");
async function ensureSeedUsers(kv) {
  for (const seed of SEEDS) {
    const existing = await kv.get(keyFor(seed.email));
    if (existing) continue;
    const user = {
      ...seed,
      password_hash: await hashPassword(SEED_PASSWORD)
    };
    await putUser(kv, user);
  }
}
__name(ensureSeedUsers, "ensureSeedUsers");
async function findUserByIdentifier(kv, identifier) {
  await ensureSeedUsers(kv);
  const byEmail = await kv.get(keyFor(identifier));
  if (byEmail) return JSON.parse(byEmail);
  return null;
}
__name(findUserByIdentifier, "findUserByIdentifier");
async function findUserById(kv, userId) {
  await ensureSeedUsers(kv);
  const raw2 = await kv.get(`${ID_PREFIX}${userId}`);
  if (!raw2) return null;
  return JSON.parse(raw2);
}
__name(findUserById, "findUserById");
async function updateUserPassword(kv, user, password) {
  const next = { ...user, password_hash: await hashPassword(password) };
  await putUser(kv, next);
  return next;
}
__name(updateUserPassword, "updateUserPassword");
function requiresModeSelection(roles) {
  return roles.includes("Teacher") && roles.includes("LinkedContact");
}
__name(requiresModeSelection, "requiresModeSelection");
function resolveInitialMode(roles) {
  if (requiresModeSelection(roles)) return null;
  if (roles.includes("Admin")) return "Admin";
  if (roles.includes("Teacher")) return "Teacher";
  if (roles.includes("LinkedContact")) return "LinkedContact";
  return null;
}
__name(resolveInitialMode, "resolveInitialMode");
function toMeUser(user, activeMode) {
  return {
    id: user.id,
    display_name: user.display_name,
    roles: user.roles,
    email: user.email,
    active_mode: activeMode,
    ...user.phone ? { phone: user.phone } : {}
  };
}
__name(toMeUser, "toMeUser");
async function createAuthUser(kv, input) {
  await ensureSeedUsers(kv);
  const email = input.email.trim().toLowerCase();
  if (await findUserByIdentifier(kv, email)) {
    throw new Error("USER_EXISTS");
  }
  const user = {
    id: `usr_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`,
    email,
    phone: input.phone ?? null,
    display_name: input.display_name.trim(),
    roles: input.roles,
    password_hash: await hashPassword(input.password)
  };
  await putUser(kv, user);
  return user;
}
__name(createAuthUser, "createAuthUser");
async function updateAuthUserProfile(kv, userId, patch) {
  const user = await findUserById(kv, userId);
  if (!user) return null;
  const next = {
    ...user,
    ...patch.display_name !== void 0 ? { display_name: patch.display_name.trim() } : {},
    ...patch.email !== void 0 ? { email: patch.email.trim().toLowerCase() } : {},
    ...patch.phone !== void 0 ? { phone: patch.phone } : {}
  };
  await putUser(kv, next);
  return next;
}
__name(updateAuthUserProfile, "updateAuthUserProfile");

// src/modules/auth/session-store.ts
var PREFIX = "session:";
var TTL_S = 60 * 60 * 24 * 14;
async function createSession(kv, userId, activeMode) {
  const id2 = crypto.randomUUID();
  const expiresAt = Date.now() + TTL_S * 1e3;
  const record = { id: id2, userId, expiresAt, activeMode };
  await kv.put(`${PREFIX}${id2}`, JSON.stringify(record), { expirationTtl: TTL_S });
  return record;
}
__name(createSession, "createSession");
async function getSession(kv, sessionId) {
  const raw2 = await kv.get(`${PREFIX}${sessionId}`);
  if (!raw2) return null;
  const parsed = JSON.parse(raw2);
  if (parsed.expiresAt <= Date.now()) {
    await kv.delete(`${PREFIX}${sessionId}`);
    return null;
  }
  const record = {
    id: parsed.id,
    userId: parsed.userId,
    expiresAt: parsed.expiresAt,
    activeMode: parsed.activeMode ?? null
  };
  return record;
}
__name(getSession, "getSession");
async function updateSessionMode(kv, sessionId, activeMode) {
  const record = await getSession(kv, sessionId);
  if (!record) return null;
  const next = { ...record, activeMode };
  const ttl = Math.max(1, Math.floor((record.expiresAt - Date.now()) / 1e3));
  await kv.put(`${PREFIX}${sessionId}`, JSON.stringify(next), { expirationTtl: ttl });
  return next;
}
__name(updateSessionMode, "updateSessionMode");
async function deleteSession(kv, sessionId) {
  await kv.delete(`${PREFIX}${sessionId}`);
}
__name(deleteSession, "deleteSession");

// src/middleware/session-auth.ts
var COOKIE = "classsync_session";
async function sessionAuth(c, next) {
  const route = `${c.req.method} ${c.req.path}`;
  const bearer = c.req.header("Authorization")?.replace(/^Bearer\s+/i, "")?.trim();
  const cookie = getCookie(c, COOKIE);
  const token = bearer || cookie;
  if (!token) {
    logAuthFailure(c, "missing_token", route);
    return c.json({ error: { code: "UNAUTHENTICATED", message: "Authentication required" } }, 401);
  }
  const session = await getSession(c.env.KV, token);
  if (!session) {
    logAuthFailure(c, "invalid_session", route);
    return c.json({ error: { code: "UNAUTHENTICATED", message: "Invalid or expired session" } }, 401);
  }
  const user = await findUserById(c.env.KV, session.userId);
  if (!user) {
    logAuthFailure(c, "user_not_found", route);
    return c.json({ error: { code: "UNAUTHENTICATED", message: "User not found" } }, 401);
  }
  c.set("session", session);
  c.set("userId", session.userId);
  c.set("user", user);
  c.set("activeMode", session.activeMode);
  await next();
}
__name(sessionAuth, "sessionAuth");

// src/modules/health/routes.ts
async function checkDb(env) {
  try {
    await env.DB.prepare("SELECT 1").first();
    return "ok";
  } catch {
    return "error";
  }
}
__name(checkDb, "checkDb");
async function getHealth(c) {
  const db = await checkDb(c.env);
  const body = {
    status: db === "ok" ? "ok" : "degraded",
    db,
    uptime_s: 0
  };
  if (db !== "ok") {
    return c.json(body, 503);
  }
  return c.json({ status: "ok", db, uptime_s: 0 });
}
__name(getHealth, "getHealth");

// src/middleware/rbac.ts
function requireCapability(...allowed) {
  return async (c, next) => {
    const user = c.get("user");
    const route = `${c.req.method} ${c.req.path}`;
    const has = allowed.some((role) => user.roles.includes(role));
    if (!has) {
      logAuthFailure(c, "missing_capability", route);
      return c.json(
        { error: { code: "FORBIDDEN", message: "Insufficient capability for this resource" } },
        403
      );
    }
    await next();
  };
}
__name(requireCapability, "requireCapability");
function requireMode(...allowed) {
  return async (c, next) => {
    const route = `${c.req.method} ${c.req.path}`;
    const activeMode = c.get("activeMode");
    if (activeMode == null) {
      logAuthFailure(c, "mode_required", route);
      return c.json(
        { error: { code: "MODE_REQUIRED", message: "Select Teacher or Parent mode first" } },
        403
      );
    }
    if (!allowed.includes(activeMode)) {
      logAuthFailure(c, "wrong_mode", route);
      return c.json(
        { error: { code: "WRONG_MODE", message: "Active mode cannot access this resource" } },
        403
      );
    }
    await next();
  };
}
__name(requireMode, "requireMode");

// src/modules/auth/audit-store.ts
var PREFIX2 = "audit:";
var TTL_S2 = 60 * 60 * 24 * 90;
async function appendAuditEvent(kv, event) {
  const record = {
    id: crypto.randomUUID(),
    at: (/* @__PURE__ */ new Date()).toISOString(),
    ...event
  };
  await kv.put(`${PREFIX2}${record.id}`, JSON.stringify(record), { expirationTtl: TTL_S2 });
  return record;
}
__name(appendAuditEvent, "appendAuditEvent");

// src/modules/auth/client-channel.ts
function clientChannelFromHeader(header) {
  return header?.toLowerCase() === "mobile" ? "mobile" : "web";
}
__name(clientChannelFromHeader, "clientChannelFromHeader");
function canLoginOnChannel(roles, channel) {
  if (channel === "web") return roles.includes("Admin");
  return roles.some((role) => role === "Teacher" || role === "LinkedContact");
}
__name(canLoginOnChannel, "canLoginOnChannel");

// src/modules/auth/reset-store.ts
var PREFIX3 = "reset:";
var TEST_SEAM_KEY = "reset:test";
var TTL_S3 = 60 * 60;
async function hashToken(token) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(hashToken, "hashToken");
async function issueResetToken(kv, userId, { exposeTestKey }) {
  const token = crypto.randomUUID() + crypto.randomUUID();
  const hash = await hashToken(token);
  const record = {
    userId,
    expiresAt: Date.now() + TTL_S3 * 1e3,
    used: false
  };
  await kv.put(`${PREFIX3}${hash}`, JSON.stringify(record), { expirationTtl: TTL_S3 });
  if (exposeTestKey) await kv.put(TEST_SEAM_KEY, token, { expirationTtl: TTL_S3 });
  return token;
}
__name(issueResetToken, "issueResetToken");
async function consumeResetToken(kv, token) {
  const hash = await hashToken(token);
  const raw2 = await kv.get(`${PREFIX3}${hash}`);
  if (!raw2) return { ok: false, reason: "invalid" };
  const record = JSON.parse(raw2);
  if (record.used) return { ok: false, reason: "used" };
  if (record.expiresAt <= Date.now()) return { ok: false, reason: "expired" };
  record.used = true;
  await kv.put(`${PREFIX3}${hash}`, JSON.stringify(record), { expirationTtl: 60 });
  await kv.delete(TEST_SEAM_KEY);
  return { ok: true, userId: record.userId };
}
__name(consumeResetToken, "consumeResetToken");

// src/modules/auth/routes.ts
var COOKIE2 = "classsync_session";
function sessionCookieOpts(env) {
  const dev = isDev(env);
  return {
    httpOnly: true,
    secure: !dev,
    sameSite: "Lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 14
  };
}
__name(sessionCookieOpts, "sessionCookieOpts");
var FEATURE = "auth";
function isMobileClient(c) {
  return clientChannelFromHeader(c.req.header("X-Client")) === "mobile";
}
__name(isMobileClient, "isMobileClient");
function isDev(env) {
  return String(env.ENVIRONMENT ?? "dev") === "dev";
}
__name(isDev, "isDev");
function availableModes(roles) {
  return [...roles];
}
__name(availableModes, "availableModes");
async function postLogin(c) {
  const start = Date.now();
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: { code: "VALIDATION_ERROR", message: "Invalid JSON body" } }, 400);
  }
  const identifier = body.identifier?.trim();
  const password = body.password;
  if (!identifier || !password) {
    return c.json(
      { error: { code: "VALIDATION_ERROR", message: "identifier and password required" } },
      400
    );
  }
  await ensureSeedUsers(c.env.KV);
  const user = await findUserByIdentifier(c.env.KV, identifier);
  if (!user || !await verifyPassword(password, user.password_hash)) {
    logAuthFailure(c, "invalid_credentials", "POST /v1/auth/login");
    return c.json({ error: { code: "INVALID_CREDENTIALS", message: "Invalid credentials" } }, 401);
  }
  const channel = clientChannelFromHeader(c.req.header("X-Client"));
  if (!canLoginOnChannel(user.roles, channel)) {
    logAuthFailure(c, "wrong_client", "POST /v1/auth/login");
    return c.json(
      {
        error: {
          code: "WRONG_CLIENT",
          message: channel === "web" ? "Use the ClassSync mobile app to sign in with this account." : "Use the ClassSync admin web portal to sign in with this account."
        }
      },
      403
    );
  }
  const initialMode = resolveInitialMode(user.roles);
  const session = await createSession(c.env.KV, user.id, initialMode);
  const me = toMeUser(user, initialMode);
  logFeatureSuccess(c, FEATURE, "login", {
    user_id: user.id,
    duration_ms: Date.now() - start,
    client: isMobileClient(c) ? "mobile" : "web"
  });
  if (isMobileClient(c)) {
    return c.json({ user: me, access_token: session.id });
  }
  setCookie(c, COOKIE2, session.id, sessionCookieOpts(c.env));
  return c.json({ user: me });
}
__name(postLogin, "postLogin");
async function postLogout(c) {
  const start = Date.now();
  const session = c.get("session");
  await deleteSession(c.env.KV, session.id);
  deleteCookie(c, COOKIE2, { path: "/" });
  logFeatureSuccess(c, FEATURE, "logout", {
    user_id: session.userId,
    duration_ms: Date.now() - start
  });
  return c.body(null, 204);
}
__name(postLogout, "postLogout");
async function getMe(c) {
  const start = Date.now();
  const user = c.get("user");
  const activeMode = c.get("activeMode");
  logFeatureSuccess(c, FEATURE, "me", {
    user_id: user.id,
    duration_ms: Date.now() - start
  });
  return c.json({
    user: toMeUser(user, activeMode),
    requires_mode_selection: requiresModeSelection(user.roles) && activeMode == null,
    available_modes: availableModes(user.roles)
  });
}
__name(getMe, "getMe");
async function postMode(c) {
  const start = Date.now();
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: { code: "VALIDATION_ERROR", message: "Invalid JSON body" } }, 400);
  }
  const mode = body.mode;
  if (mode !== "Teacher" && mode !== "LinkedContact") {
    return c.json(
      { error: { code: "VALIDATION_ERROR", message: "mode must be Teacher or LinkedContact" } },
      400
    );
  }
  const user = c.get("user");
  if (!user.roles.includes(mode)) {
    logAuthFailure(c, "mode_not_allowed", "POST /v1/mode");
    return c.json({ error: { code: "FORBIDDEN", message: "Mode not allowed for this user" } }, 403);
  }
  const session = c.get("session");
  const updated = await updateSessionMode(c.env.KV, session.id, mode);
  if (!updated) {
    return c.json({ error: { code: "UNAUTHENTICATED", message: "Invalid session" } }, 401);
  }
  await appendAuditEvent(c.env.KV, {
    actorUserId: user.id,
    action: "mode_switch",
    meta: { mode, session_id: session.id }
  });
  logFeatureSuccess(c, "rbac", "mode_switch", {
    user_id: user.id,
    duration_ms: Date.now() - start,
    mode
  });
  return c.json({ active_mode: mode });
}
__name(postMode, "postMode");
async function postForgotPassword(c) {
  const start = Date.now();
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: { code: "VALIDATION_ERROR", message: "Invalid JSON body" } }, 400);
  }
  const identifier = body.identifier?.trim();
  if (!identifier) {
    return c.json({ error: { code: "VALIDATION_ERROR", message: "identifier required" } }, 400);
  }
  const user = await findUserByIdentifier(c.env.KV, identifier);
  if (user) {
    await issueResetToken(c.env.KV, user.id, { exposeTestKey: isDev(c.env) });
    logFeatureSuccess(c, FEATURE, "forgot_password", {
      user_id: user.id,
      duration_ms: Date.now() - start
    });
  }
  return c.json({ accepted: true }, 202);
}
__name(postForgotPassword, "postForgotPassword");
async function postResetPassword(c) {
  const start = Date.now();
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: { code: "VALIDATION_ERROR", message: "Invalid JSON body" } }, 400);
  }
  const token = body.token?.trim();
  const password = body.password;
  if (!token || !password || password.length < 8) {
    return c.json(
      { error: { code: "VALIDATION_ERROR", message: "token and password (min 8) required" } },
      400
    );
  }
  const result = await consumeResetToken(c.env.KV, token);
  if (!result.ok) {
    logAuthFailure(c, `reset_token_${result.reason}`, "POST /v1/auth/reset-password");
    return c.json(
      {
        error: {
          code: "RESET_TOKEN_INVALID",
          message: result.reason === "used" ? "Reset token already used" : result.reason === "expired" ? "Reset token expired" : "Reset token invalid"
        }
      },
      422
    );
  }
  const user = await findUserById(c.env.KV, result.userId);
  if (!user) {
    logAuthFailure(c, "reset_token_invalid", "POST /v1/auth/reset-password");
    return c.json({ error: { code: "RESET_TOKEN_INVALID", message: "Reset token invalid" } }, 422);
  }
  await updateUserPassword(c.env.KV, user, password);
  logFeatureSuccess(c, FEATURE, "reset_password", {
    user_id: user.id,
    duration_ms: Date.now() - start
  });
  return c.body(null, 204);
}
__name(postResetPassword, "postResetPassword");
async function getRbacAdminOnly(c) {
  return c.json({ ok: true });
}
__name(getRbacAdminOnly, "getRbacAdminOnly");
async function postRbacTeacherOnly(c) {
  return c.json({ ok: true });
}
__name(postRbacTeacherOnly, "postRbacTeacherOnly");
async function getRbacLinkedContactOnly(c) {
  return c.json({ ok: true });
}
__name(getRbacLinkedContactOnly, "getRbacLinkedContactOnly");

// src/middleware/rate-limit.ts
function rateLimit(options) {
  return async (c, next) => {
    if ((c.env.ENVIRONMENT ?? "dev") === "dev") {
      await next();
      return;
    }
    const ip = c.req.header("CF-Connecting-IP") || c.req.header("X-Forwarded-For")?.split(",")[0]?.trim() || "unknown";
    const key = `${options.keyPrefix}:${ip}`;
    const currentStr = await c.env.KV.get(key);
    const current = currentStr ? parseInt(currentStr, 10) : 0;
    const nextCount = current + 1;
    await c.env.KV.put(key, nextCount.toString(), { expirationTtl: options.windowSecs });
    if (nextCount > options.maxRequests) {
      return c.json({ error: { code: "RATE_LIMITED", message: "Too many requests" } }, 429);
    }
    await next();
  };
}
__name(rateLimit, "rateLimit");

// src/modules/roster/roster-store.ts
var P = {
  teacher: "roster:teacher:",
  lc: "roster:lc:",
  lcUser: "roster:lc_user:",
  student: "roster:student:",
  link: "roster:link:",
  studentLinks: "roster:student_links:",
  class: "roster:class:",
  division: "roster:division:",
  subject: "roster:subject:",
  classTeacher: "roster:class_teacher:",
  teaching: "roster:teaching:",
  listTeachers: "roster:list:teachers",
  listLc: "roster:list:lc",
  listStudents: "roster:list:students",
  listClasses: "roster:list:classes",
  listSubjects: "roster:list:subjects",
  listClassTeachers: "roster:list:class_teachers",
  listTeaching: "roster:list:teaching"
};
function id() {
  return crypto.randomUUID();
}
__name(id, "id");
async function getJson(kv, key) {
  const raw2 = await kv.get(key);
  return raw2 ? JSON.parse(raw2) : null;
}
__name(getJson, "getJson");
async function putJson(kv, key, value) {
  await kv.put(key, JSON.stringify(value));
}
__name(putJson, "putJson");
async function appendId(kv, listKey, entityId) {
  const ids = await getJson(kv, listKey) ?? [];
  if (!ids.includes(entityId)) {
    ids.push(entityId);
    await putJson(kv, listKey, ids);
  }
}
__name(appendId, "appendId");
async function studentLinkIds(kv, studentId) {
  return await getJson(kv, `${P.studentLinks}${studentId}`) ?? [];
}
__name(studentLinkIds, "studentLinkIds");
async function setStudentLinkIds(kv, studentId, linkIds) {
  await putJson(kv, `${P.studentLinks}${studentId}`, linkIds);
}
__name(setStudentLinkIds, "setStudentLinkIds");
async function ensureSeedLinkedContact(kv) {
  const user = await findUserById(kv, "usr_seed_parent");
  if (!user) throw new Error("seed parent missing");
  const existing = await getJson(kv, `${P.lcUser}${user.id}`);
  if (existing) return existing;
  const lc = {
    id: "lc_seed_parent",
    user_id: user.id,
    display_name: user.display_name,
    email: user.email,
    phone: null,
    status: "active"
  };
  await putJson(kv, `${P.lc}${lc.id}`, lc);
  await putJson(kv, `${P.lcUser}${user.id}`, lc);
  await appendId(kv, P.listLc, lc.id);
  return lc;
}
__name(ensureSeedLinkedContact, "ensureSeedLinkedContact");
async function findLinkedContactByUserId(kv, userId) {
  await ensureSeedLinkedContact(kv);
  return getJson(kv, `${P.lcUser}${userId}`);
}
__name(findLinkedContactByUserId, "findLinkedContactByUserId");
async function listTeachers(kv) {
  const ids = await getJson(kv, P.listTeachers) ?? [];
  const out = [];
  for (const tid of ids) {
    const t = await getJson(kv, `${P.teacher}${tid}`);
    if (t) out.push(t);
  }
  return out;
}
__name(listTeachers, "listTeachers");
async function createTeacher(kv, input) {
  const user = await createAuthUser(kv, {
    email: input.email,
    display_name: input.display_name,
    password: input.password,
    roles: ["Teacher"]
  });
  const teacher = {
    id: `tch_${id().slice(0, 8)}`,
    user_id: user.id,
    display_name: user.display_name,
    email: user.email,
    status: "active"
  };
  await putJson(kv, `${P.teacher}${teacher.id}`, teacher);
  await appendId(kv, P.listTeachers, teacher.id);
  return teacher;
}
__name(createTeacher, "createTeacher");
async function getTeacher(kv, teacherId) {
  return getJson(kv, `${P.teacher}${teacherId}`);
}
__name(getTeacher, "getTeacher");
async function updateTeacher(kv, teacherId, patch) {
  const teacher = await getTeacher(kv, teacherId);
  if (!teacher) return null;
  if (patch.display_name !== void 0 || patch.email !== void 0) {
    await updateAuthUserProfile(kv, teacher.user_id, patch);
    const user = await findUserById(kv, teacher.user_id);
    if (user) {
      teacher.display_name = user.display_name;
      teacher.email = user.email;
    }
  }
  await putJson(kv, `${P.teacher}${teacherId}`, teacher);
  return teacher;
}
__name(updateTeacher, "updateTeacher");
async function deactivateTeacher(kv, teacherId) {
  const teacher = await getTeacher(kv, teacherId);
  if (!teacher) return null;
  teacher.status = "inactive";
  await putJson(kv, `${P.teacher}${teacherId}`, teacher);
  return teacher;
}
__name(deactivateTeacher, "deactivateTeacher");
async function listLinkedContacts(kv) {
  const ids = await getJson(kv, P.listLc) ?? [];
  const out = [];
  for (const lid of ids) {
    const lc = await getJson(kv, `${P.lc}${lid}`);
    if (lc) out.push(lc);
  }
  return out;
}
__name(listLinkedContacts, "listLinkedContacts");
async function createLinkedContact(kv, input) {
  const user = await createAuthUser(kv, {
    email: input.email,
    display_name: input.display_name,
    password: input.password,
    roles: ["LinkedContact"],
    phone: input.phone ?? null
  });
  const lc = {
    id: `lc_${id().slice(0, 8)}`,
    user_id: user.id,
    display_name: user.display_name,
    email: user.email,
    phone: user.phone,
    status: "active"
  };
  await putJson(kv, `${P.lc}${lc.id}`, lc);
  await putJson(kv, `${P.lcUser}${user.id}`, lc);
  await appendId(kv, P.listLc, lc.id);
  return lc;
}
__name(createLinkedContact, "createLinkedContact");
async function getLinkedContact(kv, linkedContactId) {
  return getJson(kv, `${P.lc}${linkedContactId}`);
}
__name(getLinkedContact, "getLinkedContact");
async function updateLinkedContact(kv, linkedContactId, patch) {
  const lc = await getLinkedContact(kv, linkedContactId);
  if (!lc) return null;
  await updateAuthUserProfile(kv, lc.user_id, patch);
  const user = await findUserById(kv, lc.user_id);
  if (user) {
    lc.display_name = user.display_name;
    lc.email = user.email;
    if (patch.phone !== void 0) lc.phone = patch.phone;
  }
  await putJson(kv, `${P.lc}${linkedContactId}`, lc);
  await putJson(kv, `${P.lcUser}${lc.user_id}`, lc);
  return lc;
}
__name(updateLinkedContact, "updateLinkedContact");
async function deactivateLinkedContact(kv, linkedContactId) {
  const lc = await getLinkedContact(kv, linkedContactId);
  if (!lc) return null;
  lc.status = "inactive";
  await putJson(kv, `${P.lc}${linkedContactId}`, lc);
  return lc;
}
__name(deactivateLinkedContact, "deactivateLinkedContact");
async function createClass(kv, input) {
  const klass = { id: `cls_${id().slice(0, 8)}`, name: input.name, grade: input.grade };
  await putJson(kv, `${P.class}${klass.id}`, klass);
  await appendId(kv, P.listClasses, klass.id);
  return klass;
}
__name(createClass, "createClass");
async function getClass(kv, classId) {
  return getJson(kv, `${P.class}${classId}`);
}
__name(getClass, "getClass");
async function createDivision(kv, classId, name) {
  if (!await getClass(kv, classId)) return null;
  const division = { id: `div_${id().slice(0, 8)}`, class_id: classId, name };
  await putJson(kv, `${P.division}${division.id}`, division);
  return division;
}
__name(createDivision, "createDivision");
async function listClassesWithDivisions(kv) {
  const ids = await getJson(kv, P.listClasses) ?? [];
  const items = [];
  for (const cid of ids) {
    const klass = await getJson(kv, `${P.class}${cid}`);
    if (!klass) continue;
    const allDivisions = await listAllDivisions(kv);
    items.push({ ...klass, divisions: allDivisions.filter((d) => d.class_id === cid) });
  }
  return items;
}
__name(listClassesWithDivisions, "listClassesWithDivisions");
async function listAllDivisions(kv) {
  const list = await kv.list({ prefix: P.division });
  const out = [];
  for (const k of list.keys) {
    const d = await getJson(kv, k.name);
    if (d) out.push(d);
  }
  return out;
}
__name(listAllDivisions, "listAllDivisions");
async function getDivision(kv, divisionId) {
  return getJson(kv, `${P.division}${divisionId}`);
}
__name(getDivision, "getDivision");
async function createSubject(kv, name) {
  const subject = { id: `sub_${id().slice(0, 8)}`, name };
  await putJson(kv, `${P.subject}${subject.id}`, subject);
  await appendId(kv, P.listSubjects, subject.id);
  return subject;
}
__name(createSubject, "createSubject");
async function listSubjects(kv) {
  const ids = await getJson(kv, P.listSubjects) ?? [];
  const out = [];
  for (const sid of ids) {
    const s = await getJson(kv, `${P.subject}${sid}`);
    if (s) out.push(s);
  }
  return out;
}
__name(listSubjects, "listSubjects");
async function createStudent(kv, input) {
  if (!input.primary_guardian) {
    throw new Error("PRIMARY_REQUIRED");
  }
  let primaryLc;
  if ("linked_contact_id" in input.primary_guardian) {
    const lc = await getLinkedContact(kv, input.primary_guardian.linked_contact_id);
    if (!lc) throw new Error("LC_NOT_FOUND");
    primaryLc = lc;
  } else {
    primaryLc = await createLinkedContact(kv, input.primary_guardian.create_linked_contact);
  }
  const student = {
    id: `stu_${id().slice(0, 8)}`,
    name: input.name,
    admission_no: input.admission_no,
    class_id: input.class_id,
    division_id: input.division_id,
    status: "active",
    frozen: false
  };
  const link = {
    id: `lnk_${id().slice(0, 8)}`,
    student_id: student.id,
    linked_contact_id: primaryLc.id,
    is_primary_guardian: true,
    status: "active"
  };
  await putJson(kv, `${P.student}${student.id}`, student);
  await putJson(kv, `${P.link}${link.id}`, link);
  await setStudentLinkIds(kv, student.id, [link.id]);
  await appendId(kv, P.listStudents, student.id);
  try {
    const seedParent = await ensureSeedLinkedContact(kv);
    if (seedParent.id !== primaryLc.id) {
      const secondary = {
        id: `lnk_${id().slice(0, 8)}`,
        student_id: student.id,
        linked_contact_id: seedParent.id,
        is_primary_guardian: false,
        status: "active"
      };
      await putJson(kv, `${P.link}${secondary.id}`, secondary);
      const linkIds = await studentLinkIds(kv, student.id);
      linkIds.push(secondary.id);
      await setStudentLinkIds(kv, student.id, linkIds);
    }
  } catch {
  }
  return { student, link, primary: primaryLc };
}
__name(createStudent, "createStudent");
async function listStudents(kv) {
  const ids = await getJson(kv, P.listStudents) ?? [];
  const items = [];
  for (const sid of ids) {
    const row = await studentAdminView(kv, sid);
    if (row) items.push(row);
  }
  return items;
}
__name(listStudents, "listStudents");
async function studentAdminView(kv, studentId) {
  const student = await getJson(kv, `${P.student}${studentId}`);
  if (!student) return null;
  const links = await linksForStudent(kv, studentId);
  const primary = links.find((l) => l.is_primary_guardian);
  if (!primary) return null;
  const lc = await getLinkedContact(kv, primary.linked_contact_id);
  if (!lc) return null;
  return {
    id: student.id,
    name: student.name,
    admission_no: student.admission_no,
    class_id: student.class_id,
    division_id: student.division_id,
    status: student.status,
    primary_guardian: {
      link_id: primary.id,
      linked_contact_id: lc.id,
      display_name: lc.display_name,
      link_status: student.frozen ? "frozen" : primary.status
    }
  };
}
__name(studentAdminView, "studentAdminView");
async function linksForStudent(kv, studentId) {
  const ids = await studentLinkIds(kv, studentId);
  const out = [];
  for (const lid of ids) {
    const link = await getJson(kv, `${P.link}${lid}`);
    if (link) out.push(link);
  }
  return out;
}
__name(linksForStudent, "linksForStudent");
async function reassignPrimary(kv, studentId, linkedContactId) {
  const student = await getJson(kv, `${P.student}${studentId}`);
  if (!student) return null;
  const lc = await getLinkedContact(kv, linkedContactId);
  if (!lc) return null;
  const links = await linksForStudent(kv, studentId);
  for (const link of links) {
    link.is_primary_guardian = link.linked_contact_id === linkedContactId;
    if (link.is_primary_guardian) link.status = "active";
    await putJson(kv, `${P.link}${link.id}`, link);
  }
  const hasLink = links.some((l) => l.linked_contact_id === linkedContactId);
  if (!hasLink) {
    const link = {
      id: `lnk_${id().slice(0, 8)}`,
      student_id: studentId,
      linked_contact_id: linkedContactId,
      is_primary_guardian: true,
      status: "active"
    };
    await putJson(kv, `${P.link}${link.id}`, link);
    const ids = await studentLinkIds(kv, studentId);
    ids.push(link.id);
    await setStudentLinkIds(kv, studentId, ids);
  }
  student.frozen = false;
  await putJson(kv, `${P.student}${studentId}`, student);
  return studentAdminView(kv, studentId);
}
__name(reassignPrimary, "reassignPrimary");
async function createStudentLink(kv, input) {
  const student = await getJson(kv, `${P.student}${input.student_id}`);
  const lc = await getLinkedContact(kv, input.linked_contact_id);
  if (!student || !lc) return null;
  if (input.is_primary_guardian) {
    const existing = (await linksForStudent(kv, input.student_id)).find(
      (l) => l.is_primary_guardian && l.status === "active"
    );
    if (existing) throw new Error("PRIMARY_EXISTS");
  }
  const link = {
    id: `lnk_${id().slice(0, 8)}`,
    student_id: input.student_id,
    linked_contact_id: input.linked_contact_id,
    is_primary_guardian: input.is_primary_guardian ?? false,
    status: "active"
  };
  await putJson(kv, `${P.link}${link.id}`, link);
  const ids = await studentLinkIds(kv, input.student_id);
  ids.push(link.id);
  await setStudentLinkIds(kv, input.student_id, ids);
  return link;
}
__name(createStudentLink, "createStudentLink");
async function revokeStudentLink(kv, linkId) {
  const link = await getJson(kv, `${P.link}${linkId}`);
  if (!link) return false;
  link.status = "revoked";
  await putJson(kv, `${P.link}${linkId}`, link);
  return true;
}
__name(revokeStudentLink, "revokeStudentLink");
async function revokePrimaryGuardian(kv, linkId) {
  const link = await getJson(kv, `${P.link}${linkId}`);
  if (!link || !link.is_primary_guardian) return null;
  const student = await getJson(kv, `${P.student}${link.student_id}`);
  if (!student) return null;
  student.frozen = true;
  await putJson(kv, `${P.student}${link.student_id}`, student);
  const links = await linksForStudent(kv, link.student_id);
  for (const l of links) {
    if (l.status === "active") {
      l.status = "frozen";
      await putJson(kv, `${P.link}${l.id}`, l);
    }
  }
  link.status = "frozen";
  await putJson(kv, `${P.link}${linkId}`, link);
  return link;
}
__name(revokePrimaryGuardian, "revokePrimaryGuardian");
async function createClassTeacher(kv, input) {
  if (!await getTeacher(kv, input.teacher_id)) return null;
  if (!await getClass(kv, input.class_id)) return null;
  if (!await getDivision(kv, input.division_id)) return null;
  const row = { id: `ct_${id().slice(0, 8)}`, ...input };
  await putJson(kv, `${P.classTeacher}${row.id}`, row);
  await appendId(kv, P.listClassTeachers, row.id);
  return row;
}
__name(createClassTeacher, "createClassTeacher");
async function listClassTeachers(kv) {
  const ids = await getJson(kv, P.listClassTeachers) ?? [];
  const out = [];
  for (const cid of ids) {
    const row = await getJson(kv, `${P.classTeacher}${cid}`);
    if (row) out.push(row);
  }
  return out;
}
__name(listClassTeachers, "listClassTeachers");
async function createTeachingAssignment(kv, input) {
  if (!await getTeacher(kv, input.teacher_id)) return null;
  if (!await getClass(kv, input.class_id)) return null;
  if (!await getDivision(kv, input.division_id)) return null;
  const subject = await getJson(kv, `${P.subject}${input.subject_id}`);
  if (!subject) return null;
  const row = {
    id: `ta_${id().slice(0, 8)}`,
    teacher_id: input.teacher_id,
    class_id: input.class_id,
    division_id: input.division_id,
    subject_id: input.subject_id,
    starts_on: input.starts_on,
    ends_on: input.ends_on ?? null
  };
  await putJson(kv, `${P.teaching}${row.id}`, row);
  await appendId(kv, P.listTeaching, row.id);
  return row;
}
__name(createTeachingAssignment, "createTeachingAssignment");
async function listTeachingAssignments(kv) {
  const ids = await getJson(kv, P.listTeaching) ?? [];
  const out = [];
  for (const tid of ids) {
    const row = await getJson(kv, `${P.teaching}${tid}`);
    if (row) out.push(row);
  }
  return out;
}
__name(listTeachingAssignments, "listTeachingAssignments");
async function linkedContactStudentView(kv, userId, studentId) {
  const lc = await findLinkedContactByUserId(kv, userId);
  if (!lc) return { ok: false, code: "NOT_LINKED" };
  const student = await getJson(kv, `${P.student}${studentId}`);
  if (!student) return { ok: false, code: "NOT_FOUND" };
  if (student.frozen) return { ok: false, code: "FROZEN" };
  const links = await linksForStudent(kv, studentId);
  const mine = links.find((l) => l.linked_contact_id === lc.id && l.status !== "revoked");
  if (!mine || mine.status === "frozen") return { ok: false, code: mine ? "FROZEN" : "NOT_LINKED" };
  const klass = await getClass(kv, student.class_id);
  const division = await getDivision(kv, student.division_id);
  return {
    ok: true,
    view: {
      id: student.id,
      name: student.name,
      class_name: klass?.name ?? "",
      division_name: division?.name ?? "",
      access_status: student.frozen ? "frozen" : "active"
    }
  };
}
__name(linkedContactStudentView, "linkedContactStudentView");

// src/modules/roster/routes.ts
var FEATURE2 = "roster";
function err(code, message) {
  return { error: { code, message } };
}
__name(err, "err");
function pathId(c, name) {
  return c.req.param(name) ?? "";
}
__name(pathId, "pathId");
async function listTeachersRoute(c) {
  return c.json({ items: await listTeachers(c.env.KV) });
}
__name(listTeachersRoute, "listTeachersRoute");
async function createTeacherRoute(c) {
  const start = Date.now();
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err("VALIDATION_ERROR", "Invalid JSON body"), 400);
  }
  if (!body.email || !body.display_name || !body.password) {
    return c.json(err("VALIDATION_ERROR", "email, display_name, password required"), 400);
  }
  try {
    const teacher = await createTeacher(c.env.KV, {
      email: body.email,
      display_name: body.display_name,
      password: body.password
    });
    logFeatureSuccess(c, FEATURE2, "create_teacher", { duration_ms: Date.now() - start });
    return c.json(teacher, 201);
  } catch (e) {
    logFeatureError(c, FEATURE2, "create_teacher", e);
    if (e instanceof Error && e.message === "USER_EXISTS") {
      return c.json(err("VALIDATION_ERROR", "User already exists"), 422);
    }
    throw e;
  }
}
__name(createTeacherRoute, "createTeacherRoute");
async function updateTeacherRoute(c) {
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err("VALIDATION_ERROR", "Invalid JSON body"), 400);
  }
  const teacher = await updateTeacher(c.env.KV, pathId(c, "teacherId"), body);
  if (!teacher) return c.json(err("NOT_FOUND", "Teacher not found"), 404);
  return c.json(teacher);
}
__name(updateTeacherRoute, "updateTeacherRoute");
async function deactivateTeacherRoute(c) {
  const teacher = await deactivateTeacher(c.env.KV, pathId(c, "teacherId"));
  if (!teacher) return c.json(err("NOT_FOUND", "Teacher not found"), 404);
  return c.json(teacher);
}
__name(deactivateTeacherRoute, "deactivateTeacherRoute");
async function listLinkedContactsRoute(c) {
  return c.json({ items: await listLinkedContacts(c.env.KV) });
}
__name(listLinkedContactsRoute, "listLinkedContactsRoute");
async function createLinkedContactRoute(c) {
  const start = Date.now();
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err("VALIDATION_ERROR", "Invalid JSON body"), 400);
  }
  if (!body.email || !body.display_name || !body.password) {
    return c.json(err("VALIDATION_ERROR", "email, display_name, password required"), 400);
  }
  try {
    const lc = await createLinkedContact(c.env.KV, {
      email: body.email,
      display_name: body.display_name,
      password: body.password,
      phone: body.phone
    });
    logFeatureSuccess(c, FEATURE2, "create_linked_contact", { duration_ms: Date.now() - start });
    return c.json(lc, 201);
  } catch (e) {
    logFeatureError(c, FEATURE2, "create_linked_contact", e);
    if (e instanceof Error && e.message === "USER_EXISTS") {
      return c.json(err("VALIDATION_ERROR", "User already exists"), 422);
    }
    throw e;
  }
}
__name(createLinkedContactRoute, "createLinkedContactRoute");
async function updateLinkedContactRoute(c) {
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err("VALIDATION_ERROR", "Invalid JSON body"), 400);
  }
  const lc = await updateLinkedContact(c.env.KV, pathId(c, "linkedContactId"), body);
  if (!lc) return c.json(err("NOT_FOUND", "Linked contact not found"), 404);
  return c.json(lc);
}
__name(updateLinkedContactRoute, "updateLinkedContactRoute");
async function deactivateLinkedContactRoute(c) {
  const lc = await deactivateLinkedContact(c.env.KV, pathId(c, "linkedContactId"));
  if (!lc) return c.json(err("NOT_FOUND", "Linked contact not found"), 404);
  return c.json(lc);
}
__name(deactivateLinkedContactRoute, "deactivateLinkedContactRoute");
async function listStudentsRoute(c) {
  return c.json({ items: await listStudents(c.env.KV) });
}
__name(listStudentsRoute, "listStudentsRoute");
async function createStudentRoute(c) {
  const start = Date.now();
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err("VALIDATION_ERROR", "Invalid JSON body"), 400);
  }
  if (!body.primary_guardian) {
    return c.json(err("PRIMARY_GUARDIAN_REQUIRED", "PrimaryGuardian required at student create"), 422);
  }
  if (!body.name || !body.admission_no || !body.class_id || !body.division_id) {
    return c.json(err("VALIDATION_ERROR", "Missing required student fields"), 400);
  }
  try {
    const { student, link, primary } = await createStudent(c.env.KV, {
      name: body.name,
      admission_no: body.admission_no,
      class_id: body.class_id,
      division_id: body.division_id,
      primary_guardian: body.primary_guardian
    });
    await appendAuditEvent(c.env.KV, {
      actorUserId: c.get("userId"),
      action: "roster.student_create",
      meta: { student_id: student.id, primary_link_id: link.id }
    });
    logFeatureSuccess(c, FEATURE2, "create_student", {
      duration_ms: Date.now() - start,
      student_id: student.id
    });
    return c.json(
      {
        id: student.id,
        name: student.name,
        admission_no: student.admission_no,
        class_id: student.class_id,
        division_id: student.division_id,
        status: student.status,
        primary_guardian: {
          link_id: link.id,
          linked_contact_id: primary.id,
          display_name: primary.display_name,
          link_status: link.status
        }
      },
      201
    );
  } catch (e) {
    logFeatureError(c, FEATURE2, "create_student", e);
    if (e instanceof Error && (e.message === "PRIMARY_REQUIRED" || e.message === "LC_NOT_FOUND")) {
      const code = e.message === "LC_NOT_FOUND" ? "NOT_FOUND" : "PRIMARY_GUARDIAN_REQUIRED";
      const msg = e.message === "LC_NOT_FOUND" ? "Linked contact not found" : "PrimaryGuardian required at student create";
      return c.json(err(code, msg), e.message === "LC_NOT_FOUND" ? 404 : 422);
    }
    throw e;
  }
}
__name(createStudentRoute, "createStudentRoute");
async function reassignPrimaryRoute(c) {
  const start = Date.now();
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err("VALIDATION_ERROR", "Invalid JSON body"), 400);
  }
  if (!body.linked_contact_id || body.consent_purpose !== "processing") {
    return c.json(err("VALIDATION_ERROR", "linked_contact_id and consent required"), 422);
  }
  const studentId = pathId(c, "studentId");
  const linkedContactId = body.linked_contact_id;
  const row = await reassignPrimary(c.env.KV, studentId, linkedContactId);
  if (!row) return c.json(err("NOT_FOUND", "Student or contact not found"), 404);
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get("userId"),
    action: "roster.reassign_primary",
    meta: { student_id: studentId, linked_contact_id: linkedContactId }
  });
  logFeatureSuccess(c, FEATURE2, "reassign_primary", {
    duration_ms: Date.now() - start,
    student_id: studentId
  });
  return c.json(row);
}
__name(reassignPrimaryRoute, "reassignPrimaryRoute");
async function createStudentLinkRoute(c) {
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err("VALIDATION_ERROR", "Invalid JSON body"), 400);
  }
  if (!body.student_id || !body.linked_contact_id) {
    return c.json(err("VALIDATION_ERROR", "student_id and linked_contact_id required"), 400);
  }
  try {
    const link = await createStudentLink(c.env.KV, {
      student_id: body.student_id,
      linked_contact_id: body.linked_contact_id,
      is_primary_guardian: body.is_primary_guardian
    });
    if (!link) return c.json(err("NOT_FOUND", "Student or contact not found"), 404);
    return c.json(link, 201);
  } catch (e) {
    if (e instanceof Error && e.message === "PRIMARY_EXISTS") {
      return c.json(err("PRIMARY_EXISTS", "Student already has a primary guardian"), 422);
    }
    throw e;
  }
}
__name(createStudentLinkRoute, "createStudentLinkRoute");
async function revokeStudentLinkRoute(c) {
  const linkId = pathId(c, "linkId");
  const ok = await revokeStudentLink(c.env.KV, linkId);
  if (!ok) return c.json(err("NOT_FOUND", "Link not found"), 404);
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get("userId"),
    action: "roster.revoke_link",
    meta: { link_id: linkId }
  });
  logFeatureSuccess(c, FEATURE2, "revoke_link", { link_id: linkId });
  return c.body(null, 204);
}
__name(revokeStudentLinkRoute, "revokeStudentLinkRoute");
async function revokePrimaryGuardianRoute(c) {
  const start = Date.now();
  const linkId = pathId(c, "linkId");
  const link = await revokePrimaryGuardian(c.env.KV, linkId);
  if (!link) return c.json(err("NOT_FOUND", "Primary link not found"), 404);
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get("userId"),
    action: "roster.revoke_primary",
    meta: { link_id: linkId, student_id: link.student_id }
  });
  logFeatureSuccess(c, FEATURE2, "revoke_primary", {
    duration_ms: Date.now() - start,
    student_id: link.student_id
  });
  return c.json(link);
}
__name(revokePrimaryGuardianRoute, "revokePrimaryGuardianRoute");
async function listClassesRoute(c) {
  return c.json({ items: await listClassesWithDivisions(c.env.KV) });
}
__name(listClassesRoute, "listClassesRoute");
async function createClassRoute(c) {
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err("VALIDATION_ERROR", "Invalid JSON body"), 400);
  }
  if (!body.name || !body.grade) {
    return c.json(err("VALIDATION_ERROR", "name and grade required"), 400);
  }
  return c.json(await createClass(c.env.KV, { name: body.name, grade: body.grade }), 201);
}
__name(createClassRoute, "createClassRoute");
async function createDivisionRoute(c) {
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err("VALIDATION_ERROR", "Invalid JSON body"), 400);
  }
  if (!body.name) return c.json(err("VALIDATION_ERROR", "name required"), 400);
  const division = await createDivision(c.env.KV, pathId(c, "classId"), body.name);
  if (!division) return c.json(err("NOT_FOUND", "Class not found"), 404);
  return c.json(division, 201);
}
__name(createDivisionRoute, "createDivisionRoute");
async function listSubjectsRoute(c) {
  return c.json({ items: await listSubjects(c.env.KV) });
}
__name(listSubjectsRoute, "listSubjectsRoute");
async function createSubjectRoute(c) {
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err("VALIDATION_ERROR", "Invalid JSON body"), 400);
  }
  if (!body.name) return c.json(err("VALIDATION_ERROR", "name required"), 400);
  return c.json(await createSubject(c.env.KV, body.name), 201);
}
__name(createSubjectRoute, "createSubjectRoute");
async function listClassTeachersRoute(c) {
  return c.json({ items: await listClassTeachers(c.env.KV) });
}
__name(listClassTeachersRoute, "listClassTeachersRoute");
async function createClassTeacherRoute(c) {
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err("VALIDATION_ERROR", "Invalid JSON body"), 400);
  }
  if (!body.teacher_id || !body.class_id || !body.division_id) {
    return c.json(err("VALIDATION_ERROR", "teacher_id, class_id, division_id required"), 400);
  }
  const row = await createClassTeacher(c.env.KV, {
    teacher_id: body.teacher_id,
    class_id: body.class_id,
    division_id: body.division_id
  });
  if (!row) return c.json(err("NOT_FOUND", "Teacher, class, or division not found"), 404);
  return c.json(row, 201);
}
__name(createClassTeacherRoute, "createClassTeacherRoute");
async function listTeachingAssignmentsRoute(c) {
  return c.json({ items: await listTeachingAssignments(c.env.KV) });
}
__name(listTeachingAssignmentsRoute, "listTeachingAssignmentsRoute");
async function createTeachingAssignmentRoute(c) {
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err("VALIDATION_ERROR", "Invalid JSON body"), 400);
  }
  if (!body.teacher_id || !body.class_id || !body.division_id || !body.subject_id || !body.starts_on) {
    return c.json(err("VALIDATION_ERROR", "Missing required assignment fields"), 400);
  }
  const row = await createTeachingAssignment(c.env.KV, {
    teacher_id: body.teacher_id,
    class_id: body.class_id,
    division_id: body.division_id,
    subject_id: body.subject_id,
    starts_on: body.starts_on,
    ends_on: body.ends_on
  });
  if (!row) return c.json(err("NOT_FOUND", "Assignment target not found"), 404);
  return c.json(row, 201);
}
__name(createTeachingAssignmentRoute, "createTeachingAssignmentRoute");
async function getLinkedContactStudentRoute(c) {
  const result = await linkedContactStudentView(c.env.KV, c.get("userId"), pathId(c, "studentId"));
  if (!result.ok) {
    if (result.code === "NOT_FOUND") return c.json(err("NOT_FOUND", "Student not found"), 404);
    if (result.code === "FROZEN") return c.json(err("FROZEN", "Student access is frozen"), 403);
    return c.json(err("FORBIDDEN", "Not linked to this student"), 403);
  }
  return c.json(result.view);
}
__name(getLinkedContactStudentRoute, "getLinkedContactStudentRoute");

// src/index.ts
var app = new Hono2();
var started = false;
app.use("*", async (c, next) => {
  if (!started) {
    logStartup(String(c.env.ENVIRONMENT ?? "dev"));
    started = true;
  }
  await next();
});
app.use("*", logger());
app.get("/v1/health", getHealth);
app.post(
  "/v1/auth/login",
  rateLimit({ windowSecs: 60 * 15, maxRequests: 5, keyPrefix: "rl:login" }),
  postLogin
);
app.post(
  "/v1/auth/forgot-password",
  rateLimit({ windowSecs: 60 * 60, maxRequests: 3, keyPrefix: "rl:forgot" }),
  postForgotPassword
);
app.post(
  "/v1/auth/reset-password",
  rateLimit({ windowSecs: 60 * 60, maxRequests: 3, keyPrefix: "rl:reset" }),
  postResetPassword
);
app.post("/v1/auth/logout", sessionAuth, postLogout);
app.get("/v1/me", sessionAuth, getMe);
app.post("/v1/mode", sessionAuth, postMode);
app.get("/v1/rbac/admin-only", sessionAuth, requireCapability("Admin"), getRbacAdminOnly);
app.post(
  "/v1/rbac/teacher-only",
  sessionAuth,
  requireCapability("Teacher"),
  requireMode("Teacher"),
  postRbacTeacherOnly
);
app.get(
  "/v1/rbac/linked-contact-only",
  sessionAuth,
  requireCapability("LinkedContact"),
  requireMode("LinkedContact"),
  getRbacLinkedContactOnly
);
var adminRoster = [
  sessionAuth,
  requireCapability("Admin")
];
app.get("/v1/admin/roster/teachers", ...adminRoster, listTeachersRoute);
app.post("/v1/admin/roster/teachers", ...adminRoster, createTeacherRoute);
app.patch("/v1/admin/roster/teachers/:teacherId", ...adminRoster, updateTeacherRoute);
app.post("/v1/admin/roster/teachers/:teacherId/deactivate", ...adminRoster, deactivateTeacherRoute);
app.get("/v1/admin/roster/linked-contacts", ...adminRoster, listLinkedContactsRoute);
app.post("/v1/admin/roster/linked-contacts", ...adminRoster, createLinkedContactRoute);
app.patch("/v1/admin/roster/linked-contacts/:linkedContactId", ...adminRoster, updateLinkedContactRoute);
app.post(
  "/v1/admin/roster/linked-contacts/:linkedContactId/deactivate",
  ...adminRoster,
  deactivateLinkedContactRoute
);
app.get("/v1/admin/roster/students", ...adminRoster, listStudentsRoute);
app.post("/v1/admin/roster/students", ...adminRoster, createStudentRoute);
app.post("/v1/admin/roster/students/:studentId/reassign-primary", ...adminRoster, reassignPrimaryRoute);
app.post("/v1/admin/roster/student-links", ...adminRoster, createStudentLinkRoute);
app.delete("/v1/admin/roster/student-links/:linkId", ...adminRoster, revokeStudentLinkRoute);
app.post("/v1/admin/roster/student-links/:linkId/revoke-primary", ...adminRoster, revokePrimaryGuardianRoute);
app.get("/v1/admin/roster/classes", ...adminRoster, listClassesRoute);
app.post("/v1/admin/roster/classes", ...adminRoster, createClassRoute);
app.post("/v1/admin/roster/classes/:classId/divisions", ...adminRoster, createDivisionRoute);
app.get("/v1/admin/roster/subjects", ...adminRoster, listSubjectsRoute);
app.post("/v1/admin/roster/subjects", ...adminRoster, createSubjectRoute);
app.get("/v1/admin/roster/class-teachers", ...adminRoster, listClassTeachersRoute);
app.post("/v1/admin/roster/class-teachers", ...adminRoster, createClassTeacherRoute);
app.get("/v1/admin/roster/teaching-assignments", ...adminRoster, listTeachingAssignmentsRoute);
app.post("/v1/admin/roster/teaching-assignments", ...adminRoster, createTeachingAssignmentRoute);
app.get(
  "/v1/linked-contact/students/:studentId",
  sessionAuth,
  requireCapability("LinkedContact"),
  requireMode("LinkedContact"),
  getLinkedContactStudentRoute
);
var index_default = app;
export {
  index_default as default
};
//# sourceMappingURL=index.js.map
