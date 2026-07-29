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
        } catch (err7) {
          if (err7 instanceof Error && onError) {
            context.error = err7;
            res = await onError(err7, context);
            isError = true;
          } else {
            throw err7;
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
    const param2 = this.#getParamValue(paramKey);
    return param2 && /\%/.test(param2) ? tryDecodeURIComponent(param2) : param2;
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
var errorHandler = /* @__PURE__ */ __name((err7, c) => {
  if ("getResponse" in err7) {
    const res = err7.getResponse();
    return c.newResponse(res.body, res);
  }
  console.error(err7);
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
  #handleError(err7, c) {
    if (err7 instanceof Error) {
      return this.errorHandler(err7, c);
    }
    throw err7;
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
      } catch (err7) {
        return this.#handleError(err7, c);
      }
      return res instanceof Promise ? res.then(
        (resolved) => resolved || (c.finalized ? c.res : this.#notFoundHandler(c))
      ).catch((err7) => this.#handleError(err7, c)) : res ?? this.#notFoundHandler(c);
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
      } catch (err7) {
        return this.#handleError(err7, c);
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
function logFeatureError(c, feature, action, err7, fields = {}) {
  const message = err7 instanceof Error ? err7.message : String(err7);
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
    } catch (err7) {
      logFeatureError(c, "api", c.req.method + " " + c.req.path, err7);
      throw err7;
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
async function pbkdf2Hash(password, saltB64, iterations) {
  const enc = new TextEncoder();
  const salt = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0));
  const keyMaterial = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, [
    "deriveBits"
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    keyMaterial,
    256
  );
  const hash = btoa(String.fromCharCode(...new Uint8Array(bits)));
  return `pbkdf2:${iterations}:${saltB64}:${hash}`;
}
__name(pbkdf2Hash, "pbkdf2Hash");
var PBKDF2_ITERATIONS = 31e4;
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const saltB64 = btoa(String.fromCharCode(...salt));
  return pbkdf2Hash(password, saltB64, PBKDF2_ITERATIONS);
}
__name(hashPassword, "hashPassword");
async function verifyPassword(password, stored) {
  const parts = stored.split(":");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number.parseInt(parts[1], 10);
  if (!Number.isFinite(iterations) || iterations < 1) return false;
  const [, , saltB64, expect] = parts;
  const next = await pbkdf2Hash(password, saltB64, iterations);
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
async function repairUserIdIndex(kv, raw2) {
  const user = JSON.parse(raw2);
  const idKey = `${ID_PREFIX}${user.id}`;
  if (!await kv.get(idKey)) {
    await kv.put(idKey, raw2);
  }
}
__name(repairUserIdIndex, "repairUserIdIndex");
async function ensureSeedUsers(kv) {
  for (const seed of SEEDS) {
    const existing = await kv.get(keyFor(seed.email));
    if (existing) {
      await repairUserIdIndex(kv, existing);
      continue;
    }
    const user = {
      ...seed,
      password_hash: await hashPassword(SEED_PASSWORD)
    };
    await putUser(kv, user);
  }
}
__name(ensureSeedUsers, "ensureSeedUsers");
async function ensureDevSeedUser(kv, seed, password) {
  await ensureSeedUsers(kv);
  const byId = await kv.get(`${ID_PREFIX}${seed.id}`);
  if (byId) {
    await repairUserIdIndex(kv, byId);
    return JSON.parse(byId);
  }
  const byEmail = await kv.get(keyFor(seed.email));
  if (byEmail) {
    await repairUserIdIndex(kv, byEmail);
    return JSON.parse(byEmail);
  }
  const user = { ...seed, password_hash: await hashPassword(password) };
  await putUser(kv, user);
  return user;
}
__name(ensureDevSeedUser, "ensureDevSeedUser");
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
function toMeUser(user, activeMode, activeStudentId = null) {
  return {
    id: user.id,
    display_name: user.display_name,
    roles: user.roles,
    email: user.email,
    active_mode: activeMode,
    ...activeMode === "LinkedContact" && activeStudentId ? { active_student_id: activeStudentId } : activeMode === "LinkedContact" ? { active_student_id: null } : {},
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
    activeMode: parsed.activeMode ?? null,
    activeStudentId: parsed.activeStudentId ?? null
  };
  return record;
}
__name(getSession, "getSession");
async function updateSessionMode(kv, sessionId, activeMode) {
  const record = await getSession(kv, sessionId);
  if (!record) return null;
  const next = { ...record, activeMode, activeStudentId: null };
  const ttl = Math.max(1, Math.floor((record.expiresAt - Date.now()) / 1e3));
  await kv.put(`${PREFIX}${sessionId}`, JSON.stringify(next), { expirationTtl: ttl });
  return next;
}
__name(updateSessionMode, "updateSessionMode");
async function updateSessionActiveStudent(kv, sessionId, activeStudentId) {
  const record = await getSession(kv, sessionId);
  if (!record) return null;
  const next = { ...record, activeStudentId };
  const ttl = Math.max(1, Math.floor((record.expiresAt - Date.now()) / 1e3));
  await kv.put(`${PREFIX}${sessionId}`, JSON.stringify(next), { expirationTtl: ttl });
  return next;
}
__name(updateSessionActiveStudent, "updateSessionActiveStudent");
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

// src/modules/roster/roster-store.ts
var P = {
  teacher: "roster:teacher:",
  admin: "roster:admin:",
  adminUser: "roster:admin_user:",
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
  listAdmins: "roster:list:admins",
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
async function findTeacherByUserId(kv, userId) {
  const ids = await getJson(kv, P.listTeachers) ?? [];
  for (const tid of ids) {
    const teacher = await getTeacher(kv, tid);
    if (teacher?.user_id === userId) return teacher;
  }
  return null;
}
__name(findTeacherByUserId, "findTeacherByUserId");
async function findClassTeacherForTeacher(kv, teacherId) {
  const rows = await listClassTeachers(kv);
  return rows.find((row) => row.teacher_id === teacherId) ?? null;
}
__name(findClassTeacherForTeacher, "findClassTeacherForTeacher");
async function listStudentsInDivision(kv, divisionId) {
  const ids = await getJson(kv, P.listStudents) ?? [];
  const out = [];
  for (const sid of ids) {
    const student = await getStudent(kv, sid);
    if (student && student.division_id === divisionId) out.push(student);
  }
  return out;
}
__name(listStudentsInDivision, "listStudentsInDivision");
async function getStudent(kv, studentId) {
  return getJson(kv, `${P.student}${studentId}`);
}
__name(getStudent, "getStudent");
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
async function ensureSeedAdmin(kv) {
  const user = await findUserById(kv, "usr_seed_admin");
  if (!user) throw new Error("seed admin missing");
  const existing = await getJson(kv, `${P.adminUser}${user.id}`);
  if (existing) return existing;
  const admin = {
    id: "adm_seed_admin",
    user_id: user.id,
    display_name: user.display_name,
    email: user.email,
    status: "active"
  };
  await putJson(kv, `${P.admin}${admin.id}`, admin);
  await putJson(kv, `${P.adminUser}${user.id}`, admin);
  await appendId(kv, P.listAdmins, admin.id);
  return admin;
}
__name(ensureSeedAdmin, "ensureSeedAdmin");
async function listAdmins(kv) {
  await ensureSeedAdmin(kv);
  const ids = await getJson(kv, P.listAdmins) ?? [];
  const out = [];
  for (const aid of ids) {
    const admin = await getJson(kv, `${P.admin}${aid}`);
    if (admin) out.push(admin);
  }
  return out;
}
__name(listAdmins, "listAdmins");
async function createAdmin(kv, input) {
  const user = await createAuthUser(kv, {
    email: input.email,
    display_name: input.display_name,
    password: input.password,
    roles: ["Admin"]
  });
  const admin = {
    id: `adm_${id().slice(0, 8)}`,
    user_id: user.id,
    display_name: user.display_name,
    email: user.email,
    status: "active"
  };
  await putJson(kv, `${P.admin}${admin.id}`, admin);
  await putJson(kv, `${P.adminUser}${user.id}`, admin);
  await appendId(kv, P.listAdmins, admin.id);
  return admin;
}
__name(createAdmin, "createAdmin");
async function getAdmin(kv, adminId) {
  return getJson(kv, `${P.admin}${adminId}`);
}
__name(getAdmin, "getAdmin");
async function deactivateAdmin(kv, adminId) {
  const admin = await getAdmin(kv, adminId);
  if (!admin) return null;
  admin.status = "inactive";
  await putJson(kv, `${P.admin}${adminId}`, admin);
  return admin;
}
__name(deactivateAdmin, "deactivateAdmin");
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
  const kind = input.kind ?? "standard";
  const grade = input.grade?.trim() ?? "";
  const klass = {
    id: `cls_${id().slice(0, 8)}`,
    name: input.name.trim(),
    grade,
    kind
  };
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
    const raw2 = await getJson(kv, `${P.class}${cid}`);
    if (!raw2) continue;
    const klass = { ...raw2, kind: raw2.kind ?? "standard" };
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
async function getSubject(kv, subjectId) {
  return getJson(kv, `${P.subject}${subjectId}`);
}
__name(getSubject, "getSubject");
async function updateSubject(kv, subjectId, name) {
  const subject = await getSubject(kv, subjectId);
  if (!subject) return null;
  const updated = { ...subject, name: name.trim() };
  await putJson(kv, `${P.subject}${subjectId}`, updated);
  return updated;
}
__name(updateSubject, "updateSubject");
async function deleteSubject(kv, subjectId) {
  const subject = await getSubject(kv, subjectId);
  if (!subject) return "not_found";
  const assignments = await listTeachingAssignments(kv);
  if (assignments.some((row) => row.subject_id === subjectId)) return "in_use";
  await kv.delete(`${P.subject}${subjectId}`);
  const ids = await getJson(kv, P.listSubjects) ?? [];
  await putJson(
    kv,
    P.listSubjects,
    ids.filter((id2) => id2 !== subjectId)
  );
  return "ok";
}
__name(deleteSubject, "deleteSubject");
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
    frozen: false,
    admitted_on: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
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
async function linkedStudentNamesByContactId(kv) {
  const map = /* @__PURE__ */ new Map();
  const studentIds = await getJson(kv, P.listStudents) ?? [];
  for (const sid of studentIds) {
    const student = await getJson(kv, `${P.student}${sid}`);
    if (!student) continue;
    const links = await linksForStudent(kv, sid);
    for (const link of links) {
      if (link.status === "revoked") continue;
      const names = map.get(link.linked_contact_id) ?? [];
      if (!names.includes(student.name)) names.push(student.name);
      map.set(link.linked_contact_id, names);
    }
  }
  return map;
}
__name(linkedStudentNamesByContactId, "linkedStudentNamesByContactId");
async function selectableStudentIdsForContact(kv, linkedContactId) {
  const ids = await getJson(kv, P.listStudents) ?? [];
  const out = [];
  for (const sid of ids) {
    const student = await getJson(kv, `${P.student}${sid}`);
    if (!student || student.frozen) continue;
    const links = await linksForStudent(kv, sid);
    const mine = links.find(
      (l) => l.linked_contact_id === linkedContactId && l.status === "active"
    );
    if (mine) out.push(sid);
  }
  return out;
}
__name(selectableStudentIdsForContact, "selectableStudentIdsForContact");
async function hasLinkedStudentsForContact(kv, linkedContactId) {
  const ids = await getJson(kv, P.listStudents) ?? [];
  for (const sid of ids) {
    const links = await linksForStudent(kv, sid);
    if (links.some((l) => l.linked_contact_id === linkedContactId && l.status !== "revoked")) {
      return true;
    }
  }
  return false;
}
__name(hasLinkedStudentsForContact, "hasLinkedStudentsForContact");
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
async function deleteTeachingAssignment(kv, assignmentId) {
  const row = await getJson(kv, `${P.teaching}${assignmentId}`);
  if (!row) return false;
  await kv.delete(`${P.teaching}${assignmentId}`);
  const ids = await getJson(kv, P.listTeaching) ?? [];
  const next = ids.filter((id2) => id2 !== assignmentId);
  await putJson(kv, P.listTeaching, next);
  return true;
}
__name(deleteTeachingAssignment, "deleteTeachingAssignment");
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

// src/modules/attendance/attendance-store.ts
var markKey = /* @__PURE__ */ __name((divisionId, date, studentId) => `attendance:mark:${divisionId}:${date}:${studentId}`, "markKey");
var dayKey = /* @__PURE__ */ __name((divisionId, date) => `attendance:day:${divisionId}:${date}`, "dayKey");
async function getJson2(kv, key) {
  const raw2 = await kv.get(key);
  return raw2 ? JSON.parse(raw2) : null;
}
__name(getJson2, "getJson");
async function putJson2(kv, key, value) {
  await kv.put(key, JSON.stringify(value));
}
__name(putJson2, "putJson");
function admissionDate(student) {
  return student.admitted_on ?? "1970-01-01";
}
__name(admissionDate, "admissionDate");
function isBeforeAdmission(student, date) {
  return date < admissionDate(student);
}
__name(isBeforeAdmission, "isBeforeAdmission");
function resolveStudentStatus(student, date, mark) {
  if (isBeforeAdmission(student, date)) {
    return { status: "unmarked", editable: false };
  }
  if (mark) return { status: mark.status, editable: true };
  return { status: "unmarked", editable: true };
}
__name(resolveStudentStatus, "resolveStudentStatus");
async function getMark(kv, divisionId, date, studentId) {
  return getJson2(kv, markKey(divisionId, date, studentId));
}
__name(getMark, "getMark");
async function getDayMeta(kv, divisionId, date) {
  return getJson2(kv, dayKey(divisionId, date));
}
__name(getDayMeta, "getDayMeta");
async function getTodayStatusForStudent(kv, student, date = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)) {
  const mark = await getMark(kv, student.division_id, date, student.id);
  return resolveStudentStatus(student, date, mark).status;
}
__name(getTodayStatusForStudent, "getTodayStatusForStudent");
async function resolveTeacherContext(kv, userId) {
  const teacher = await findTeacherByUserId(kv, userId);
  if (!teacher) return { ok: false, code: "NOT_TEACHER" };
  const classTeacher = await findClassTeacherForTeacher(kv, teacher.id);
  if (!classTeacher) return { ok: false, code: "NO_CLASS_TEACHER" };
  const klass = await getClass(kv, classTeacher.class_id);
  const division = await getDivision(kv, classTeacher.division_id);
  return {
    ok: true,
    teacherId: teacher.id,
    classTeacher,
    className: klass?.name ?? "",
    divisionName: division?.name ?? ""
  };
}
__name(resolveTeacherContext, "resolveTeacherContext");
async function assertClassTeacherForDivision(kv, userId, divisionId) {
  const ctx = await resolveTeacherContext(kv, userId);
  if (!ctx.ok) return ctx;
  if (ctx.classTeacher.division_id !== divisionId) {
    return { ok: false, code: "FORBIDDEN" };
  }
  return ctx;
}
__name(assertClassTeacherForDivision, "assertClassTeacherForDivision");
function enqueueRenotify(kv, studentId, date) {
  void kv.put(`attendance:notify:${studentId}:${date}`, (/* @__PURE__ */ new Date()).toISOString());
  return true;
}
__name(enqueueRenotify, "enqueueRenotify");
async function getTeacherAttendanceSheet(kv, userId, date) {
  const ctx = await resolveTeacherContext(kv, userId);
  if (!ctx.ok) {
    return { ok: false, code: ctx.code };
  }
  const students = await listStudentsInDivision(kv, ctx.classTeacher.division_id);
  const dayMeta = await getDayMeta(kv, ctx.classTeacher.division_id, date);
  const rows = [];
  for (const student of students) {
    const mark = await getMark(kv, ctx.classTeacher.division_id, date, student.id);
    const resolved = resolveStudentStatus(student, date, mark);
    rows.push({
      student_id: student.id,
      display_name: student.name,
      status: resolved.status,
      editable: resolved.editable,
      admission_date: admissionDate(student)
    });
  }
  return {
    ok: true,
    sheet: {
      date,
      class_division: {
        division_id: ctx.classTeacher.division_id,
        class_name: ctx.className,
        division_name: ctx.divisionName
      },
      submitted: Boolean(dayMeta),
      class_teacher_assigned: true,
      students: rows
    }
  };
}
__name(getTeacherAttendanceSheet, "getTeacherAttendanceSheet");
async function submitTeacherAttendanceDay(kv, userId, input) {
  const ctx = await resolveTeacherContext(kv, userId);
  if (!ctx.ok) {
    return { ok: false, code: ctx.code };
  }
  const students = await listStudentsInDivision(kv, ctx.classTeacher.division_id);
  const studentIds = new Set(students.map((s) => s.id));
  const now = (/* @__PURE__ */ new Date()).toISOString();
  for (const mark of input.marks) {
    if (!studentIds.has(mark.student_id)) {
      return { ok: false, code: "INVALID_STUDENT" };
    }
    const student = students.find((s) => s.id === mark.student_id);
    if (isBeforeAdmission(student, input.date)) {
      return { ok: false, code: "INVALID_STUDENT" };
    }
    const stored = {
      student_id: mark.student_id,
      division_id: ctx.classTeacher.division_id,
      date: input.date,
      status: mark.status,
      updated_at: now,
      updated_by_user_id: userId,
      changed_by: "class_teacher"
    };
    await putJson2(kv, markKey(ctx.classTeacher.division_id, input.date, mark.student_id), stored);
    enqueueRenotify(kv, mark.student_id, input.date);
  }
  await putJson2(kv, dayKey(ctx.classTeacher.division_id, input.date), {
    division_id: ctx.classTeacher.division_id,
    date: input.date,
    submitted_at: now,
    submitted_by_user_id: userId
  });
  return {
    ok: true,
    result: {
      date: input.date,
      submitted_at: now,
      mark_count: input.marks.length
    }
  };
}
__name(submitTeacherAttendanceDay, "submitTeacherAttendanceDay");
async function patchTeacherAttendanceMark(kv, userId, studentId, input) {
  const student = await getStudent(kv, studentId);
  if (!student) return { ok: false, code: "NOT_FOUND" };
  const auth = await assertClassTeacherForDivision(kv, userId, student.division_id);
  if (!auth.ok) {
    if ("code" in auth && auth.code === "FORBIDDEN") {
      return { ok: false, code: "FORBIDDEN" };
    }
    return { ok: false, code: auth.code };
  }
  if (isBeforeAdmission(student, input.date)) {
    return { ok: false, code: "INVALID_STATUS" };
  }
  const previous = await getMark(kv, student.division_id, input.date, studentId);
  const previousStatus = previous?.status ?? "unmarked";
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const stored = {
    student_id: studentId,
    division_id: student.division_id,
    date: input.date,
    status: input.status,
    updated_at: now,
    updated_by_user_id: userId,
    changed_by: "class_teacher"
  };
  await putJson2(kv, markKey(student.division_id, input.date, studentId), stored);
  const audit = await appendAuditEvent(kv, {
    actorUserId: userId,
    action: "attendance.correct",
    meta: {
      student_id: studentId,
      date: input.date,
      previous_status: previousStatus,
      status: input.status
    }
  });
  const statusChanged = previousStatus !== input.status;
  const renotify_enqueued = statusChanged ? enqueueRenotify(kv, studentId, input.date) : false;
  return {
    ok: true,
    result: {
      student_id: studentId,
      date: input.date,
      status: input.status,
      previous_status: previousStatus,
      audit_id: audit.id,
      renotify_enqueued
    }
  };
}
__name(patchTeacherAttendanceMark, "patchTeacherAttendanceMark");
async function getAdminAttendanceDay(kv, divisionId, date) {
  const division = await getDivision(kv, divisionId);
  if (!division) return { ok: false, code: "NOT_FOUND" };
  const klass = await getClass(kv, division.class_id);
  const students = await listStudentsInDivision(kv, divisionId);
  const rows = [];
  for (const student of students) {
    const mark = await getMark(kv, divisionId, date, student.id);
    const resolved = resolveStudentStatus(student, date, mark);
    rows.push({
      student_id: student.id,
      display_name: student.name,
      status: resolved.status,
      last_changed_by: mark?.changed_by ?? null,
      editable: resolved.editable
    });
  }
  return {
    ok: true,
    day: {
      date,
      class_division: {
        division_id: divisionId,
        class_name: klass?.name ?? "",
        division_name: division.name
      },
      students: rows
    }
  };
}
__name(getAdminAttendanceDay, "getAdminAttendanceDay");
async function getAdminAttendanceSchoolDay(kv, date) {
  const classes = await listClassesWithDivisions(kv);
  const groups = [];
  for (const klass of classes) {
    for (const division of klass.divisions) {
      const result = await getAdminAttendanceDay(kv, division.id, date);
      if (!result.ok) continue;
      groups.push({
        division_id: division.id,
        class_name: klass.name,
        division_name: division.name,
        students: result.day.students
      });
    }
  }
  groups.sort(
    (a, b) => a.class_name === b.class_name ? a.division_name.localeCompare(b.division_name) : a.class_name.localeCompare(b.class_name)
  );
  return { ok: true, school_day: { date, groups } };
}
__name(getAdminAttendanceSchoolDay, "getAdminAttendanceSchoolDay");
async function adminOverrideAttendance(kv, adminUserId, input) {
  const student = await getStudent(kv, input.student_id);
  if (!student || student.division_id !== input.division_id) {
    return { ok: false, code: "NOT_FOUND" };
  }
  if (isBeforeAdmission(student, input.date)) {
    return { ok: false, code: "INVALID_STATUS" };
  }
  const previous = await getMark(kv, input.division_id, input.date, input.student_id);
  const previousStatus = previous?.status ?? "unmarked";
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const stored = {
    student_id: input.student_id,
    division_id: input.division_id,
    date: input.date,
    status: input.status,
    updated_at: now,
    updated_by_user_id: adminUserId,
    changed_by: "admin"
  };
  await putJson2(kv, markKey(input.division_id, input.date, input.student_id), stored);
  const audit = await appendAuditEvent(kv, {
    actorUserId: adminUserId,
    action: "attendance.admin_override",
    meta: {
      student_id: input.student_id,
      date: input.date,
      previous_status: previousStatus,
      status: input.status,
      reason: input.reason ?? ""
    }
  });
  const renotify_enqueued = previousStatus !== input.status ? enqueueRenotify(kv, input.student_id, input.date) : false;
  return {
    ok: true,
    result: {
      student_id: input.student_id,
      date: input.date,
      status: input.status,
      previous_status: previousStatus,
      audit_id: audit.id,
      renotify_enqueued
    }
  };
}
__name(adminOverrideAttendance, "adminOverrideAttendance");
async function listLinkedContactAttendance(kv, userId, studentId, opts) {
  const student = await getStudent(kv, studentId);
  if (!student) return { ok: false, code: "NOT_FOUND" };
  const limit = Math.min(Math.max(opts?.limit ?? 30, 1), 60);
  const items = [];
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  for (let i = 0; i < limit; i++) {
    const d = /* @__PURE__ */ new Date(`${today}T12:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() - i);
    const date = d.toISOString().slice(0, 10);
    const mark = await getMark(kv, student.division_id, date, studentId);
    const resolved = resolveStudentStatus(student, date, mark);
    items.push({
      date,
      status: resolved.status,
      label: resolved.status.charAt(0).toUpperCase() + resolved.status.slice(1)
    });
  }
  return { ok: true, items };
}
__name(listLinkedContactAttendance, "listLinkedContactAttendance");
async function getAdminStudentAttendanceHistory(kv, studentId, opts) {
  const student = await getStudent(kv, studentId);
  if (!student) return { ok: false, code: "NOT_FOUND" };
  const klass = await getClass(kv, student.class_id);
  const division = await getDivision(kv, student.division_id);
  const to = opts?.to ?? (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const limit = Math.min(Math.max(opts?.limit ?? 30, 1), 90);
  const from = opts?.from;
  const items = [];
  const cursor = /* @__PURE__ */ new Date(`${to}T12:00:00.000Z`);
  const fromBound = from ? /* @__PURE__ */ new Date(`${from}T12:00:00.000Z`) : null;
  while (items.length < limit) {
    const date = cursor.toISOString().slice(0, 10);
    if (fromBound && cursor < fromBound) break;
    const mark = await getMark(kv, student.division_id, date, studentId);
    const resolved = resolveStudentStatus(student, date, mark);
    items.push({
      date,
      status: resolved.status,
      last_changed_by: mark?.changed_by ?? null,
      editable: resolved.editable
    });
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    if (!fromBound && items.length >= limit) break;
  }
  return {
    ok: true,
    history: {
      student: {
        student_id: student.id,
        display_name: student.name,
        admission_no: student.admission_no,
        division_id: student.division_id,
        class_name: klass?.name ?? "",
        division_name: division?.name ?? ""
      },
      from: from ?? items.at(-1)?.date ?? to,
      to,
      items
    }
  };
}
__name(getAdminStudentAttendanceHistory, "getAdminStudentAttendanceHistory");
async function getAdminDivisionAttendanceRange(kv, divisionId, opts) {
  const division = await getDivision(kv, divisionId);
  if (!division) return { ok: false, code: "NOT_FOUND" };
  const klass = await getClass(kv, division.class_id);
  const students = await listStudentsInDivision(kv, divisionId);
  const to = opts?.to ?? (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const limit = Math.min(Math.max(opts?.limit ?? 7, 1), 31);
  const from = opts?.from;
  const dates = [];
  const cursor = /* @__PURE__ */ new Date(`${to}T12:00:00.000Z`);
  const fromBound = from ? /* @__PURE__ */ new Date(`${from}T12:00:00.000Z`) : null;
  while (dates.length < limit) {
    const date = cursor.toISOString().slice(0, 10);
    if (fromBound && cursor < fromBound) break;
    dates.push(date);
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    if (!fromBound && dates.length >= limit) break;
  }
  const cells = [];
  for (const date of dates) {
    for (const student of students) {
      const mark = await getMark(kv, divisionId, date, student.id);
      const resolved = resolveStudentStatus(student, date, mark);
      cells.push({
        date,
        student_id: student.id,
        status: resolved.status,
        last_changed_by: mark?.changed_by ?? null,
        editable: resolved.editable
      });
    }
  }
  return {
    ok: true,
    range: {
      class_division: {
        division_id: divisionId,
        class_name: klass?.name ?? "",
        division_name: division.name
      },
      from: from ?? dates.at(-1) ?? to,
      to,
      dates,
      students: students.map((student) => ({
        student_id: student.id,
        display_name: student.name
      })),
      cells
    }
  };
}
__name(getAdminDivisionAttendanceRange, "getAdminDivisionAttendanceRange");
async function getAdminSchoolAttendanceRange(kv, opts) {
  const classes = await listClassesWithDivisions(kv);
  const groups = [];
  let from;
  let to;
  let dates = [];
  for (const klass of classes) {
    for (const division of klass.divisions) {
      const result = await getAdminDivisionAttendanceRange(kv, division.id, opts);
      if (!result.ok) continue;
      if (dates.length === 0) {
        from = result.range.from;
        to = result.range.to;
        dates = result.range.dates;
      }
      groups.push({
        division_id: division.id,
        class_name: klass.name,
        division_name: division.name,
        students: result.range.students,
        cells: result.range.cells
      });
    }
  }
  groups.sort(
    (a, b) => a.class_name === b.class_name ? a.division_name.localeCompare(b.division_name) : a.class_name.localeCompare(b.class_name)
  );
  const resolvedTo = to ?? (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  return {
    ok: true,
    school_range: {
      from: from ?? dates.at(-1) ?? resolvedTo,
      to: resolvedTo,
      dates,
      groups
    }
  };
}
__name(getAdminSchoolAttendanceRange, "getAdminSchoolAttendanceRange");

// src/modules/roster/seed-dev-roster.ts
var ADMITTED_ON = "2026-04-01";
var TEACHING_STARTS = "2026-04-01";
var TEACHER_ID = "tch_seed_teacher";
var DEV_ACCOUNT_PASSWORD = "Qwerty@1";
var EXTRA_TEACHER_SEEDS = [
  {
    userId: "usr_seed_teacher2",
    teacherId: "tch_seed_teacher2",
    email: "teacher2@classsync.school",
    name: "Priya Nambiar"
  },
  {
    userId: "usr_seed_teacher3",
    teacherId: "tch_seed_teacher3",
    email: "teacher3@classsync.school",
    name: "Rajesh Kumar"
  },
  {
    userId: "usr_seed_teacher4",
    teacherId: "tch_seed_teacher4",
    email: "teacher4@classsync.school",
    name: "Suma Menon"
  },
  {
    userId: "usr_seed_teacher5",
    teacherId: "tch_seed_teacher5",
    email: "teacher5@classsync.school",
    name: "Anil Varma"
  }
];
var EXTRA_PARENT_SEEDS = [
  {
    userId: "usr_seed_parent2",
    lcId: "lc_seed_parent2",
    email: "parent2@classsync.school",
    name: "Lakshmi Varma",
    phone: "+91-98470-00002"
  },
  {
    userId: "usr_seed_parent3",
    lcId: "lc_seed_parent3",
    email: "parent3@classsync.school",
    name: "Mohan Iyer",
    phone: "+91-98470-00003"
  },
  {
    userId: "usr_seed_parent4",
    lcId: "lc_seed_parent4",
    email: "parent4@classsync.school",
    name: "Beena Thomas",
    phone: "+91-98470-00004"
  },
  {
    userId: "usr_seed_parent5",
    lcId: "lc_seed_parent5",
    email: "parent5@classsync.school",
    name: "Suresh Pillai",
    phone: "+91-98470-00005"
  }
];
var SECONDARY_LINK_SEEDS = [
  { linkId: "lnk_sec_009_p2", studentId: "stu_seed_009", lcId: "lc_seed_parent2" },
  { linkId: "lnk_sec_010_p2", studentId: "stu_seed_010", lcId: "lc_seed_parent2" },
  { linkId: "lnk_sec_011_p3", studentId: "stu_seed_011", lcId: "lc_seed_parent3" },
  { linkId: "lnk_sec_012_p3", studentId: "stu_seed_012", lcId: "lc_seed_parent3" },
  { linkId: "lnk_sec_013_p4", studentId: "stu_seed_013", lcId: "lc_seed_parent4" },
  { linkId: "lnk_sec_014_p4", studentId: "stu_seed_014", lcId: "lc_seed_parent4" },
  { linkId: "lnk_sec_015_p5", studentId: "stu_seed_015", lcId: "lc_seed_parent5" },
  { linkId: "lnk_sec_016_p5", studentId: "stu_seed_016", lcId: "lc_seed_parent5" }
];
var EXTRA_CLASS_TEACHER_SEEDS = [
  { id: "ct_seed_6b", teacherId: "tch_seed_teacher2", classId: "cls_seed_6", divisionId: "div_seed_6b" },
  { id: "ct_seed_7a", teacherId: "tch_seed_teacher3", classId: "cls_seed_7", divisionId: "div_seed_7a" },
  { id: "ct_seed_7b", teacherId: "tch_seed_teacher4", classId: "cls_seed_7", divisionId: "div_seed_7b" },
  { id: "ct_seed_8a", teacherId: "tch_seed_teacher5", classId: "cls_seed_8", divisionId: "div_seed_8a" }
];
var EXTRA_TEACHING_SEEDS = [
  { id: "ta_seed_6b_math", teacherId: "tch_seed_teacher2", classId: "cls_seed_6", divisionId: "div_seed_6b", subjectId: "sub_seed_math" },
  { id: "ta_seed_7a_eng", teacherId: "tch_seed_teacher3", classId: "cls_seed_7", divisionId: "div_seed_7a", subjectId: "sub_seed_eng" },
  { id: "ta_seed_7b_sci", teacherId: "tch_seed_teacher4", classId: "cls_seed_7", divisionId: "div_seed_7b", subjectId: "sub_seed_sci" },
  { id: "ta_seed_8a_ml", teacherId: "tch_seed_teacher5", classId: "cls_seed_8", divisionId: "div_seed_8a", subjectId: "sub_seed_ml" }
];
var CLASS_SEEDS = [
  {
    id: "cls_seed_5",
    name: "Class 5",
    grade: "5",
    divisions: [
      { id: "div_seed_5a", name: "A" },
      { id: "div_seed_5b", name: "B" }
    ]
  },
  {
    id: "cls_seed_6",
    name: "Class 6",
    grade: "6",
    divisions: [
      { id: "div_seed_6a", name: "A" },
      { id: "div_seed_6b", name: "B" }
    ]
  },
  {
    id: "cls_seed_7",
    name: "Class 7",
    grade: "7",
    divisions: [
      { id: "div_seed_7a", name: "A" },
      { id: "div_seed_7b", name: "B" }
    ]
  },
  {
    id: "cls_seed_8",
    name: "Class 8",
    grade: "8",
    divisions: [
      { id: "div_seed_8a", name: "A" },
      { id: "div_seed_8b", name: "B" }
    ]
  }
];
var SUBJECT_SEEDS = [
  { id: "sub_seed_math", name: "Mathematics" },
  { id: "sub_seed_eng", name: "English" },
  { id: "sub_seed_sci", name: "Science" },
  { id: "sub_seed_ml", name: "Malayalam" },
  { id: "sub_seed_soc", name: "Social Studies" }
];
var STUDENT_NAMES = [
  "Ananya Nair",
  "Arjun Menon",
  "Meera Krishnan",
  "Dev Prasad",
  "Isha Varma",
  "Rohan Pillai",
  "Priya Thomas",
  "Adithyan Suresh",
  "Kavya Menon",
  "Nithin Raj",
  "Sneha Das",
  "Vivek Nambiar",
  "Lakshmi Iyer",
  "Harish Kumar",
  "Divya Mohan",
  "Akash Venugopal",
  "Neha Balakrishnan",
  "Sanjay Kurup",
  "Anjali Ravi",
  "Kiran Oommen",
  "Parvathy Nair",
  "Rahul George",
  "Shreya Mathew",
  "Manu Krishnan",
  "Arya Sunil",
  "Deepak Chandran",
  "Reshma Prakash",
  "Vishnu Unni",
  "Gayathri Babu",
  "Fahad Ali",
  "Nandini Joshi",
  "Tarun Sekhar"
];
var CLASS_TEACHER_SEEDS = [
  { id: "ct_seed_5a", classId: "cls_seed_5", divisionId: "div_seed_5a" },
  { id: "ct_seed_5b", classId: "cls_seed_5", divisionId: "div_seed_5b" },
  { id: "ct_seed_6a", classId: "cls_seed_6", divisionId: "div_seed_6a" }
];
var TEACHING_SEEDS = [
  { id: "ta_seed_5a_math", classId: "cls_seed_5", divisionId: "div_seed_5a", subjectId: "sub_seed_math" },
  { id: "ta_seed_5a_eng", classId: "cls_seed_5", divisionId: "div_seed_5a", subjectId: "sub_seed_eng" },
  { id: "ta_seed_5a_sci", classId: "cls_seed_5", divisionId: "div_seed_5a", subjectId: "sub_seed_sci" },
  { id: "ta_seed_5b_math", classId: "cls_seed_5", divisionId: "div_seed_5b", subjectId: "sub_seed_math" },
  { id: "ta_seed_5b_ml", classId: "cls_seed_5", divisionId: "div_seed_5b", subjectId: "sub_seed_ml" },
  { id: "ta_seed_6a_math", classId: "cls_seed_6", divisionId: "div_seed_6a", subjectId: "sub_seed_math" },
  { id: "ta_seed_6a_sci", classId: "cls_seed_6", divisionId: "div_seed_6a", subjectId: "sub_seed_sci" },
  { id: "ta_seed_6b_eng", classId: "cls_seed_6", divisionId: "div_seed_6b", subjectId: "sub_seed_eng" }
];
var P2 = {
  teacher: "roster:teacher:",
  lc: "roster:lc:",
  student: "roster:student:",
  link: "roster:link:",
  studentLinks: "roster:student_links:",
  class: "roster:class:",
  division: "roster:division:",
  subject: "roster:subject:",
  classTeacher: "roster:class_teacher:",
  teaching: "roster:teaching:",
  listTeachers: "roster:list:teachers",
  listStudents: "roster:list:students",
  listClasses: "roster:list:classes",
  listClassTeachers: "roster:list:class_teachers",
  listSubjects: "roster:list:subjects",
  listTeaching: "roster:list:teaching",
  listLc: "roster:list:lc",
  lcUser: "roster:lc_user:"
};
async function getJson3(kv, key) {
  const raw2 = await kv.get(key);
  return raw2 ? JSON.parse(raw2) : null;
}
__name(getJson3, "getJson");
async function putJson3(kv, key, value) {
  await kv.put(key, JSON.stringify(value));
}
__name(putJson3, "putJson");
async function appendId2(kv, listKey, entityId) {
  const ids = await getJson3(kv, listKey) ?? [];
  if (!ids.includes(entityId)) {
    ids.push(entityId);
    await putJson3(kv, listKey, ids);
  }
}
__name(appendId2, "appendId");
function buildStudentSeeds() {
  const out = [];
  let index = 0;
  for (const klass of CLASS_SEEDS) {
    for (const division of klass.divisions) {
      for (let slot = 0; slot < 4; slot += 1) {
        const n = index + 1;
        out.push({
          id: `stu_seed_${String(n).padStart(3, "0")}`,
          name: STUDENT_NAMES[index] ?? `Student ${n}`,
          admission_no: `ADM-2026-${String(n).padStart(3, "0")}`,
          classId: klass.id,
          divisionId: division.id
        });
        index += 1;
      }
    }
  }
  return out;
}
__name(buildStudentSeeds, "buildStudentSeeds");
var STUDENT_SEEDS = buildStudentSeeds();
async function upsertExtraTeacher(kv, seed) {
  const existing = await getTeacher(kv, seed.teacherId);
  if (existing) return existing;
  const user = await ensureDevSeedUser(
    kv,
    {
      id: seed.userId,
      email: seed.email,
      phone: null,
      display_name: seed.name,
      roles: ["Teacher"]
    },
    DEV_ACCOUNT_PASSWORD
  );
  const teacher = {
    id: seed.teacherId,
    user_id: user.id,
    display_name: user.display_name,
    email: user.email,
    status: "active"
  };
  await putJson3(kv, `${P2.teacher}${teacher.id}`, teacher);
  await appendId2(kv, P2.listTeachers, teacher.id);
  return teacher;
}
__name(upsertExtraTeacher, "upsertExtraTeacher");
async function upsertExtraParent(kv, seed) {
  const existing = await getJson3(kv, `${P2.lc}${seed.lcId}`);
  if (existing) return existing;
  const user = await ensureDevSeedUser(
    kv,
    {
      id: seed.userId,
      email: seed.email,
      phone: seed.phone,
      display_name: seed.name,
      roles: ["LinkedContact"]
    },
    DEV_ACCOUNT_PASSWORD
  );
  const lc = {
    id: seed.lcId,
    user_id: user.id,
    display_name: user.display_name,
    email: user.email,
    phone: seed.phone,
    status: "active"
  };
  await putJson3(kv, `${P2.lc}${lc.id}`, lc);
  await putJson3(kv, `${P2.lcUser}${user.id}`, lc);
  await appendId2(kv, P2.listLc, lc.id);
  return lc;
}
__name(upsertExtraParent, "upsertExtraParent");
async function upsertSecondaryLink(kv, seed) {
  const student = await getStudent(kv, seed.studentId);
  const lc = await getJson3(kv, `${P2.lc}${seed.lcId}`);
  if (!student || !lc) return null;
  const existing = await getJson3(kv, `${P2.link}${seed.linkId}`);
  if (existing) return existing;
  const link = {
    id: seed.linkId,
    student_id: seed.studentId,
    linked_contact_id: seed.lcId,
    is_primary_guardian: false,
    status: "active"
  };
  await putJson3(kv, `${P2.link}${link.id}`, link);
  const ids = await getJson3(kv, `${P2.studentLinks}${seed.studentId}`) ?? [];
  if (!ids.includes(link.id)) {
    ids.push(link.id);
    await putJson3(kv, `${P2.studentLinks}${seed.studentId}`, ids);
  }
  return link;
}
__name(upsertSecondaryLink, "upsertSecondaryLink");
async function upsertClassTeacherForTeacher(kv, seed) {
  if (!await getTeacher(kv, seed.teacherId)) return null;
  return upsertClassTeacher(kv, {
    id: seed.id,
    teacherId: seed.teacherId,
    classId: seed.classId,
    divisionId: seed.divisionId
  });
}
__name(upsertClassTeacherForTeacher, "upsertClassTeacherForTeacher");
async function upsertTeachingForTeacher(kv, seed) {
  if (!await getTeacher(kv, seed.teacherId)) return null;
  return upsertTeachingAssignment(kv, {
    id: seed.id,
    teacherId: seed.teacherId,
    classId: seed.classId,
    divisionId: seed.divisionId,
    subjectId: seed.subjectId
  });
}
__name(upsertTeachingForTeacher, "upsertTeachingForTeacher");
async function ensureSeedTeacher(kv) {
  const existing = await getTeacher(kv, TEACHER_ID);
  if (existing) return existing;
  const user = await findUserById(kv, "usr_seed_teacher");
  if (!user) throw new Error("seed teacher missing");
  const teacher = {
    id: TEACHER_ID,
    user_id: user.id,
    display_name: user.display_name,
    email: user.email,
    status: "active"
  };
  await putJson3(kv, `${P2.teacher}${teacher.id}`, teacher);
  await appendId2(kv, P2.listTeachers, teacher.id);
  return teacher;
}
__name(ensureSeedTeacher, "ensureSeedTeacher");
async function upsertClass(kv, seed) {
  const existing = await getClass(kv, seed.id);
  if (existing) return existing;
  const klass = {
    id: seed.id,
    name: seed.name,
    grade: seed.grade,
    kind: "standard"
  };
  await putJson3(kv, `${P2.class}${klass.id}`, klass);
  await appendId2(kv, P2.listClasses, klass.id);
  return klass;
}
__name(upsertClass, "upsertClass");
async function upsertDivision(kv, classId, seed) {
  const existing = await getDivision(kv, seed.id);
  if (existing) return existing;
  const division = { id: seed.id, class_id: classId, name: seed.name };
  await putJson3(kv, `${P2.division}${division.id}`, division);
  return division;
}
__name(upsertDivision, "upsertDivision");
async function upsertSubject(kv, seed) {
  const existing = await getJson3(kv, `${P2.subject}${seed.id}`);
  if (existing) return existing;
  const subject = { id: seed.id, name: seed.name };
  await putJson3(kv, `${P2.subject}${subject.id}`, subject);
  await appendId2(kv, P2.listSubjects, subject.id);
  return subject;
}
__name(upsertSubject, "upsertSubject");
async function upsertClassTeacher(kv, seed) {
  const existing = await getJson3(kv, `${P2.classTeacher}${seed.id}`);
  if (existing) return existing;
  const row = {
    id: seed.id,
    teacher_id: seed.teacherId,
    class_id: seed.classId,
    division_id: seed.divisionId
  };
  await putJson3(kv, `${P2.classTeacher}${row.id}`, row);
  await appendId2(kv, P2.listClassTeachers, row.id);
  return row;
}
__name(upsertClassTeacher, "upsertClassTeacher");
async function upsertTeachingAssignment(kv, seed) {
  const existing = await getJson3(kv, `${P2.teaching}${seed.id}`);
  if (existing) return existing;
  const row = {
    id: seed.id,
    teacher_id: seed.teacherId,
    class_id: seed.classId,
    division_id: seed.divisionId,
    subject_id: seed.subjectId,
    starts_on: TEACHING_STARTS,
    ends_on: null
  };
  await putJson3(kv, `${P2.teaching}${row.id}`, row);
  await appendId2(kv, P2.listTeaching, row.id);
  return row;
}
__name(upsertTeachingAssignment, "upsertTeachingAssignment");
async function upsertSeedStudent(kv, seed, primaryLc) {
  const existing = await getStudent(kv, seed.id);
  if (existing) return existing;
  const student = {
    id: seed.id,
    name: seed.name,
    admission_no: seed.admission_no,
    class_id: seed.classId,
    division_id: seed.divisionId,
    status: "active",
    frozen: false,
    admitted_on: ADMITTED_ON
  };
  const link = {
    id: `lnk_${seed.id}`,
    student_id: seed.id,
    linked_contact_id: primaryLc.id,
    is_primary_guardian: true,
    status: "active"
  };
  await putJson3(kv, `${P2.student}${student.id}`, student);
  await putJson3(kv, `${P2.link}${link.id}`, link);
  await putJson3(kv, `${P2.studentLinks}${student.id}`, [link.id]);
  await appendId2(kv, P2.listStudents, student.id);
  return student;
}
__name(upsertSeedStudent, "upsertSeedStudent");
async function seedAttendanceMarks(kv, teacherUserId) {
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const dayKey2 = `attendance:day:div_seed_5a:${today}`;
  if (await kv.get(dayKey2)) return;
  await submitTeacherAttendanceDay(kv, teacherUserId, {
    date: today,
    marks: [
      { student_id: "stu_seed_001", status: "present" },
      { student_id: "stu_seed_002", status: "absent" },
      { student_id: "stu_seed_003", status: "leave" }
    ]
  });
}
__name(seedAttendanceMarks, "seedAttendanceMarks");
async function ensureSeedDevRoster(kv) {
  const parent = await ensureSeedLinkedContact(kv);
  const teacher = await ensureSeedTeacher(kv);
  const teacherUser = await findUserById(kv, teacher.user_id);
  if (!teacherUser) throw new Error("seed teacher user missing");
  for (const subjectSeed of SUBJECT_SEEDS) {
    await upsertSubject(kv, subjectSeed);
  }
  for (const classSeed of CLASS_SEEDS) {
    await upsertClass(kv, classSeed);
    for (const divisionSeed of classSeed.divisions) {
      await upsertDivision(kv, classSeed.id, divisionSeed);
    }
  }
  for (const classTeacherSeed of CLASS_TEACHER_SEEDS) {
    await upsertClassTeacher(kv, {
      id: classTeacherSeed.id,
      teacherId: teacher.id,
      classId: classTeacherSeed.classId,
      divisionId: classTeacherSeed.divisionId
    });
  }
  for (const teachingSeed of TEACHING_SEEDS) {
    await upsertTeachingAssignment(kv, {
      id: teachingSeed.id,
      teacherId: teacher.id,
      classId: teachingSeed.classId,
      divisionId: teachingSeed.divisionId,
      subjectId: teachingSeed.subjectId
    });
  }
  for (const teacherSeed of EXTRA_TEACHER_SEEDS) {
    await upsertExtraTeacher(kv, teacherSeed);
  }
  for (const parentSeed of EXTRA_PARENT_SEEDS) {
    await upsertExtraParent(kv, parentSeed);
  }
  for (const studentSeed of STUDENT_SEEDS) {
    await upsertSeedStudent(kv, studentSeed, parent);
  }
  for (const linkSeed of SECONDARY_LINK_SEEDS) {
    await upsertSecondaryLink(kv, linkSeed);
  }
  for (const classTeacherSeed of EXTRA_CLASS_TEACHER_SEEDS) {
    await upsertClassTeacherForTeacher(kv, classTeacherSeed);
  }
  for (const teachingSeed of EXTRA_TEACHING_SEEDS) {
    await upsertTeachingForTeacher(kv, teachingSeed);
  }
  await seedAttendanceMarks(kv, teacherUser.id);
}
__name(ensureSeedDevRoster, "ensureSeedDevRoster");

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
  if (String(c.env.SEED_DEV_ROSTER ?? "") === "true") {
    try {
      await ensureSeedDevRoster(c.env.KV);
    } catch (err7) {
      console.error("seed dev roster failed", err7);
    }
  }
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
    user: toMeUser(user, activeMode, c.get("session").activeStudentId ?? null),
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
async function listAdminsRoute(c) {
  return c.json({ items: await listAdmins(c.env.KV) });
}
__name(listAdminsRoute, "listAdminsRoute");
async function createAdminRoute(c) {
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
    const admin = await createAdmin(c.env.KV, {
      email: body.email,
      display_name: body.display_name,
      password: body.password
    });
    logFeatureSuccess(c, FEATURE2, "create_admin", { duration_ms: Date.now() - start });
    return c.json(admin, 201);
  } catch (e) {
    logFeatureError(c, FEATURE2, "create_admin", e);
    if (e instanceof Error && e.message === "USER_EXISTS") {
      return c.json(err("VALIDATION_ERROR", "User already exists"), 422);
    }
    throw e;
  }
}
__name(createAdminRoute, "createAdminRoute");
async function deactivateAdminRoute(c) {
  const admin = await deactivateAdmin(c.env.KV, pathId(c, "adminId"));
  if (!admin) return c.json(err("NOT_FOUND", "Admin not found"), 404);
  return c.json(admin);
}
__name(deactivateAdminRoute, "deactivateAdminRoute");
async function listLinkedContactsRoute(c) {
  const items = await listLinkedContacts(c.env.KV);
  const studentNamesByContact = await linkedStudentNamesByContactId(c.env.KV);
  return c.json({
    items: items.map((lc) => ({
      id: lc.id,
      display_name: lc.display_name,
      email: lc.email,
      phone: lc.phone,
      status: lc.status,
      linked_student_names: studentNamesByContact.get(lc.id) ?? []
    }))
  });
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
  if (!body.name?.trim()) {
    return c.json(err("VALIDATION_ERROR", "name required"), 400);
  }
  const kind = body.kind === "special" ? "special" : "standard";
  if (kind === "standard" && !body.grade?.trim()) {
    return c.json(err("VALIDATION_ERROR", "grade required for standard classes"), 400);
  }
  return c.json(
    await createClass(c.env.KV, { name: body.name, grade: body.grade, kind }),
    201
  );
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
async function updateSubjectRoute(c) {
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err("VALIDATION_ERROR", "Invalid JSON body"), 400);
  }
  if (!body.name?.trim()) return c.json(err("VALIDATION_ERROR", "name required"), 400);
  const subject = await updateSubject(c.env.KV, pathId(c, "subjectId"), body.name);
  if (!subject) return c.json(err("NOT_FOUND", "Subject not found"), 404);
  return c.json(subject);
}
__name(updateSubjectRoute, "updateSubjectRoute");
async function deleteSubjectRoute(c) {
  const subjectId = pathId(c, "subjectId");
  const result = await deleteSubject(c.env.KV, subjectId);
  if (result === "not_found") return c.json(err("NOT_FOUND", "Subject not found"), 404);
  if (result === "in_use") {
    return c.json(
      err("SUBJECT_IN_USE", "Remove teaching assignments for this subject before deleting it"),
      422
    );
  }
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get("userId"),
    action: "roster.delete_subject",
    meta: { subject_id: subjectId }
  });
  logFeatureSuccess(c, FEATURE2, "delete_subject", { subject_id: subjectId });
  return c.body(null, 204);
}
__name(deleteSubjectRoute, "deleteSubjectRoute");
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
async function deleteTeachingAssignmentRoute(c) {
  const assignmentId = pathId(c, "assignmentId");
  const ok = await deleteTeachingAssignment(c.env.KV, assignmentId);
  if (!ok) return c.json(err("NOT_FOUND", "Teaching assignment not found"), 404);
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get("userId"),
    action: "roster.delete_teaching_assignment",
    meta: { assignment_id: assignmentId }
  });
  logFeatureSuccess(c, FEATURE2, "delete_teaching_assignment", { assignment_id: assignmentId });
  return c.body(null, 204);
}
__name(deleteTeachingAssignmentRoute, "deleteTeachingAssignmentRoute");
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

// src/modules/parent/parent-store.ts
var CHILD_SEARCH_THRESHOLD = 12;
function decodeCursor(cursor) {
  if (!cursor) return 0;
  try {
    const parsed = JSON.parse(atob(cursor));
    return typeof parsed.o === "number" && parsed.o >= 0 ? parsed.o : 0;
  } catch {
    return 0;
  }
}
__name(decodeCursor, "decodeCursor");
function encodeCursor(offset) {
  return btoa(JSON.stringify({ o: offset }));
}
__name(encodeCursor, "encodeCursor");
async function summarizeChild(kv, userId, studentId) {
  const view = await linkedContactStudentView(kv, userId, studentId);
  if (!view.ok) return null;
  return {
    student_id: view.view.id,
    display_name: view.view.name,
    class_name: view.view.class_name,
    division_name: view.view.division_name
  };
}
__name(summarizeChild, "summarizeChild");
async function listLinkedContactChildren(kv, userId, opts) {
  const lc = await findLinkedContactByUserId(kv, userId);
  if (!lc) {
    return { items: [], total_active: 0, search_enabled: false, next_cursor: null };
  }
  const ids = await selectableStudentIdsForContact(kv, lc.id);
  ids.sort();
  const summaries = [];
  for (const sid of ids) {
    const row = await summarizeChild(kv, userId, sid);
    if (row) summaries.push(row);
  }
  const q = opts.q?.trim().toLowerCase();
  const filtered = q ? summaries.filter((s) => s.display_name.toLowerCase().includes(q)) : summaries;
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 50);
  const offset = decodeCursor(opts.cursor);
  const page = filtered.slice(offset, offset + limit);
  const nextOffset = offset + limit;
  const next_cursor = nextOffset < filtered.length ? encodeCursor(nextOffset) : null;
  return {
    items: page,
    total_active: summaries.length,
    search_enabled: summaries.length > CHILD_SEARCH_THRESHOLD,
    next_cursor
  };
}
__name(listLinkedContactChildren, "listLinkedContactChildren");
async function setActiveChildForSession(kv, sessionId, userId, studentId) {
  const view = await linkedContactStudentView(kv, userId, studentId);
  if (!view.ok) {
    return { ok: false, code: view.code };
  }
  const updated = await updateSessionActiveStudent(kv, sessionId, studentId);
  if (!updated) return { ok: false, code: "NOT_FOUND" };
  return {
    ok: true,
    active_student_id: studentId,
    child: {
      student_id: view.view.id,
      display_name: view.view.name,
      class_name: view.view.class_name,
      division_name: view.view.division_name
    }
  };
}
__name(setActiveChildForSession, "setActiveChildForSession");
async function getDashboardShell(kv, userId, activeStudentId) {
  if (!activeStudentId) return { ok: false, code: "NOT_SET" };
  const view = await linkedContactStudentView(kv, userId, activeStudentId);
  if (!view.ok) return { ok: false, code: view.code };
  const student = await getStudent(kv, activeStudentId);
  const todayStatus = student ? await getTodayStatusForStudent(kv, student) : "unmarked";
  const todayLabel = todayStatus.charAt(0).toUpperCase() + todayStatus.slice(1);
  return {
    ok: true,
    student: {
      student_id: view.view.id,
      display_name: view.view.name,
      class_name: view.view.class_name,
      division_name: view.view.division_name
    },
    sections: [
      {
        id: "overall_score",
        title: "Overall achievement",
        placeholder: "\u2014",
        href: null,
        trend: [
          { label: "W1", value: 58 },
          { label: "W2", value: 62 },
          { label: "W3", value: 65 },
          { label: "W4", value: 68 },
          { label: "W5", value: 72 }
        ]
      },
      {
        id: "attendance",
        title: "Attendance",
        placeholder: `Today: ${todayLabel}`,
        href: "/parent/attendance",
        today_status: todayStatus,
        today_label: todayLabel
      },
      {
        id: "today_covered",
        title: "Today in class",
        placeholder: "Not published yet",
        href: null,
        items: []
      },
      {
        id: "home_assignments",
        title: "Home assignments",
        placeholder: "Nothing due right now",
        href: null,
        items: []
      },
      { id: "timetable", title: "Timetable", placeholder: "No schedule yet", href: null },
      { id: "quick_links", title: "Quick links", placeholder: "Chat \xB7 Fees \xB7 Leave", href: null }
    ]
  };
}
__name(getDashboardShell, "getDashboardShell");

// src/modules/parent/routes.ts
function err2(code, message) {
  return { error: { code, message } };
}
__name(err2, "err");
async function listLinkedContactChildrenRoute(c) {
  const q = c.req.query("q") ?? void 0;
  const cursor = c.req.query("cursor") ?? void 0;
  const limitRaw = c.req.query("limit");
  const limit = limitRaw ? Number(limitRaw) : void 0;
  const page = await listLinkedContactChildren(c.env.KV, c.get("userId"), {
    q,
    cursor,
    limit: Number.isFinite(limit) ? limit : void 0
  });
  return c.json(page);
}
__name(listLinkedContactChildrenRoute, "listLinkedContactChildrenRoute");
async function putActiveChildRoute(c) {
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err2("VALIDATION_ERROR", "Invalid JSON body"), 400);
  }
  const studentId = body.student_id?.trim();
  if (!studentId) {
    return c.json(err2("VALIDATION_ERROR", "student_id is required"), 400);
  }
  const result = await setActiveChildForSession(
    c.env.KV,
    c.get("session").id,
    c.get("userId"),
    studentId
  );
  if (!result.ok) {
    if (result.code === "NOT_FOUND") {
      return c.json(err2("NOT_FOUND", "Student not found"), 404);
    }
    return c.json(err2("FORBIDDEN", "Not linked to this student"), 403);
  }
  return c.json({ active_student_id: result.active_student_id, child: result.child });
}
__name(putActiveChildRoute, "putActiveChildRoute");
async function getLinkedContactDashboardRoute(c) {
  const activeStudentId = c.get("session").activeStudentId ?? null;
  const result = await getDashboardShell(c.env.KV, c.get("userId"), activeStudentId);
  if (!result.ok) {
    if (result.code === "NOT_SET") {
      return c.json(err2("NOT_FOUND", "Active child not set"), 404);
    }
    if (result.code === "NOT_FOUND") {
      return c.json(err2("NOT_FOUND", "Student not found"), 404);
    }
    return c.json(err2("FORBIDDEN", "Student access is frozen"), 403);
  }
  return c.json({ student: result.student, sections: result.sections });
}
__name(getLinkedContactDashboardRoute, "getLinkedContactDashboardRoute");

// src/modules/attendance/routes.ts
var FEATURE3 = "attendance";
function err3(code, message) {
  return { error: { code, message } };
}
__name(err3, "err");
function pathId2(c, name) {
  return c.req.param(name) ?? "";
}
__name(pathId2, "pathId");
var MARK_STATUSES = /* @__PURE__ */ new Set(["present", "absent", "leave"]);
function logAttendanceFailure(c, action, reason, fields = {}) {
  logFeatureError(c, FEATURE3, action, reason, fields);
}
__name(logAttendanceFailure, "logAttendanceFailure");
async function getTeacherAttendanceRoute(c) {
  const date = c.req.query("date")?.trim();
  if (!date) return c.json(err3("VALIDATION_ERROR", "date is required"), 400);
  const result = await getTeacherAttendanceSheet(c.env.KV, c.get("userId"), date);
  if (!result.ok) {
    return c.json(err3("FORBIDDEN", "ClassTeacher not assigned for this class"), 403);
  }
  return c.json(result.sheet);
}
__name(getTeacherAttendanceRoute, "getTeacherAttendanceRoute");
async function putTeacherAttendanceRoute(c) {
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err3("VALIDATION_ERROR", "Invalid JSON body"), 400);
  }
  if (!body.date || !Array.isArray(body.marks) || body.marks.length === 0) {
    return c.json(err3("VALIDATION_ERROR", "date and marks are required"), 400);
  }
  const marks = [];
  for (const row of body.marks) {
    const studentId = row.student_id?.trim();
    const status = row.status?.trim();
    if (!studentId || !status || !MARK_STATUSES.has(status)) {
      return c.json(err3("VALIDATION_ERROR", "Invalid mark row"), 422);
    }
    marks.push({ student_id: studentId, status });
  }
  const result = await submitTeacherAttendanceDay(c.env.KV, c.get("userId"), {
    date: body.date,
    marks
  });
  if (!result.ok) {
    if (result.code === "NO_CLASS_TEACHER" || result.code === "NOT_TEACHER") {
      logAttendanceFailure(c, "submit_day", result.code, { date: body.date });
      return c.json(err3("FORBIDDEN", "ClassTeacher not assigned for this class"), 403);
    }
    if (result.code === "INVALID_STUDENT") {
      logAttendanceFailure(c, "submit_day", result.code, { date: body.date });
      return c.json(err3("VALIDATION_ERROR", "Student not in class or not editable"), 422);
    }
    logAttendanceFailure(c, "submit_day", "SUBMIT_FAILED", { date: body.date });
    return c.json(err3("VALIDATION_ERROR", "Submit failed"), 422);
  }
  logFeatureSuccess(c, FEATURE3, "submit_day", {
    date: body.date,
    mark_count: result.result.mark_count
  });
  return c.json(result.result);
}
__name(putTeacherAttendanceRoute, "putTeacherAttendanceRoute");
async function patchTeacherAttendanceRoute(c) {
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err3("VALIDATION_ERROR", "Invalid JSON body"), 400);
  }
  const date = body.date?.trim();
  const status = body.status?.trim();
  if (!date || !status || !MARK_STATUSES.has(status)) {
    return c.json(err3("VALIDATION_ERROR", "date and valid status are required"), 400);
  }
  const result = await patchTeacherAttendanceMark(
    c.env.KV,
    c.get("userId"),
    pathId2(c, "studentId"),
    { date, status }
  );
  if (!result.ok) {
    const studentId = pathId2(c, "studentId");
    if (result.code === "FORBIDDEN" || result.code === "NO_CLASS_TEACHER" || result.code === "NOT_TEACHER") {
      logAttendanceFailure(c, "correct_mark", result.code, { student_id: studentId, date });
      return c.json(err3("FORBIDDEN", "Not ClassTeacher for this student"), 403);
    }
    if (result.code === "NOT_FOUND") {
      logAttendanceFailure(c, "correct_mark", result.code, { student_id: studentId, date });
      return c.json(err3("NOT_FOUND", "Student not found"), 404);
    }
    if (result.code === "INVALID_STATUS") {
      logAttendanceFailure(c, "correct_mark", result.code, { student_id: studentId, date });
      return c.json(err3("VALIDATION_ERROR", "Cannot set status for this date"), 422);
    }
    logAttendanceFailure(c, "correct_mark", "CORRECTION_FAILED", { student_id: studentId, date });
    return c.json(err3("VALIDATION_ERROR", "Correction failed"), 422);
  }
  logFeatureSuccess(c, FEATURE3, "correct_mark", {
    student_id: result.result.student_id,
    date: result.result.date,
    audit_id: result.result.audit_id
  });
  return c.json(result.result);
}
__name(patchTeacherAttendanceRoute, "patchTeacherAttendanceRoute");
async function getLinkedContactAttendanceRoute(c) {
  const activeStudentId = c.get("session").activeStudentId ?? null;
  if (!activeStudentId) {
    const lc = await findLinkedContactByUserId(c.env.KV, c.get("userId"));
    if (lc) {
      const selectable = await selectableStudentIdsForContact(c.env.KV, lc.id);
      if (selectable.length === 0 && await hasLinkedStudentsForContact(c.env.KV, lc.id)) {
        return c.json(err3("FORBIDDEN", "Student access is frozen"), 403);
      }
    }
    return c.json(err3("NOT_FOUND", "Active child not set"), 404);
  }
  const view = await linkedContactStudentView(c.env.KV, c.get("userId"), activeStudentId);
  if (!view.ok) {
    if (view.code === "FROZEN") return c.json(err3("FORBIDDEN", "Student access is frozen"), 403);
    if (view.code === "NOT_FOUND") return c.json(err3("NOT_FOUND", "Student not found"), 404);
    return c.json(err3("FORBIDDEN", "Not linked to this student"), 403);
  }
  const limitRaw = c.req.query("limit");
  const limit = limitRaw ? Number(limitRaw) : void 0;
  const page = await listLinkedContactAttendance(c.env.KV, c.get("userId"), activeStudentId, {
    limit: Number.isFinite(limit) ? limit : void 0
  });
  if (!page.ok) return c.json(err3("NOT_FOUND", "Student not found"), 404);
  return c.json({
    student: {
      student_id: view.view.id,
      display_name: view.view.name,
      class_name: view.view.class_name,
      division_name: view.view.division_name
    },
    items: page.items,
    next_cursor: null
  });
}
__name(getLinkedContactAttendanceRoute, "getLinkedContactAttendanceRoute");
async function getAdminStudentAttendanceHistoryRoute(c) {
  const studentId = pathId2(c, "studentId").trim();
  if (!studentId) return c.json(err3("VALIDATION_ERROR", "studentId required"), 400);
  const from = c.req.query("from")?.trim() || void 0;
  const to = c.req.query("to")?.trim() || void 0;
  const limitRaw = c.req.query("limit")?.trim();
  const limit = limitRaw ? Number.parseInt(limitRaw, 10) : void 0;
  const result = await getAdminStudentAttendanceHistory(c.env.KV, studentId, { from, to, limit });
  if (!result.ok) return c.json(err3("NOT_FOUND", "Student not found"), 404);
  return c.json(result.history);
}
__name(getAdminStudentAttendanceHistoryRoute, "getAdminStudentAttendanceHistoryRoute");
async function getAdminDivisionAttendanceRangeRoute(c) {
  const divisionId = pathId2(c, "divisionId").trim();
  if (!divisionId) return c.json(err3("VALIDATION_ERROR", "divisionId required"), 400);
  const from = c.req.query("from")?.trim() || void 0;
  const to = c.req.query("to")?.trim() || void 0;
  const limitRaw = c.req.query("limit")?.trim();
  const limit = limitRaw ? Number.parseInt(limitRaw, 10) : void 0;
  const result = await getAdminDivisionAttendanceRange(c.env.KV, divisionId, { from, to, limit });
  if (!result.ok) return c.json(err3("NOT_FOUND", "Division not found"), 404);
  return c.json(result.range);
}
__name(getAdminDivisionAttendanceRangeRoute, "getAdminDivisionAttendanceRangeRoute");
async function getAdminAttendanceRoute(c) {
  const divisionId = c.req.query("division_id")?.trim();
  const date = c.req.query("date")?.trim();
  const from = c.req.query("from")?.trim() || void 0;
  const to = c.req.query("to")?.trim() || void 0;
  const limitRaw = c.req.query("limit")?.trim();
  const limit = limitRaw ? Number.parseInt(limitRaw, 10) : void 0;
  if (!divisionId) {
    if (from || to) {
      const result3 = await getAdminSchoolAttendanceRange(c.env.KV, { from, to, limit });
      return c.json(result3.school_range);
    }
    if (!date) {
      return c.json(err3("VALIDATION_ERROR", "date is required"), 400);
    }
    const result2 = await getAdminAttendanceSchoolDay(c.env.KV, date);
    return c.json(result2.school_day);
  }
  if (!date) {
    return c.json(err3("VALIDATION_ERROR", "date is required"), 400);
  }
  const result = await getAdminAttendanceDay(c.env.KV, divisionId, date);
  if (!result.ok) return c.json(err3("NOT_FOUND", "Division not found"), 404);
  return c.json(result.day);
}
__name(getAdminAttendanceRoute, "getAdminAttendanceRoute");
async function postAdminAttendanceOverrideRoute(c) {
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err3("VALIDATION_ERROR", "Invalid JSON body"), 400);
  }
  const studentId = body.student_id?.trim();
  const divisionId = body.division_id?.trim();
  const date = body.date?.trim();
  const status = body.status?.trim();
  if (!studentId || !divisionId || !date || !status || !MARK_STATUSES.has(status)) {
    return c.json(err3("VALIDATION_ERROR", "student_id, division_id, date, status required"), 400);
  }
  const result = await adminOverrideAttendance(c.env.KV, c.get("userId"), {
    student_id: studentId,
    division_id: divisionId,
    date,
    status,
    reason: body.reason
  });
  if (!result.ok) {
    if (result.code === "NOT_FOUND") {
      logAttendanceFailure(c, "admin_override", result.code, { student_id: studentId, date });
      return c.json(err3("NOT_FOUND", "Student not found"), 404);
    }
    if (result.code === "INVALID_STATUS") {
      logAttendanceFailure(c, "admin_override", result.code, { student_id: studentId, date });
      return c.json(err3("VALIDATION_ERROR", "Invalid status for date"), 422);
    }
    logAttendanceFailure(c, "admin_override", "OVERRIDE_FAILED", { student_id: studentId, date });
    return c.json(err3("VALIDATION_ERROR", "Override failed"), 422);
  }
  logFeatureSuccess(c, FEATURE3, "admin_override", {
    student_id: result.result.student_id,
    date: result.result.date,
    audit_id: result.result.audit_id
  });
  return c.json(result.result);
}
__name(postAdminAttendanceOverrideRoute, "postAdminAttendanceOverrideRoute");

// src/modules/chat/chat-store.ts
var P3 = {
  thread: "chat:thread:",
  byPair: "chat:thread_pair:",
  list: "chat:list:threads",
  msg: "chat:msg:",
  threadMsgs: "chat:thread_msgs:"
};
var BODY_MAX = 4e3;
async function getJson4(kv, key) {
  const raw2 = await kv.get(key);
  return raw2 ? JSON.parse(raw2) : null;
}
__name(getJson4, "getJson");
async function putJson4(kv, key, value) {
  await kv.put(key, JSON.stringify(value));
}
__name(putJson4, "putJson");
function pairKey(studentId, subjectId) {
  return `${P3.byPair}${studentId}:${subjectId}`;
}
__name(pairKey, "pairKey");
function isActiveAssignment(row, onDate = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)) {
  if (row.ends_on != null && row.ends_on < onDate) return false;
  return true;
}
__name(isActiveAssignment, "isActiveAssignment");
async function findActiveAssignmentForStudentSubject(kv, student, subjectId) {
  const rows = await listTeachingAssignments(kv);
  return rows.find(
    (a) => isActiveAssignment(a) && a.subject_id === subjectId && a.class_id === student.class_id && a.division_id === student.division_id
  ) ?? null;
}
__name(findActiveAssignmentForStudentSubject, "findActiveAssignmentForStudentSubject");
function matchesTeacherStudentSubject(a, teacherId, student, subjectId) {
  return a.teacher_id === teacherId && a.subject_id === subjectId && a.class_id === student.class_id && a.division_id === student.division_id;
}
__name(matchesTeacherStudentSubject, "matchesTeacherStudentSubject");
async function findTeacherAssignmentForStudentSubject(kv, teacherId, student, subjectId) {
  const rows = await listTeachingAssignments(kv);
  return rows.find(
    (a) => isActiveAssignment(a) && matchesTeacherStudentSubject(a, teacherId, student, subjectId)
  ) ?? null;
}
__name(findTeacherAssignmentForStudentSubject, "findTeacherAssignmentForStudentSubject");
async function findTeacherAssignmentIncludingEnded(kv, teacherId, student, subjectId) {
  const rows = await listTeachingAssignments(kv);
  return rows.find((a) => matchesTeacherStudentSubject(a, teacherId, student, subjectId)) ?? null;
}
__name(findTeacherAssignmentIncludingEnded, "findTeacherAssignmentIncludingEnded");
async function rememberTeacherParticipant(kv, thread, teacherId) {
  const ids = thread.teacher_participant_ids ?? [];
  if (ids.includes(teacherId)) return thread;
  const next = {
    ...thread,
    teacher_participant_ids: [...ids, teacherId]
  };
  await putJson4(kv, `${P3.thread}${thread.id}`, next);
  return next;
}
__name(rememberTeacherParticipant, "rememberTeacherParticipant");
async function getChatThread(kv, threadId) {
  return getJson4(kv, `${P3.thread}${threadId}`);
}
__name(getChatThread, "getChatThread");
async function getChatThreadByPair(kv, studentId, subjectId) {
  const id2 = await kv.get(pairKey(studentId, subjectId));
  if (!id2) return null;
  return getChatThread(kv, id2);
}
__name(getChatThreadByPair, "getChatThreadByPair");
async function ensureChatThread(kv, input) {
  if (input.activeMode !== "Teacher" && input.activeMode !== "LinkedContact") {
    return { ok: false, code: "WRONG_MODE" };
  }
  const student = await getStudent(kv, input.studentId);
  if (!student) return { ok: false, code: "NOT_FOUND" };
  const subject = await getSubject(kv, input.subjectId);
  if (!subject) return { ok: false, code: "NOT_FOUND" };
  const anyAssignment = await findActiveAssignmentForStudentSubject(kv, student, input.subjectId);
  if (!anyAssignment) return { ok: false, code: "NO_ASSIGNMENT" };
  let canWrite = false;
  let teacherIdToRemember = null;
  if (input.activeMode === "Teacher") {
    const teacher = await findTeacherByUserId(kv, input.userId);
    if (!teacher) return { ok: false, code: "FORBIDDEN" };
    const mine = await findTeacherAssignmentForStudentSubject(
      kv,
      teacher.id,
      student,
      input.subjectId
    );
    if (!mine) return { ok: false, code: "FORBIDDEN" };
    canWrite = true;
    teacherIdToRemember = teacher.id;
  } else {
    if (input.activeStudentId && input.activeStudentId !== input.studentId) {
      return { ok: false, code: "FORBIDDEN" };
    }
    const view = await linkedContactStudentView(kv, input.userId, input.studentId);
    if (!view.ok) {
      return { ok: false, code: view.code === "NOT_FOUND" ? "NOT_FOUND" : "FORBIDDEN" };
    }
    canWrite = true;
  }
  const existing = await getChatThreadByPair(kv, input.studentId, input.subjectId);
  if (existing) {
    const thread2 = teacherIdToRemember ? await rememberTeacherParticipant(kv, existing, teacherIdToRemember) : existing;
    return {
      ok: true,
      created: false,
      thread: thread2,
      can_write: canWrite,
      subject_name: subject.name,
      student_display_name: student.name
    };
  }
  const thread = {
    id: `cth_${crypto.randomUUID().slice(0, 8)}`,
    student_id: input.studentId,
    subject_id: input.subjectId,
    created_at: (/* @__PURE__ */ new Date()).toISOString(),
    last_message_at: null,
    ...teacherIdToRemember ? { teacher_participant_ids: [teacherIdToRemember] } : {}
  };
  await putJson4(kv, `${P3.thread}${thread.id}`, thread);
  await kv.put(pairKey(input.studentId, input.subjectId), thread.id);
  const ids = await getJson4(kv, P3.list) ?? [];
  if (!ids.includes(thread.id)) {
    ids.push(thread.id);
    await putJson4(kv, P3.list, ids);
  }
  return {
    ok: true,
    created: true,
    thread,
    can_write: canWrite,
    subject_name: subject.name,
    student_display_name: student.name
  };
}
__name(ensureChatThread, "ensureChatThread");
function toChatThreadResponse(thread, extras) {
  return {
    id: thread.id,
    student_id: thread.student_id,
    subject_id: thread.subject_id,
    subject_name: extras.subject_name,
    student_display_name: extras.student_display_name,
    can_write: extras.can_write,
    last_message_at: thread.last_message_at,
    created_at: thread.created_at
  };
}
__name(toChatThreadResponse, "toChatThreadResponse");
async function authorizeThreadWrite(kv, input) {
  if (input.activeMode !== "Teacher" && input.activeMode !== "LinkedContact") {
    return { ok: false, code: "WRONG_MODE" };
  }
  const student = await getStudent(kv, input.thread.student_id);
  if (!student) return { ok: false, code: "NOT_FOUND" };
  if (input.activeMode === "Teacher") {
    const teacher = await findTeacherByUserId(kv, input.userId);
    if (!teacher) return { ok: false, code: "FORBIDDEN" };
    const mine = await findTeacherAssignmentForStudentSubject(
      kv,
      teacher.id,
      student,
      input.thread.subject_id
    );
    if (!mine) return { ok: false, code: "FORBIDDEN" };
    await rememberTeacherParticipant(kv, input.thread, teacher.id);
    return { ok: true, sender_role: "SubjectTeacher" };
  }
  const view = await linkedContactStudentView(kv, input.userId, input.thread.student_id);
  if (!view.ok) {
    return { ok: false, code: view.code === "NOT_FOUND" ? "NOT_FOUND" : "FORBIDDEN" };
  }
  return { ok: true, sender_role: "LinkedContact" };
}
__name(authorizeThreadWrite, "authorizeThreadWrite");
async function sendChatMessage(kv, input) {
  const thread = await getChatThread(kv, input.threadId);
  if (!thread) return { ok: false, code: "NOT_FOUND" };
  const authz = await authorizeThreadWrite(kv, {
    userId: input.userId,
    activeMode: input.activeMode,
    thread
  });
  if (!authz.ok) return { ok: false, code: authz.code };
  const body = input.body.trim();
  if (!body) return { ok: false, code: "UNPROCESSABLE" };
  if (body.length > BODY_MAX) return { ok: false, code: "UNPROCESSABLE" };
  const gate = await authorizeThreadWrite(kv, {
    userId: input.userId,
    activeMode: input.activeMode,
    thread
  });
  if (!gate.ok) return { ok: false, code: gate.code };
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const message = {
    id: `cmsg_${crypto.randomUUID().slice(0, 8)}`,
    thread_id: thread.id,
    sender_user_id: input.userId,
    sender_role: gate.sender_role,
    body,
    created_at: now
  };
  await putJson4(kv, `${P3.msg}${message.id}`, message);
  const ids = await getJson4(kv, `${P3.threadMsgs}${thread.id}`) ?? [];
  ids.push(message.id);
  await putJson4(kv, `${P3.threadMsgs}${thread.id}`, ids);
  thread.last_message_at = now;
  await putJson4(kv, `${P3.thread}${thread.id}`, thread);
  return { ok: true, message };
}
__name(sendChatMessage, "sendChatMessage");
function toChatMessageResponse(message) {
  return {
    id: message.id,
    thread_id: message.thread_id,
    sender_user_id: message.sender_user_id,
    sender_role: message.sender_role,
    body: message.body,
    created_at: message.created_at
  };
}
__name(toChatMessageResponse, "toChatMessageResponse");
async function authorizeThreadRead(kv, input) {
  if (input.activeMode !== "Teacher" && input.activeMode !== "LinkedContact") {
    return { ok: false, code: "WRONG_MODE" };
  }
  const student = await getStudent(kv, input.thread.student_id);
  if (!student) return { ok: false, code: "NOT_FOUND" };
  if (input.activeMode === "Teacher") {
    const teacher = await findTeacherByUserId(kv, input.userId);
    if (!teacher) return { ok: false, code: "FORBIDDEN" };
    const active = await findTeacherAssignmentForStudentSubject(
      kv,
      teacher.id,
      student,
      input.thread.subject_id
    );
    if (active) return { ok: true, can_write: true };
    const ended = await findTeacherAssignmentIncludingEnded(
      kv,
      teacher.id,
      student,
      input.thread.subject_id
    );
    if (ended) return { ok: true, can_write: false };
    if ((input.thread.teacher_participant_ids ?? []).includes(teacher.id)) {
      return { ok: true, can_write: false };
    }
    return { ok: false, code: "FORBIDDEN" };
  }
  const view = await linkedContactStudentView(kv, input.userId, input.thread.student_id);
  if (!view.ok) {
    return { ok: false, code: view.code === "NOT_FOUND" ? "NOT_FOUND" : "FORBIDDEN" };
  }
  return { ok: true, can_write: true };
}
__name(authorizeThreadRead, "authorizeThreadRead");
async function getAuthorizedChatThread(kv, input) {
  const thread = await getChatThread(kv, input.threadId);
  if (!thread) return { ok: false, code: "NOT_FOUND" };
  const authz = await authorizeThreadRead(kv, {
    userId: input.userId,
    activeMode: input.activeMode,
    thread
  });
  if (!authz.ok) return { ok: false, code: authz.code };
  const student = await getStudent(kv, thread.student_id);
  const subject = await getSubject(kv, thread.subject_id);
  return {
    ok: true,
    thread,
    can_write: authz.can_write,
    subject_name: subject?.name ?? "",
    student_display_name: student?.name ?? ""
  };
}
__name(getAuthorizedChatThread, "getAuthorizedChatThread");
async function listChatMessages(kv, input) {
  const thread = await getChatThread(kv, input.threadId);
  if (!thread) return { ok: false, code: "NOT_FOUND" };
  const authz = await authorizeThreadRead(kv, {
    userId: input.userId,
    activeMode: input.activeMode,
    thread
  });
  if (!authz.ok) return { ok: false, code: authz.code };
  const ids = await getJson4(kv, `${P3.threadMsgs}${thread.id}`) ?? [];
  const messages = [];
  for (const id2 of ids) {
    const msg = await getJson4(kv, `${P3.msg}${id2}`);
    if (msg) messages.push(msg);
  }
  return { ok: true, messages };
}
__name(listChatMessages, "listChatMessages");
async function listChatThreads(kv, input) {
  if (input.activeMode !== "Teacher" && input.activeMode !== "LinkedContact") {
    return { ok: false, code: "WRONG_MODE" };
  }
  if (input.activeMode === "LinkedContact") {
    if (!input.activeStudentId) {
      return { ok: true, threads: [] };
    }
    const view = await linkedContactStudentView(kv, input.userId, input.activeStudentId);
    if (!view.ok) {
      return { ok: false, code: "FORBIDDEN" };
    }
  }
  const ids = await getJson4(kv, P3.list) ?? [];
  const out = [];
  for (const id2 of ids) {
    const thread = await getChatThread(kv, id2);
    if (!thread) continue;
    if (input.activeMode === "LinkedContact" && thread.student_id !== input.activeStudentId) {
      continue;
    }
    const authz = await authorizeThreadRead(kv, {
      userId: input.userId,
      activeMode: input.activeMode,
      thread
    });
    if (!authz.ok) continue;
    const student = await getStudent(kv, thread.student_id);
    const subject = await getSubject(kv, thread.subject_id);
    out.push({
      thread,
      can_write: authz.can_write,
      subject_name: subject?.name ?? "",
      student_display_name: student?.name ?? ""
    });
  }
  return { ok: true, threads: out };
}
__name(listChatThreads, "listChatThreads");

// src/modules/chat/routes.ts
var FEATURE4 = "chat";
function err4(code, message) {
  return { error: { code, message } };
}
__name(err4, "err");
function denyMode(c, action) {
  logAuthFailure(c, "WRONG_MODE", `chat ${action}`);
  return c.json(err4("WRONG_MODE", "Teacher or LinkedContact mode required"), 403);
}
__name(denyMode, "denyMode");
async function listChatThreadsRoute(c) {
  const start = Date.now();
  const result = await listChatThreads(c.env.KV, {
    userId: c.get("userId"),
    activeMode: c.get("activeMode"),
    activeStudentId: c.get("session").activeStudentId
  });
  if (!result.ok) {
    if (result.code === "WRONG_MODE") return denyMode(c, "list_threads");
    logAuthFailure(c, result.code, "chat list_threads");
    return c.json(err4("FORBIDDEN", "Not authorized to list chat threads"), 403);
  }
  logFeatureSuccess(c, FEATURE4, "list_threads", {
    count: result.threads.length,
    duration_ms: Date.now() - start
  });
  return c.json({
    data: result.threads.map(
      (row) => toChatThreadResponse(row.thread, {
        can_write: row.can_write,
        subject_name: row.subject_name,
        student_display_name: row.student_display_name
      })
    ),
    next_cursor: null
  });
}
__name(listChatThreadsRoute, "listChatThreadsRoute");
async function ensureChatThreadRoute(c) {
  const start = Date.now();
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err4("VALIDATION_ERROR", "Invalid JSON body"), 400);
  }
  const studentId = body.student_id?.trim();
  const subjectId = body.subject_id?.trim();
  if (!studentId || !subjectId) {
    return c.json(err4("VALIDATION_ERROR", "student_id and subject_id are required"), 400);
  }
  const result = await ensureChatThread(c.env.KV, {
    userId: c.get("userId"),
    activeMode: c.get("activeMode"),
    activeStudentId: c.get("session").activeStudentId,
    studentId,
    subjectId
  });
  if (!result.ok) {
    if (result.code === "NOT_FOUND") {
      logFeatureError(c, FEATURE4, "ensure_thread", result.code, {
        student_id: studentId,
        subject_id: subjectId
      });
      return c.json(err4("NOT_FOUND", "Student or subject not found"), 404);
    }
    if (result.code === "NO_ASSIGNMENT") {
      logAuthFailure(c, result.code, "chat ensure_thread");
      return c.json(
        err4("FORBIDDEN", "No active TeachingAssignment for this student and subject"),
        403
      );
    }
    if (result.code === "WRONG_MODE") return denyMode(c, "ensure_thread");
    logAuthFailure(c, result.code, "chat ensure_thread");
    return c.json(err4("FORBIDDEN", "Not authorized for this chat thread"), 403);
  }
  if (result.created) {
    await appendAuditEvent(c.env.KV, {
      actorUserId: c.get("userId"),
      action: "chat.ensure_thread",
      meta: { thread_id: result.thread.id, student_id: studentId, subject_id: subjectId }
    });
  }
  logFeatureSuccess(c, FEATURE4, "ensure_thread", {
    thread_id: result.thread.id,
    created: result.created,
    student_id: studentId,
    subject_id: subjectId,
    duration_ms: Date.now() - start
  });
  const payload = toChatThreadResponse(result.thread, {
    can_write: result.can_write,
    subject_name: result.subject_name,
    student_display_name: result.student_display_name
  });
  return c.json(payload, result.created ? 201 : 200);
}
__name(ensureChatThreadRoute, "ensureChatThreadRoute");
async function sendChatMessageRoute(c) {
  const start = Date.now();
  const threadId = c.req.param("threadId")?.trim();
  if (!threadId) {
    return c.json(err4("VALIDATION_ERROR", "threadId is required"), 400);
  }
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err4("VALIDATION_ERROR", "Invalid JSON body"), 400);
  }
  if (typeof body.body !== "string") {
    return c.json(err4("VALIDATION_ERROR", "body is required"), 400);
  }
  const result = await sendChatMessage(c.env.KV, {
    userId: c.get("userId"),
    activeMode: c.get("activeMode"),
    threadId,
    body: body.body
  });
  if (!result.ok) {
    if (result.code === "NOT_FOUND") {
      logFeatureError(c, FEATURE4, "send_message", result.code, { thread_id: threadId });
      return c.json(err4("NOT_FOUND", "Thread not found"), 404);
    }
    if (result.code === "WRONG_MODE") return denyMode(c, "send_message");
    if (result.code === "UNPROCESSABLE") {
      logFeatureError(c, FEATURE4, "send_message", result.code, { thread_id: threadId });
      return c.json(err4("UNPROCESSABLE", "Message body empty or exceeds 4000 characters"), 422);
    }
    logAuthFailure(c, result.code, "chat send_message");
    await appendAuditEvent(c.env.KV, {
      actorUserId: c.get("userId"),
      action: "chat.send_denied",
      meta: { thread_id: threadId, reason: result.code }
    });
    return c.json(err4("FORBIDDEN", "Not authorized to send in this thread"), 403);
  }
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get("userId"),
    action: "chat.send_message",
    meta: { thread_id: threadId, message_id: result.message.id }
  });
  logFeatureSuccess(c, FEATURE4, "send_message", {
    thread_id: threadId,
    message_id: result.message.id,
    duration_ms: Date.now() - start
  });
  return c.json(toChatMessageResponse(result.message), 201);
}
__name(sendChatMessageRoute, "sendChatMessageRoute");
async function getChatThreadRoute(c) {
  const start = Date.now();
  const threadId = c.req.param("threadId")?.trim();
  if (!threadId) {
    return c.json(err4("VALIDATION_ERROR", "threadId is required"), 400);
  }
  const result = await getAuthorizedChatThread(c.env.KV, {
    userId: c.get("userId"),
    activeMode: c.get("activeMode"),
    threadId
  });
  if (!result.ok) {
    if (result.code === "NOT_FOUND") {
      logFeatureError(c, FEATURE4, "get_thread", result.code, { thread_id: threadId });
      return c.json(err4("NOT_FOUND", "Thread not found"), 404);
    }
    if (result.code === "WRONG_MODE") return denyMode(c, "get_thread");
    logAuthFailure(c, result.code, "chat get_thread");
    return c.json(err4("FORBIDDEN", "Not authorized for this chat thread"), 403);
  }
  logFeatureSuccess(c, FEATURE4, "get_thread", {
    thread_id: threadId,
    duration_ms: Date.now() - start
  });
  return c.json(
    toChatThreadResponse(result.thread, {
      can_write: result.can_write,
      subject_name: result.subject_name,
      student_display_name: result.student_display_name
    })
  );
}
__name(getChatThreadRoute, "getChatThreadRoute");
async function listChatMessagesRoute(c) {
  const start = Date.now();
  const threadId = c.req.param("threadId")?.trim();
  if (!threadId) {
    return c.json(err4("VALIDATION_ERROR", "threadId is required"), 400);
  }
  const result = await listChatMessages(c.env.KV, {
    userId: c.get("userId"),
    activeMode: c.get("activeMode"),
    threadId
  });
  if (!result.ok) {
    if (result.code === "NOT_FOUND") {
      logFeatureError(c, FEATURE4, "list_messages", result.code, { thread_id: threadId });
      return c.json(err4("NOT_FOUND", "Thread not found"), 404);
    }
    if (result.code === "WRONG_MODE") return denyMode(c, "list_messages");
    logAuthFailure(c, result.code, "chat list_messages");
    return c.json(err4("FORBIDDEN", "Not authorized to read this thread"), 403);
  }
  logFeatureSuccess(c, FEATURE4, "list_messages", {
    thread_id: threadId,
    count: result.messages.length,
    duration_ms: Date.now() - start
  });
  return c.json({
    data: result.messages.map(toChatMessageResponse),
    next_cursor: null
  });
}
__name(listChatMessagesRoute, "listChatMessagesRoute");

// src/modules/announcements/announce-store.ts
var P4 = {
  item: "announce:item:",
  classList: "announce:list:"
};
var TITLE_MAX = 200;
var BODY_MAX2 = 8e3;
async function getJson5(kv, key) {
  const raw2 = await kv.get(key);
  return raw2 ? JSON.parse(raw2) : null;
}
__name(getJson5, "getJson");
async function putJson5(kv, key, value) {
  await kv.put(key, JSON.stringify(value));
}
__name(putJson5, "putJson");
function classListKey(classId, divisionId) {
  return `${P4.classList}${classId}:${divisionId}`;
}
__name(classListKey, "classListKey");
async function appendClassAnnouncement(kv, classId, divisionId, announcementId) {
  const key = classListKey(classId, divisionId);
  const ids = await getJson5(kv, key) ?? [];
  ids.unshift(announcementId);
  await putJson5(kv, key, ids);
}
__name(appendClassAnnouncement, "appendClassAnnouncement");
function studentInClassDivision(student, classId, divisionId) {
  return student.class_id === classId && student.division_id === divisionId;
}
__name(studentInClassDivision, "studentInClassDivision");
var ROSTER_LINK = "roster:link:";
var ROSTER_STUDENT_LINKS = "roster:student_links:";
async function linksForStudent2(kv, studentId) {
  const ids = await getJson5(kv, `${ROSTER_STUDENT_LINKS}${studentId}`) ?? [];
  const out = [];
  for (const lid of ids) {
    const link = await getJson5(kv, `${ROSTER_LINK}${lid}`);
    if (link) out.push(link);
  }
  return out;
}
__name(linksForStudent2, "linksForStudent");
async function deliveryCounts(kv, classId, divisionId) {
  const students = await listStudentsInDivision(kv, divisionId);
  const inClass = students.filter((s) => studentInClassDivision(s, classId, divisionId));
  let delivered = 0;
  let skipped = 0;
  const seenContacts = /* @__PURE__ */ new Set();
  for (const student of inClass) {
    const links = await linksForStudent2(kv, student.id);
    for (const link of links) {
      if (link.status === "revoked") continue;
      if (seenContacts.has(link.linked_contact_id)) continue;
      seenContacts.add(link.linked_contact_id);
      if (student.frozen || link.status === "frozen") skipped += 1;
      else delivered += 1;
    }
  }
  return { delivered, skipped };
}
__name(deliveryCounts, "deliveryCounts");
function toAnnouncementSummary(row) {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    published_at: row.published_at,
    scope: row.scope,
    class_id: row.class_id,
    division_id: row.division_id,
    author_display_name: row.author_display_name
  };
}
__name(toAnnouncementSummary, "toAnnouncementSummary");
async function createTeacherAnnouncement(kv, input) {
  const teacher = await findTeacherByUserId(kv, input.userId);
  if (!teacher) return { ok: false, code: "NOT_TEACHER" };
  const assignment = await findClassTeacherForTeacher(kv, teacher.id);
  if (!assignment) return { ok: false, code: "NOT_CLASS_TEACHER" };
  const title = input.title.trim();
  const body = input.body.trim();
  if (!title || !body) return { ok: false, code: "UNPROCESSABLE" };
  if (title.length > TITLE_MAX || body.length > BODY_MAX2) {
    return { ok: false, code: "UNPROCESSABLE" };
  }
  const teacherRow = await getTeacher(kv, teacher.id);
  const published_at = (/* @__PURE__ */ new Date()).toISOString();
  const row = {
    id: `ann_${crypto.randomUUID().slice(0, 12)}`,
    author_user_id: input.userId,
    author_display_name: teacherRow?.display_name ?? teacher.display_name,
    scope: "class_division",
    class_id: assignment.class_id,
    division_id: assignment.division_id,
    title,
    body,
    published_at
  };
  await putJson5(kv, `${P4.item}${row.id}`, row);
  await appendClassAnnouncement(kv, row.class_id, row.division_id, row.id);
  const counts = await deliveryCounts(kv, row.class_id, row.division_id);
  return {
    ok: true,
    announcement: row,
    delivered_count: counts.delivered,
    skipped_count: counts.skipped
  };
}
__name(createTeacherAnnouncement, "createTeacherAnnouncement");
async function listTeacherAnnouncements(kv, userId) {
  const teacher = await findTeacherByUserId(kv, userId);
  if (!teacher) return { ok: false, code: "NOT_TEACHER" };
  const assignment = await findClassTeacherForTeacher(kv, teacher.id);
  if (!assignment) return { ok: false, code: "NOT_CLASS_TEACHER" };
  const ids = await getJson5(kv, classListKey(assignment.class_id, assignment.division_id)) ?? [];
  const data = [];
  for (const id2 of ids) {
    const row = await getJson5(kv, `${P4.item}${id2}`);
    if (row) data.push(row);
  }
  return {
    ok: true,
    class_id: assignment.class_id,
    division_id: assignment.division_id,
    data
  };
}
__name(listTeacherAnnouncements, "listTeacherAnnouncements");
async function listLinkedContactAnnouncements(kv, userId, activeStudentId) {
  if (!activeStudentId) return { ok: false, code: "NOT_SET" };
  const view = await linkedContactStudentView(kv, userId, activeStudentId);
  if (!view.ok) {
    if (view.code === "FROZEN") return { ok: false, code: "FROZEN" };
    if (view.code === "NOT_FOUND") return { ok: false, code: "NOT_FOUND" };
    return { ok: false, code: "NOT_LINKED" };
  }
  const student = await getStudent(kv, activeStudentId);
  if (!student) return { ok: false, code: "NOT_FOUND" };
  const ids = await getJson5(kv, classListKey(student.class_id, student.division_id)) ?? [];
  const data = [];
  for (const id2 of ids) {
    const row = await getJson5(kv, `${P4.item}${id2}`);
    if (row) data.push(row);
  }
  return {
    ok: true,
    student: {
      student_id: view.view.id,
      display_name: view.view.name,
      class_name: view.view.class_name,
      division_name: view.view.division_name
    },
    data
  };
}
__name(listLinkedContactAnnouncements, "listLinkedContactAnnouncements");

// src/modules/announcements/routes.ts
var FEATURE5 = "announcements";
function err5(code, message) {
  return { error: { code, message } };
}
__name(err5, "err");
async function postTeacherAnnouncementRoute(c) {
  const start = Date.now();
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err5("VALIDATION_ERROR", "Invalid JSON body"), 400);
  }
  const result = await createTeacherAnnouncement(c.env.KV, {
    userId: c.get("userId"),
    title: body.title ?? "",
    body: body.body ?? ""
  });
  if (!result.ok) {
    if (result.code === "UNPROCESSABLE") {
      return c.json(err5("VALIDATION_ERROR", "Title and body are required"), 422);
    }
    if (result.code === "NOT_CLASS_TEACHER" || result.code === "NOT_TEACHER") {
      logAuthFailure(c, result.code, "announce create");
      await appendAuditEvent(c.env.KV, {
        actorUserId: c.get("userId"),
        action: "announce.create_denied",
        meta: { reason: result.code }
      });
      return c.json(err5("FORBIDDEN", "Not ClassTeacher for a class"), 403);
    }
    logFeatureError(c, FEATURE5, "create", result.code);
    return c.json(err5("FORBIDDEN", "Not authorized"), 403);
  }
  logFeatureSuccess(c, FEATURE5, "create", {
    announcement_id: result.announcement.id,
    delivered_count: result.delivered_count,
    duration_ms: Date.now() - start
  });
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get("userId"),
    action: "announce.create",
    meta: {
      announcement_id: result.announcement.id,
      class_id: result.announcement.class_id,
      division_id: result.announcement.division_id,
      delivered_count: String(result.delivered_count),
      skipped_count: String(result.skipped_count)
    }
  });
  return c.json(
    {
      announcement: toAnnouncementSummary(result.announcement),
      delivered_count: result.delivered_count,
      skipped_count: result.skipped_count
    },
    201
  );
}
__name(postTeacherAnnouncementRoute, "postTeacherAnnouncementRoute");
async function getTeacherAnnouncementsRoute(c) {
  const start = Date.now();
  const result = await listTeacherAnnouncements(c.env.KV, c.get("userId"));
  if (!result.ok) {
    logAuthFailure(c, result.code, "announce list_teacher");
    return c.json(err5("FORBIDDEN", "Not ClassTeacher for a class"), 403);
  }
  logFeatureSuccess(c, FEATURE5, "list_teacher", {
    count: result.data.length,
    duration_ms: Date.now() - start
  });
  return c.json({
    class_id: result.class_id,
    division_id: result.division_id,
    data: result.data.map(toAnnouncementSummary),
    next_cursor: null
  });
}
__name(getTeacherAnnouncementsRoute, "getTeacherAnnouncementsRoute");
async function getLinkedContactAnnouncementsRoute(c) {
  let activeStudentId = c.get("session").activeStudentId ?? null;
  if (!activeStudentId) {
    const lc = await findLinkedContactByUserId(c.env.KV, c.get("userId"));
    if (lc) {
      const selectable = await selectableStudentIdsForContact(c.env.KV, lc.id);
      if (selectable.length === 1) activeStudentId = selectable[0];
      else if (selectable.length === 0 && await hasLinkedStudentsForContact(c.env.KV, lc.id)) {
        return c.json(err5("FORBIDDEN", "Student access is frozen"), 403);
      }
    }
  }
  if (!activeStudentId) {
    return c.json(err5("NOT_FOUND", "Active child not set"), 404);
  }
  const result = await listLinkedContactAnnouncements(c.env.KV, c.get("userId"), activeStudentId);
  if (!result.ok) {
    if (result.code === "FROZEN") {
      logAuthFailure(c, "FROZEN", "announce list_parent");
      return c.json(err5("FORBIDDEN", "Student access is frozen"), 403);
    }
    if (result.code === "NOT_FOUND") return c.json(err5("NOT_FOUND", "Student not found"), 404);
    if (result.code === "NOT_SET") return c.json(err5("NOT_FOUND", "Active child not set"), 404);
    logFeatureError(c, FEATURE5, "list_parent", result.code);
    return c.json(err5("FORBIDDEN", "Not linked to this student"), 403);
  }
  logFeatureSuccess(c, FEATURE5, "list_parent", { count: result.data.length });
  return c.json({
    student: result.student,
    data: result.data.map(toAnnouncementSummary),
    next_cursor: null
  });
}
__name(getLinkedContactAnnouncementsRoute, "getLinkedContactAnnouncementsRoute");

// src/modules/marks/marks-store.ts
var P5 = {
  entry: "marks:entry:"
};
async function getJson6(kv, key) {
  const raw2 = await kv.get(key);
  return raw2 ? JSON.parse(raw2) : null;
}
__name(getJson6, "getJson");
async function putJson6(kv, key, value) {
  await kv.put(key, JSON.stringify(value));
}
__name(putJson6, "putJson");
function entryKey(assignmentId, studentId) {
  return `${P5.entry}${assignmentId}:${studentId}`;
}
__name(entryKey, "entryKey");
function isActiveAssignment2(row, onDate = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)) {
  if (row.ends_on != null && row.ends_on < onDate) return false;
  return true;
}
__name(isActiveAssignment2, "isActiveAssignment");
async function getTeachingAssignment(kv, assignmentId) {
  const rows = await listTeachingAssignments(kv);
  return rows.find((r) => r.id === assignmentId) ?? null;
}
__name(getTeachingAssignment, "getTeachingAssignment");
async function assignmentForTeacher(kv, userId, assignmentId) {
  const teacher = await findTeacherByUserId(kv, userId);
  if (!teacher) return { ok: false, code: "NOT_TEACHER" };
  const assignment = await getTeachingAssignment(kv, assignmentId);
  if (!assignment) return { ok: false, code: "NOT_FOUND" };
  if (!isActiveAssignment2(assignment)) return { ok: false, code: "NOT_ASSIGNED" };
  if (assignment.teacher_id !== teacher.id) return { ok: false, code: "NOT_ASSIGNED" };
  return { ok: true, teacherId: teacher.id, assignment };
}
__name(assignmentForTeacher, "assignmentForTeacher");
function studentInAssignment(student, assignment) {
  return student.class_id === assignment.class_id && student.division_id === assignment.division_id;
}
__name(studentInAssignment, "studentInAssignment");
async function upsertMarksEntry(kv, input) {
  const gate = await assignmentForTeacher(kv, input.userId, input.assignmentId);
  if (!gate.ok) {
    if (gate.code === "NOT_FOUND") return { ok: false, code: "NOT_FOUND" };
    return { ok: false, code: "NOT_ASSIGNED" };
  }
  const student = await getStudent(kv, input.studentId);
  if (!student || !studentInAssignment(student, gate.assignment)) {
    return { ok: false, code: "NOT_FOUND" };
  }
  if (input.score != null && (input.score < 0 || input.score > 100)) {
    return { ok: false, code: "VALIDATION" };
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const existing = await getJson6(kv, entryKey(input.assignmentId, input.studentId));
  const row = {
    student_id: input.studentId,
    assignment_id: input.assignmentId,
    score: input.score,
    feedback: input.feedback?.trim() || null,
    status: existing?.status === "published" ? "published" : "draft",
    published_at: existing?.published_at ?? null,
    updated_at: now
  };
  await putJson6(kv, entryKey(input.assignmentId, input.studentId), row);
  return { ok: true, entry: row };
}
__name(upsertMarksEntry, "upsertMarksEntry");
async function publishMarksAssignment(kv, userId, assignmentId) {
  const gate = await assignmentForTeacher(kv, userId, assignmentId);
  if (!gate.ok) {
    if (gate.code === "NOT_FOUND") return { ok: false, code: "NOT_FOUND" };
    return { ok: false, code: "NOT_ASSIGNED" };
  }
  const students = await listStudentsInDivision(kv, gate.assignment.division_id);
  const inClass = students.filter((s) => studentInAssignment(s, gate.assignment));
  let published_count = 0;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  for (const student of inClass) {
    const key = entryKey(assignmentId, student.id);
    const row = await getJson6(kv, key);
    if (!row || row.status === "published") continue;
    row.status = "published";
    row.published_at = now;
    row.updated_at = now;
    await putJson6(kv, key, row);
    published_count += 1;
  }
  if (published_count === 0) return { ok: false, code: "CONFLICT" };
  return {
    ok: true,
    published_count,
    notified_count: published_count,
    assignment_id: assignmentId
  };
}
__name(publishMarksAssignment, "publishMarksAssignment");
function subjectsForStudentClass(assignments, student) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const a of assignments) {
    if (!isActiveAssignment2(a)) continue;
    if (a.class_id !== student.class_id || a.division_id !== student.division_id) continue;
    if (seen.has(a.subject_id)) continue;
    seen.add(a.subject_id);
    out.push(a);
  }
  return out;
}
__name(subjectsForStudentClass, "subjectsForStudentClass");
async function listLinkedContactMarks(kv, userId, studentId) {
  const view = await linkedContactStudentView(kv, userId, studentId);
  if (!view.ok) return { ok: false, code: view.code === "FROZEN" ? "FROZEN" : view.code };
  const student = await getStudent(kv, studentId);
  if (!student) return { ok: false, code: "NOT_FOUND" };
  const assignments = subjectsForStudentClass(await listTeachingAssignments(kv), student);
  const subjects = [];
  for (const a of assignments) {
    const subject = await getSubject(kv, a.subject_id);
    const entry = await getJson6(kv, entryKey(a.id, studentId));
    if (entry?.status === "published") {
      subjects.push({
        subject_id: a.subject_id,
        subject_name: subject?.name ?? "Subject",
        status: "published",
        score: entry.score ?? void 0
      });
    } else {
      subjects.push({
        subject_id: a.subject_id,
        subject_name: subject?.name ?? "Subject",
        status: "not_published"
      });
    }
  }
  return {
    ok: true,
    student: {
      student_id: view.view.id,
      display_name: view.view.name,
      class_name: view.view.class_name,
      division_name: view.view.division_name
    },
    subjects
  };
}
__name(listLinkedContactMarks, "listLinkedContactMarks");
async function getLinkedContactMarkDetail(kv, userId, studentId, subjectId) {
  const view = await linkedContactStudentView(kv, userId, studentId);
  if (!view.ok) return { ok: false, code: view.code === "FROZEN" ? "FROZEN" : "FORBIDDEN" };
  const student = await getStudent(kv, studentId);
  if (!student) return { ok: false, code: "NOT_FOUND" };
  const assignments = (await listTeachingAssignments(kv)).filter(
    (a) => isActiveAssignment2(a) && a.subject_id === subjectId && a.class_id === student.class_id && a.division_id === student.division_id
  );
  if (assignments.length === 0) return { ok: false, code: "NOT_FOUND" };
  const assignment = assignments[0];
  const entry = await getJson6(kv, entryKey(assignment.id, studentId));
  if (!entry || entry.status !== "published" || !entry.published_at) {
    return { ok: false, code: "FORBIDDEN" };
  }
  const subject = await getSubject(kv, subjectId);
  return {
    ok: true,
    detail: {
      student: {
        student_id: view.view.id,
        display_name: view.view.name,
        class_name: view.view.class_name,
        division_name: view.view.division_name
      },
      subject_id: subjectId,
      subject_name: subject?.name ?? "Subject",
      score: entry.score,
      feedback: entry.feedback,
      status: "published",
      published_at: entry.published_at
    }
  };
}
__name(getLinkedContactMarkDetail, "getLinkedContactMarkDetail");
async function listTeacherMarksAssignments(kv, userId) {
  const teacher = await findTeacherByUserId(kv, userId);
  if (!teacher) return { ok: false, code: "NOT_TEACHER" };
  const rows = (await listTeachingAssignments(kv)).filter(
    (a) => a.teacher_id === teacher.id && isActiveAssignment2(a)
  );
  const data = [];
  for (const a of rows) {
    const subject = await getSubject(kv, a.subject_id);
    let draft_count = 0;
    let published_count = 0;
    const students = await listStudentsInDivision(kv, a.division_id);
    for (const s of students) {
      if (!studentInAssignment(s, a)) continue;
      const entry = await getJson6(kv, entryKey(a.id, s.id));
      if (!entry) continue;
      if (entry.status === "published") published_count += 1;
      else draft_count += 1;
    }
    data.push({
      assignment_id: a.id,
      class_id: a.class_id,
      division_id: a.division_id,
      subject_id: a.subject_id,
      subject_name: subject?.name ?? "Subject",
      draft_count,
      published_count
    });
  }
  return { ok: true, data };
}
__name(listTeacherMarksAssignments, "listTeacherMarksAssignments");

// src/modules/marks/routes.ts
var FEATURE6 = "marks";
function err6(code, message) {
  return { error: { code, message } };
}
__name(err6, "err");
async function resolveActiveStudentId(c) {
  let activeStudentId = c.get("session").activeStudentId ?? null;
  if (!activeStudentId) {
    const lc = await findLinkedContactByUserId(c.env.KV, c.get("userId"));
    if (lc) {
      const selectable = await selectableStudentIdsForContact(c.env.KV, lc.id);
      if (selectable.length === 1) activeStudentId = selectable[0];
      else if (selectable.length === 0 && await hasLinkedStudentsForContact(c.env.KV, lc.id)) {
        return { error: c.json(err6("FORBIDDEN", "Student access is frozen"), 403) };
      }
    }
  }
  if (!activeStudentId) {
    return { error: c.json(err6("NOT_FOUND", "Active child not set"), 404) };
  }
  return { activeStudentId };
}
__name(resolveActiveStudentId, "resolveActiveStudentId");
async function getTeacherMarksAssignmentsRoute(c) {
  const start = Date.now();
  const result = await listTeacherMarksAssignments(c.env.KV, c.get("userId"));
  if (!result.ok) {
    logAuthFailure(c, result.code, "marks list_assignments");
    return c.json(err6("FORBIDDEN", "Not a teacher"), 403);
  }
  logFeatureSuccess(c, FEATURE6, "list_assignments", {
    count: result.data.length,
    duration_ms: Date.now() - start
  });
  return c.json({ data: result.data });
}
__name(getTeacherMarksAssignmentsRoute, "getTeacherMarksAssignmentsRoute");
function param(c, name) {
  return c.req.param(name) ?? "";
}
__name(param, "param");
async function putTeacherMarksEntryRoute(c) {
  const start = Date.now();
  const assignmentId = param(c, "assignmentId");
  const studentId = param(c, "studentId");
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err6("VALIDATION_ERROR", "Invalid JSON body"), 400);
  }
  const result = await upsertMarksEntry(c.env.KV, {
    userId: c.get("userId"),
    assignmentId,
    studentId,
    score: body.score ?? null,
    feedback: body.feedback ?? null
  });
  if (!result.ok) {
    if (result.code === "VALIDATION") return c.json(err6("VALIDATION_ERROR", "Invalid score"), 422);
    if (result.code === "NOT_FOUND") return c.json(err6("NOT_FOUND", "Not found"), 404);
    logAuthFailure(c, result.code, "marks upsert");
    return c.json(err6("FORBIDDEN", "Not assigned to this class"), 403);
  }
  logFeatureSuccess(c, FEATURE6, "upsert", {
    assignment_id: assignmentId,
    student_id: studentId,
    duration_ms: Date.now() - start
  });
  return c.json(result.entry);
}
__name(putTeacherMarksEntryRoute, "putTeacherMarksEntryRoute");
async function postPublishMarksAssignmentRoute(c) {
  const start = Date.now();
  const assignmentId = param(c, "assignmentId");
  const result = await publishMarksAssignment(c.env.KV, c.get("userId"), assignmentId);
  if (!result.ok) {
    if (result.code === "NOT_FOUND") return c.json(err6("NOT_FOUND", "Assignment not found"), 404);
    if (result.code === "CONFLICT") {
      logFeatureError(c, FEATURE6, "publish", result.code, { assignment_id: assignmentId });
      return c.json(err6("CONFLICT", "No drafts to publish"), 409);
    }
    logAuthFailure(c, result.code, "marks publish");
    await appendAuditEvent(c.env.KV, {
      actorUserId: c.get("userId"),
      action: "marks.publish_denied",
      meta: { assignment_id: assignmentId, reason: result.code }
    });
    return c.json(err6("FORBIDDEN", "Not assigned"), 403);
  }
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get("userId"),
    action: "marks.publish",
    meta: {
      assignment_id: assignmentId,
      published_count: String(result.published_count)
    }
  });
  logFeatureSuccess(c, FEATURE6, "publish", {
    published_count: result.published_count,
    notified_count: result.notified_count,
    duration_ms: Date.now() - start
  });
  return c.json({
    assignment_id: result.assignment_id,
    published_count: result.published_count,
    notified_count: result.notified_count
  });
}
__name(postPublishMarksAssignmentRoute, "postPublishMarksAssignmentRoute");
async function getLinkedContactMarksRoute(c) {
  const start = Date.now();
  const resolved = await resolveActiveStudentId(c);
  if ("error" in resolved) return resolved.error;
  const result = await listLinkedContactMarks(c.env.KV, c.get("userId"), resolved.activeStudentId);
  if (!result.ok) {
    if (result.code === "FROZEN") {
      logAuthFailure(c, "FROZEN", "marks list_parent");
      return c.json(err6("FORBIDDEN", "Student access is frozen"), 403);
    }
    logFeatureError(c, FEATURE6, "list_parent", result.code);
    return c.json(err6("FORBIDDEN", "Not linked"), 403);
  }
  logFeatureSuccess(c, FEATURE6, "list_parent", {
    count: result.subjects.length,
    duration_ms: Date.now() - start
  });
  return c.json({ student: result.student, subjects: result.subjects });
}
__name(getLinkedContactMarksRoute, "getLinkedContactMarksRoute");
async function getLinkedContactMarkDetailRoute(c) {
  const start = Date.now();
  const resolved = await resolveActiveStudentId(c);
  if ("error" in resolved) return resolved.error;
  const subjectId = param(c, "subjectId");
  const result = await getLinkedContactMarkDetail(
    c.env.KV,
    c.get("userId"),
    resolved.activeStudentId,
    subjectId
  );
  if (!result.ok) {
    if (result.code === "FROZEN" || result.code === "FORBIDDEN") {
      logAuthFailure(c, result.code, "marks detail_parent");
      return c.json(err6("FORBIDDEN", "Marks not available"), 403);
    }
    if (result.code === "NOT_FOUND") return c.json(err6("NOT_FOUND", "Not found"), 404);
    logFeatureError(c, FEATURE6, "detail_parent", result.code);
    return c.json(err6("NOT_FOUND", "Not found"), 404);
  }
  logFeatureSuccess(c, FEATURE6, "detail_parent", {
    subject_id: subjectId,
    duration_ms: Date.now() - start
  });
  return c.json(result.detail);
}
__name(getLinkedContactMarkDetailRoute, "getLinkedContactMarkDetailRoute");

// src/index.ts
var app = new Hono2();
var started = false;
app.use("*", async (c, next) => {
  if (!started) {
    logStartup(String(c.env.ENVIRONMENT ?? "dev"));
    if (String(c.env.ENVIRONMENT ?? "dev") === "dev" && String(c.env.SEED_DEV_ROSTER ?? "") === "true") {
      try {
        await ensureSeedDevRoster(c.env.KV);
      } catch (err7) {
        console.error("seed dev roster failed", err7);
      }
    }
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
app.get("/v1/admin/roster/admins", ...adminRoster, listAdminsRoute);
app.post("/v1/admin/roster/admins", ...adminRoster, createAdminRoute);
app.post("/v1/admin/roster/admins/:adminId/deactivate", ...adminRoster, deactivateAdminRoute);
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
app.patch("/v1/admin/roster/subjects/:subjectId", ...adminRoster, updateSubjectRoute);
app.delete("/v1/admin/roster/subjects/:subjectId", ...adminRoster, deleteSubjectRoute);
app.get("/v1/admin/roster/class-teachers", ...adminRoster, listClassTeachersRoute);
app.post("/v1/admin/roster/class-teachers", ...adminRoster, createClassTeacherRoute);
app.get("/v1/admin/roster/teaching-assignments", ...adminRoster, listTeachingAssignmentsRoute);
app.post("/v1/admin/roster/teaching-assignments", ...adminRoster, createTeachingAssignmentRoute);
app.delete(
  "/v1/admin/roster/teaching-assignments/:assignmentId",
  ...adminRoster,
  deleteTeachingAssignmentRoute
);
app.get(
  "/v1/linked-contact/students/:studentId",
  sessionAuth,
  requireCapability("LinkedContact"),
  requireMode("LinkedContact"),
  getLinkedContactStudentRoute
);
var linkedContactParent = [
  sessionAuth,
  requireCapability("LinkedContact"),
  requireMode("LinkedContact")
];
app.get("/v1/linked-contact/children", ...linkedContactParent, listLinkedContactChildrenRoute);
app.put("/v1/me/active-child", ...linkedContactParent, putActiveChildRoute);
app.get("/v1/linked-contact/dashboard", ...linkedContactParent, getLinkedContactDashboardRoute);
app.get("/v1/linked-contact/attendance", ...linkedContactParent, getLinkedContactAttendanceRoute);
var teacherAttendance = [
  sessionAuth,
  requireCapability("Teacher"),
  requireMode("Teacher")
];
app.get("/v1/teacher/attendance", ...teacherAttendance, getTeacherAttendanceRoute);
app.put("/v1/teacher/attendance", ...teacherAttendance, putTeacherAttendanceRoute);
app.patch("/v1/teacher/attendance/:studentId", ...teacherAttendance, patchTeacherAttendanceRoute);
app.get("/v1/admin/attendance/students/:studentId", ...adminRoster, getAdminStudentAttendanceHistoryRoute);
app.get("/v1/admin/attendance/divisions/:divisionId", ...adminRoster, getAdminDivisionAttendanceRangeRoute);
app.get("/v1/admin/attendance", ...adminRoster, getAdminAttendanceRoute);
app.post("/v1/admin/attendance/override", ...adminRoster, postAdminAttendanceOverrideRoute);
var chatAuth = [
  sessionAuth,
  requireCapability("Teacher", "LinkedContact")
];
app.get("/v1/chat/threads", ...chatAuth, listChatThreadsRoute);
app.post("/v1/chat/threads", ...chatAuth, ensureChatThreadRoute);
app.get("/v1/chat/threads/:threadId", ...chatAuth, getChatThreadRoute);
app.get("/v1/chat/threads/:threadId/messages", ...chatAuth, listChatMessagesRoute);
app.post(
  "/v1/chat/threads/:threadId/messages",
  ...chatAuth,
  rateLimit({ windowSecs: 60, maxRequests: 30, keyPrefix: "rl:chat_send" }),
  sendChatMessageRoute
);
app.get("/v1/teacher/announcements", ...teacherAttendance, getTeacherAnnouncementsRoute);
app.post(
  "/v1/teacher/announcements",
  ...teacherAttendance,
  rateLimit({ windowSecs: 60, maxRequests: 10, keyPrefix: "rl:announce_create" }),
  postTeacherAnnouncementRoute
);
app.get(
  "/v1/linked-contact/announcements",
  ...linkedContactParent,
  getLinkedContactAnnouncementsRoute
);
app.get("/v1/teacher/marks/assignments", ...teacherAttendance, getTeacherMarksAssignmentsRoute);
app.put(
  "/v1/teacher/marks/assignments/:assignmentId/entries/:studentId",
  ...teacherAttendance,
  putTeacherMarksEntryRoute
);
app.post(
  "/v1/teacher/marks/assignments/:assignmentId/publish",
  ...teacherAttendance,
  postPublishMarksAssignmentRoute
);
app.get("/v1/linked-contact/marks", ...linkedContactParent, getLinkedContactMarksRoute);
app.get(
  "/v1/linked-contact/marks/:subjectId",
  ...linkedContactParent,
  getLinkedContactMarkDetailRoute
);
var index_default = app;
export {
  index_default as default
};
//# sourceMappingURL=index.js.map
