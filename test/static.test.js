'use strict'

/* eslint n/no-deprecated-api: "off" */

const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')
const url = require('node:url')
const http = require('node:http')
const { test } = require('node:test')
const Fastify = require('fastify')
const compress = require('@fastify/compress')
const concat = require('concat-stream')
const pino = require('pino')
const proxyquire = require('proxyquire')

const fastifyStatic = require('../')

const indexContent = fs
  .readFileSync('./test/static/index.html')
  .toString('utf8')
const index2Content = fs
  .readFileSync('./test/static2/index.html')
  .toString('utf8')
const foobarContent = fs
  .readFileSync('./test/static/foobar.html')
  .toString('utf8')
const deepContent = fs
  .readFileSync('./test/static/deep/path/for/test/purpose/foo.html')
  .toString('utf8')
const innerIndex = fs
  .readFileSync('./test/static/deep/path/for/test/index.html')
  .toString('utf8')
const allThreeBr = fs.readFileSync(
  './test/static-pre-compressed/all-three.html.br'
)
const allThreeGzip = fs.readFileSync(
  './test/static-pre-compressed/all-three.html.gz'
)
const allThreeDeflate = fs.readFileSync(
  './test/static-pre-compressed/all-three.html.deflate'
)
const gzipOnly = fs.readFileSync(
  './test/static-pre-compressed/gzip-only.html.gz'
)
const gzipOnlyUncompressed = fs
  .readFileSync('./test/static-pre-compressed/gzip-only.html')
  .toString('utf8')
const indexBr = fs.readFileSync(
  './test/static-pre-compressed/index.html.br'
)
const dirIndexBr = fs.readFileSync(
  './test/static-pre-compressed/dir/index.html.br'
)
const dirIndexGz = fs.readFileSync(
  './test/static-pre-compressed/dir-gz/index.html.gz'
)
const uncompressedStatic = fs
  .readFileSync('./test/static-pre-compressed/uncompressed.html')
  .toString('utf8')
const fooContent = fs.readFileSync('./test/static/foo.html').toString('utf8')
const barContent = fs.readFileSync('./test/static2/bar.html').toString('utf8')
const jsonHiddenContent = fs.readFileSync('./test/static-hidden/.hidden/sample.json').toString('utf8')

const GENERIC_RESPONSE_CHECK_COUNT = 5
function genericResponseChecks (t, response) {
  t.assert.ok(/text\/(html|css)/.test(response.headers.get?.('content-type') ?? response.headers['content-type']))
  t.assert.ok(response.headers.get?.('etag') ?? response.headers.etag)
  t.assert.ok(response.headers.get?.('last-modified') ?? response.headers['last-modified'])
  t.assert.ok(response.headers.get?.('date') ?? response.headers.date)
  t.assert.ok(response.headers.get?.('cache-control') ?? response.headers['cache-control'])
}

const GENERIC_ERROR_RESPONSE_CHECK_COUNT = 2
function genericErrorResponseChecks (t, response) {
  t.assert.deepStrictEqual(response.headers.get?.('content-type') ?? response.headers['content-type'], 'application/json; charset=utf-8')
  t.assert.ok(response.headers.get?.('date') ?? response.headers.date)
}

function rawGet (port, requestPath) {
  return rawRequest(`http://localhost:${port}`, requestPath)
}

function rawRequest (baseUrl, route) {
  const base = new URL(baseUrl)
  const hostname = base.hostname.startsWith('[')
    ? base.hostname.slice(1, -1)
    : base.hostname

  return new Promise((resolve, reject) => {
    const request = http.request({
      hostname,
      port: base.port,
      path: route,
      method: 'GET'
    }, (response) => {
      let body = ''
      response.setEncoding('utf8')
      response.on('data', chunk => { body += chunk })
      response.on('end', () => {
        resolve({
          statusCode: response.statusCode,
          headers: response.headers,
          body
        })
      })
    })

    request.on('error', reject)
    request.end()
  })
}

if (typeof Promise.withResolvers === 'undefined') {
  Promise.withResolvers = function () {
    let promiseResolve, promiseReject
    const promise = new Promise((resolve, reject) => {
      promiseResolve = resolve
      promiseReject = reject
    })
    return { promise, resolve: promiseResolve, reject: promiseReject }
  }
}

test('register /static prefixAvoidTrailingSlash', async t => {
  t.plan(11)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static',
    prefixAvoidTrailingSlash: true
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/static/index.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html')

    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)

    genericResponseChecks(t, response)
  })

  await t.test('/static/index.css', async (t) => {
    t.plan(2 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.css')

    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    genericResponseChecks(t, response)
  })

  await t.test('/static/', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/static', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/static/deep/path/for/test/purpose/foo.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/deep/path/for/test/purpose/foo.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), deepContent)
    genericResponseChecks(t, response)
  })

  await t.test('/static/deep/path/for/test/', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/deep/path/for/test/')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), innerIndex)
    genericResponseChecks(t, response)
  })

  await t.test('/static/this/path/for/test', async (t) => {
    t.plan(2 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/this/path/for/test')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    genericErrorResponseChecks(t, response)
  })

  await t.test('/static/this/path/doesnt/exist.html', async (t) => {
    t.plan(2 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/this/path/doesnt/exist.html')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    genericErrorResponseChecks(t, response)
  })

  await t.test('/static/../index.js', async (t) => {
    t.plan(2 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/../index.js')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    genericErrorResponseChecks(t, response)
  })

  await t.test('file not exposed outside of the plugin', async (t) => {
    t.plan(2)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/foobar.html')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
  })

  await t.test('file retrieve with HEAD method', async t => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html', {
      method: 'HEAD'
    })

    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), '')
    genericResponseChecks(t, response)
  })
})

test('register /static', async (t) => {
  t.plan(10)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static'
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/static/index.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/static/index.css', async (t) => {
    t.plan(2 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.css')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    genericResponseChecks(t, response)
  })

  await t.test('/static/', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/static', async (t) => {
    t.plan(2)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
  })

  await t.test('/static/deep/path/for/test/purpose/foo.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/deep/path/for/test/purpose/foo.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), deepContent)
    genericResponseChecks(t, response)
  })

  await t.test('/static/deep/path/for/test/', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/deep/path/for/test/')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), innerIndex)
    genericResponseChecks(t, response)
  })

  await t.test('/static/this/path/for/test', async (t) => {
    t.plan(2 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/this/path/for/test')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    genericErrorResponseChecks(t, response)
  })

  await t.test('/static/this/path/doesnt/exist.html', async (t) => {
    t.plan(2 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/this/path/doesnt/exist.html')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    genericErrorResponseChecks(t, response)
  })

  await t.test('/static/../index.js', async (t) => {
    t.plan(2 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/../index.js', {
      redirect: 'error'
    })
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    genericErrorResponseChecks(t, response)
  })

  await t.test('file not exposed outside of the plugin', async (t) => {
    t.plan(2)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/foobar.html')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
  })
})

test('register /static/', async t => {
  t.plan(11)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static/'
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/static/index.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/static/index.html', async t => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html', {
      method: 'HEAD'
    })
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), '')
    genericResponseChecks(t, response)
  })

  await t.test('/static/index.css', async (t) => {
    t.plan(2 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.css')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    genericResponseChecks(t, response)
  })

  await t.test('/static/', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/static', async (t) => {
    t.plan(2)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
  })

  await t.test('/static/deep/path/for/test/purpose/foo.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/deep/path/for/test/purpose/foo.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), deepContent)
    genericResponseChecks(t, response)
  })

  await t.test('/static/deep/path/for/test/', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/deep/path/for/test/')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), innerIndex)
    genericResponseChecks(t, response)
  })

  await t.test('/static/this/path/for/test', async (t) => {
    t.plan(2 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/this/path/for/test')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    genericErrorResponseChecks(t, response)
  })

  await t.test('/static/this/path/doesnt/exist.html', async (t) => {
    t.plan(2 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/this/path/doesnt/exist.html')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    genericErrorResponseChecks(t, response)
  })

  await t.test('/static/../index.js', async (t) => {
    t.plan(2 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/../index.js')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    genericErrorResponseChecks(t, response)
  })

  await t.test('304', async t => {
    t.plan(5 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)

    const response2 = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html', {
      headers: {
        'if-none-match': response.headers.get('etag')
      },
      cache: 'no-cache'
    })
    t.assert.ok(!response2.ok)
    t.assert.deepStrictEqual(response2.status, 304)
  })
})

test('register /static and /static2', async (t) => {
  t.plan(4)

  const pluginOptions = {
    root: [path.join(__dirname, '/static'), path.join(__dirname, '/static2')],
    prefix: '/static'
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  fastify.get('/foo', (_req, rep) => {
    rep.sendFile('foo.html')
  })

  fastify.get('/bar', (_req, rep) => {
    rep.sendFile('bar.html')
  })

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/static/index.html', async (t) => {
    t.plan(4 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    const responseText = await response.text()
    t.assert.deepStrictEqual(responseText, indexContent)
    t.assert.notDeepStrictEqual(responseText, index2Content)
    genericResponseChecks(t, response)
  })

  await t.test('/static/bar.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/bar.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), barContent)
    genericResponseChecks(t, response)
  })

  await t.test('sendFile foo.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/foo')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), fooContent)
    genericResponseChecks(t, response)
  })

  await t.test('sendFile bar.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/bar')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), barContent)
    genericResponseChecks(t, response)
  })
})

test('register /static with constraints', async (t) => {
  t.plan(2)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static',
    constraints: {
      version: '1.2.0'
    }
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  await t.test('example.com/static/index.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html', {
      headers: {
        'accept-version': '1.x'
      }
    })
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('not-example.com/static/index.html', async (t) => {
    t.plan(2 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html', {
      headers: {
        'accept-version': '2.x'
      }
    })
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    genericErrorResponseChecks(t, response)
  })
})

test('payload.path is set', async (t) => {
  t.plan(2)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static/'
  }
  const fastify = Fastify()
  let gotFilename
  fastify.register(fastifyStatic, pluginOptions)
  fastify.addHook('onSend', function (_req, _reply, payload, next) {
    gotFilename = payload.path
    next()
  })

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/static/index.html', async (t) => {
    t.plan(5 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    t.assert.deepStrictEqual(typeof gotFilename, 'string')
    t.assert.deepStrictEqual(gotFilename, path.join(pluginOptions.root, 'index.html'))
    genericResponseChecks(t, response)
  })

  await t.test('/static/this/path/doesnt/exist.html', async (t) => {
    t.plan(3 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/this/path/doesnt/exist.html')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    t.assert.deepStrictEqual(typeof gotFilename, 'undefined')
    genericErrorResponseChecks(t, response)
  })
})

test('error responses can be customized with fastify.setErrorHandler()', async t => {
  t.plan(1)

  const pluginOptions = {
    root: path.join(__dirname, '/static')
  }
  const fastify = Fastify()

  fastify.setErrorHandler(function errorHandler (err, _request, reply) {
    reply.code(403).type('text/plain').send(`${err.statusCode} Custom error message`)
  })

  fastify.get('/index.js', (_, reply) => {
    return reply.type('text/html').sendFile('foo.js')
  })

  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/../index.js', async t => {
    t.plan(4)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/index.js')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 403)
    t.assert.deepStrictEqual(response.headers.get('content-type'), 'text/plain')
    t.assert.deepStrictEqual(await response.text(), '500 Custom error message')
  })
})

test('not found responses can be customized with fastify.setNotFoundHandler()', async t => {
  t.plan(1)

  const pluginOptions = {
    root: path.join(__dirname, '/static')
  }
  const fastify = Fastify()

  fastify.setNotFoundHandler(function notFoundHandler (request, reply) {
    reply.code(404).type('text/plain').send(request.raw.url + ' Not Found')
  })

  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/path/does/not/exist.html', async t => {
    t.plan(4)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/path/does/not/exist.html')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    t.assert.deepStrictEqual(response.headers.get('content-type'), 'text/plain')
    t.assert.deepStrictEqual(await response.text(), '/path/does/not/exist.html Not Found')
  })
})

test('setNotFoundHandler() can sendFile for a directory without an index file', async t => {
  t.plan(3)

  const fastify = Fastify()

  fastify.register(fastifyStatic, {
    root: path.join(__dirname, '/static')
  })

  fastify.setNotFoundHandler(function notFoundHandler (request, reply) {
    return reply.sendFile('index.html')
  })

  t.after(() => fastify.close())

  const response = await fastify.inject({ method: 'GET', url: '/deep' })
  t.assert.deepStrictEqual(response.statusCode, 200)
  t.assert.deepStrictEqual(response.headers['content-type'], 'text/html; charset=utf-8')
  t.assert.deepStrictEqual(response.body, indexContent)
})

test('fastify.setNotFoundHandler() is called for dotfiles when send is configured to ignore dotfiles', async t => {
  t.plan(1)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    send: {
      dotfiles: 'ignore'
    }
  }
  const fastify = Fastify()

  fastify.setNotFoundHandler(function notFoundHandler (request, reply) {
    reply.code(404).type('text/plain').send(request.raw.url + ' Not Found')
  })

  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  // Requesting files with a leading dot doesn't follow the same code path as
  // other 404 errors
  await t.test('/path/does/not/.exist.html', async t => {
    t.plan(4)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/path/does/not/.exist.html')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    t.assert.deepStrictEqual(response.headers.get('content-type'), 'text/plain')
    t.assert.deepStrictEqual(await response.text(), '/path/does/not/.exist.html Not Found')
  })
})

test('serving disabled', async (t) => {
  t.plan(2)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static/',
    serve: false
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  fastify.get('/foo/bar', (_request, reply) => {
    reply.sendFile('index.html')
  })

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/static/index.html not found', async (t) => {
    t.plan(2)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
  })

  await t.test('/static/index.html via sendFile found', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/foo/bar')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })
})

test('serving disabled without root', async (t) => {
  t.plan(2)

  const pluginOptions = {
    prefix: '/static/',
    serve: false
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  fastify.get('/foo/bar/r', (_request, reply) => {
    reply.sendFile('index.html')
  })

  fastify.get('/foo/bar/a', (_request, reply) => {
    reply.sendFile(path.join(__dirname, pluginOptions.prefix, 'index.html'))
  })

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/static/index.html via sendFile not found', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/foo/bar/a')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/static/index.html via sendFile with relative path not found', async (t) => {
    t.plan(2)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/foo/bar/r')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
  })
})

test('sendFile', async (t) => {
  t.plan(4)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static'
  }
  const fastify = Fastify()
  const maxAge = Math.round(Math.random() * 10) * 10000
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  fastify.get('/foo/bar', function (_req, reply) {
    reply.sendFile('/index.html')
  })

  fastify.get('/root/path/override/test', (_request, reply) => {
    reply.sendFile(
      '/foo.html',
      path.join(__dirname, 'static', 'deep', 'path', 'for', 'test', 'purpose')
    )
  })

  fastify.get('/foo/bar/options/override/test', function (_req, reply) {
    reply.sendFile('/index.html', { maxAge })
  })

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  await t.test('reply.sendFile()', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)
    const response = await fetch('http://localhost:' + fastify.server.address().port + '/foo/bar')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('reply.sendFile() with rootPath', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/root/path/override/test')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), deepContent)
    genericResponseChecks(t, response)
  })

  await t.test('reply.sendFile() again without root path', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/foo/bar')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('reply.sendFile() with options', async (t) => {
    t.plan(4 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/foo/bar/options/override/test')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    t.assert.deepStrictEqual(response.headers.get('cache-control'), `public, max-age=${maxAge / 1000}`)
    genericResponseChecks(t, response)
  })
})

test('sendFile with multiple roots', async (t) => {
  t.plan(4)

  const pluginOptions = {
    root: [path.join(__dirname, '/static'), path.join(__dirname, '/static2')],
    prefix: '/static'
  }
  const fastify = Fastify()
  const maxAge = Math.round(Math.random() * 10) * 10000
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  fastify.get('/foo', function (_req, rep) {
    rep.sendFile('foo.html')
  })

  fastify.get('/foo-with-options', function (_req, rep) {
    rep.sendFile('foo.html', { maxAge })
  })

  fastify.get('/bar', function (_req, rep) {
    rep.sendFile('bar.html')
  })

  fastify.get('/bar-with-options', function (_req, rep) {
    rep.sendFile('bar.html', { maxAge })
  })

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  await t.test('reply.sendFile() first root', async (t) => {
    t.plan(4 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/foo')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), fooContent)
    t.assert.deepStrictEqual(response.headers.get('cache-control'), 'public, max-age=0')
    genericResponseChecks(t, response)
  })

  await t.test('reply.sendFile() first root with options', async (t) => {
    t.plan(4 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/foo-with-options')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), fooContent)
    t.assert.deepStrictEqual(response.headers.get('cache-control'), `public, max-age=${maxAge / 1000}`)
    genericResponseChecks(t, response)
  })

  await t.test('reply.sendFile() second root', async (t) => {
    t.plan(4 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/bar')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), barContent)
    t.assert.deepStrictEqual(response.headers.get('cache-control'), 'public, max-age=0')
    genericResponseChecks(t, response)
  })

  await t.test('reply.sendFile() second root with options', async (t) => {
    t.plan(4 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/bar-with-options')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), barContent)
    t.assert.deepStrictEqual(response.headers.get('cache-control'), `public, max-age=${maxAge / 1000}`)
    genericResponseChecks(t, response)
  })
})

test('sendFile disabled', async (t) => {
  t.plan(1)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static',
    decorateReply: false
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  fastify.get('/foo/bar', function (_req, reply) {
    if (reply.sendFile === undefined) {
      reply.send('pass')
    } else {
      reply.send('fail')
    }
  })

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('reply.sendFile undefined', async (t) => {
    t.plan(3)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/foo/bar')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), 'pass')
  })
})

test('allowedPath option - pathname', async (t) => {
  t.plan(2)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    allowedPath: (pathName) => pathName !== '/foobar.html'
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  await t.test('/foobar.html not found', async (t) => {
    t.plan(2 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/foobar.html')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    genericErrorResponseChecks(t, response)
  })

  await t.test('/index.css found', async (t) => {
    t.plan(2)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/index.css')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
  })
})

test('allowedPath option - pathname is normalized before filtering', async (t) => {
  t.plan(4)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    allowedPath: (pathName) => pathName !== '/foobar.html'
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  const address = await fastify.listen({ port: 0 })
  fastify.server.unref()

  await t.test('/foobar.html not found', async (t) => {
    t.plan(1 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await rawRequest(address, '/foobar.html')
    t.assert.deepStrictEqual(response.statusCode, 404)
    genericErrorResponseChecks(t, response)
  })

  await t.test('//foobar.html forbidden (non-canonical path)', async (t) => {
    t.plan(2 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await rawRequest(address, '//foobar.html')
    t.assert.deepStrictEqual(response.statusCode, 403)
    t.assert.deepStrictEqual(JSON.parse(response.body).code, 'FST_STATIC_FORBIDDEN_PATH')
    genericErrorResponseChecks(t, response)
  })

  await t.test('/./foobar.html forbidden (non-canonical path)', async (t) => {
    t.plan(1 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await rawRequest(address, '/./foobar.html')
    t.assert.deepStrictEqual(response.statusCode, 403)
    genericErrorResponseChecks(t, response)
  })

  await t.test('/index.css found', async (t) => {
    t.plan(2)

    const response = await rawRequest(address, '/index.css')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.ok(/text\/css/.test(response.headers['content-type']))
  })
})

test('allowedPath option - request subtree checks use normalized pathname', async (t) => {
  t.plan(3)

  const pluginOptions = {
    root: path.join(__dirname, '/static-allowed-path'),
    allowedPath: (pathName, _root, request) => {
      if (request.headers['x-admin'] === '1') {
        return true
      }

      return pathName.startsWith('/public/')
    }
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  const address = await fastify.listen({ port: 0 })
  fastify.server.unref()

  await t.test('/public/index.html found', async (t) => {
    t.plan(2)

    const response = await rawRequest(address, '/public/index.html')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.body, 'public\n')
  })

  await t.test('/private/secret.txt not found', async (t) => {
    t.plan(1 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await rawRequest(address, '/private/secret.txt')
    t.assert.deepStrictEqual(response.statusCode, 404)
    genericErrorResponseChecks(t, response)
  })

  await t.test('/public/../private/secret.txt forbidden', async (t) => {
    t.plan(1 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await rawRequest(address, '/public/../private/secret.txt')
    t.assert.deepStrictEqual(response.statusCode, 403)
    genericErrorResponseChecks(t, response)
  })
})

test('allowedPath option - final index and extension paths use the selecting root', async (t) => {
  const firstRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fastify-static-first-'))
  const secondRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fastify-static-second-'))
  t.after(() => fs.rmSync(firstRoot, { recursive: true, force: true }))
  t.after(() => fs.rmSync(secondRoot, { recursive: true, force: true }))

  fs.mkdirSync(path.join(secondRoot, 'allowed'))
  fs.mkdirSync(path.join(secondRoot, 'denied'))
  fs.writeFileSync(path.join(secondRoot, 'allowed', 'index.alt'), 'allowed index')
  fs.writeFileSync(path.join(secondRoot, 'denied', 'index.alt'), 'denied index')
  fs.writeFileSync(path.join(secondRoot, 'extension-allowed.two'), 'allowed extension')
  fs.writeFileSync(path.join(secondRoot, 'extension-denied.two'), 'denied extension')
  fs.writeFileSync(path.join(secondRoot, 'direct.txt'), 'direct')

  let calls = []
  const fastify = Fastify()
  fastify.register(fastifyStatic, {
    root: [firstRoot, secondRoot],
    index: ['missing.html', 'index.alt'],
    extensions: ['one', 'two'],
    redirect: true,
    allowedPath (pathname, root, request) {
      calls.push([pathname, root, request.method])
      return pathname !== '/direct.txt' &&
        pathname !== '/denied/index.alt' &&
        pathname !== '/extension-denied.two'
    }
  })
  t.after(() => fastify.close())

  let response = await fastify.inject('/direct.txt')
  t.assert.strictEqual(response.statusCode, 404)
  t.assert.deepStrictEqual(calls, [['/direct.txt', firstRoot, 'GET']])

  calls = []
  response = await fastify.inject('/denied/')
  t.assert.strictEqual(response.statusCode, 404)
  t.assert.deepStrictEqual(calls, [
    ['/denied/', firstRoot, 'GET'],
    ['/denied/', secondRoot, 'GET'],
    ['/denied/index.alt', secondRoot, 'GET']
  ])

  calls = []
  response = await fastify.inject('/extension-denied')
  t.assert.strictEqual(response.statusCode, 404)
  t.assert.deepStrictEqual(calls, [
    ['/extension-denied', firstRoot, 'GET'],
    ['/extension-denied', secondRoot, 'GET'],
    ['/extension-denied.two', secondRoot, 'GET']
  ])

  calls = []
  response = await fastify.inject('/allowed/')
  t.assert.strictEqual(response.statusCode, 200)
  t.assert.strictEqual(response.body, 'allowed index')
  t.assert.deepStrictEqual(calls, [
    ['/allowed/', firstRoot, 'GET'],
    ['/allowed/', secondRoot, 'GET'],
    ['/allowed/index.alt', secondRoot, 'GET']
  ])

  calls = []
  response = await fastify.inject({ method: 'HEAD', url: '/extension-allowed' })
  t.assert.strictEqual(response.statusCode, 200)
  t.assert.strictEqual(response.body, '')
  t.assert.deepStrictEqual(calls, [
    ['/extension-allowed', firstRoot, 'HEAD'],
    ['/extension-allowed', secondRoot, 'HEAD'],
    ['/extension-allowed.two', secondRoot, 'HEAD']
  ])

  calls = []
  response = await fastify.inject('/allowed')
  t.assert.strictEqual(response.statusCode, 301)
  t.assert.strictEqual(response.headers.location, '/allowed/')
  t.assert.deepStrictEqual(calls, [
    ['/allowed', firstRoot, 'GET'],
    ['/allowed', secondRoot, 'GET']
  ])
})

test('allowedPath option - default index is authorized after directory recursion', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fastify-static-default-index-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  fs.mkdirSync(path.join(root, 'dir'))
  fs.writeFileSync(path.join(root, 'dir', 'index.html'), 'denied index')

  let calls = []
  const fastify = Fastify()
  fastify.register(fastifyStatic, {
    root,
    allowedPath (pathname, selectedRoot, request) {
      calls.push([pathname, selectedRoot, request.method])
      return pathname !== '/dir/index.html'
    }
  })
  t.after(() => fastify.close())

  for (const method of ['GET', 'HEAD']) {
    for (const url of ['/dir/', '/dir']) {
      calls = []
      const response = await fastify.inject({ method, url })
      t.assert.strictEqual(response.statusCode, 404)

      const expectedPaths = url.endsWith('/')
        ? ['/dir/', '/dir/index.html']
        : ['/dir', '/dir/', '/dir/index.html']
      t.assert.deepStrictEqual(calls, expectedPaths.map(pathname => [pathname, root, method]))
    }
  }
})

test('allowedPath option - wildcard false authorizes final index paths', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fastify-static-routes-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  fs.mkdirSync(path.join(root, 'blocked'))
  fs.writeFileSync(path.join(root, 'blocked', 'index.custom'), 'blocked')

  const calls = []
  const fastify = Fastify()
  fastify.register(fastifyStatic, {
    root,
    wildcard: false,
    index: ['missing.html', 'index.custom'],
    allowedPath (pathname, selectedRoot) {
      calls.push([pathname, selectedRoot])
      return pathname !== '/blocked/index.custom'
    }
  })
  t.after(() => fastify.close())

  const response = await fastify.inject('/blocked/')
  const normalizedRoot = root.split(path.win32.sep).join(path.posix.sep) + '/'
  t.assert.strictEqual(response.statusCode, 404)
  t.assert.deepStrictEqual(calls, [
    ['/blocked/', normalizedRoot],
    ['/blocked/index.custom', normalizedRoot]
  ])
})

test('allowedPath option - sendFile and download authorize relative aliases', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fastify-static-helpers-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  fs.writeFileSync(path.join(root, 'send.html'), 'send')
  fs.writeFileSync(path.join(root, 'download.html'), 'download')

  const calls = []
  const fastify = Fastify()
  fastify.register(fastifyStatic, {
    serve: false,
    root,
    allowedPath (pathname, selectedRoot) {
      calls.push([pathname, selectedRoot])
      return !pathname.endsWith('download.html')
    }
  })
  fastify.get('/send', (_request, reply) => reply.sendFile('send', { extensions: ['html'] }))
  fastify.get('/download', (_request, reply) => reply.download('download', { extensions: ['html'] }))
  t.after(() => fastify.close())

  let response = await fastify.inject('/send')
  t.assert.strictEqual(response.statusCode, 200)
  t.assert.strictEqual(response.body, 'send')
  t.assert.deepStrictEqual(calls, [
    ['send', root],
    ['send.html', root]
  ])

  calls.length = 0
  response = await fastify.inject('/download')
  t.assert.strictEqual(response.statusCode, 404)
  t.assert.deepStrictEqual(calls, [
    ['download', root],
    ['download.html', root]
  ])
})

test('allowedPath option - preserves and awaits per-call onFile after final authorization', { timeout: 5000 }, async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fastify-static-on-file-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  fs.writeFileSync(path.join(root, 'allowed.html'), 'allowed')
  fs.writeFileSync(path.join(root, 'denied.html'), 'denied')

  let events = []
  let selectedStat
  const onFileStarted = Promise.withResolvers()
  const onFileGate = Promise.withResolvers()
  const fastify = Fastify()
  fastify.register(fastifyStatic, {
    serve: false,
    root,
    allowedPath (pathname) {
      events.push(['allowedPath', pathname])
      return pathname !== 'denied.html'
    }
  })
  fastify.get('/allowed', (_request, reply) => reply.sendFile('allowed', {
    extensions: ['html'],
    async onFile (selectedPath, stat) {
      events.push(['onFile:start', selectedPath])
      onFileStarted.resolve()
      await onFileGate.promise
      selectedStat = stat
      events.push(['onFile:end', selectedPath])
    }
  }))
  fastify.get('/denied', (_request, reply) => reply.sendFile('denied', {
    extensions: ['html'],
    onFile (selectedPath) {
      events.push(['onFile', selectedPath])
    }
  }))
  t.after(() => fastify.close())

  const selectedPath = path.join(root, 'allowed.html')
  let responseSettled = false
  const pendingResponse = fastify.inject('/allowed')
  pendingResponse.then(
    () => { responseSettled = true },
    () => { responseSettled = true }
  )
  try {
    await onFileStarted.promise
    await Promise.resolve()
    t.assert.strictEqual(responseSettled, false)
    t.assert.deepStrictEqual(events, [
      ['allowedPath', 'allowed'],
      ['allowedPath', 'allowed.html'],
      ['onFile:start', selectedPath]
    ])
  } finally {
    onFileGate.resolve()
  }

  let response = await pendingResponse
  t.assert.strictEqual(response.statusCode, 200)
  t.assert.strictEqual(response.body, 'allowed')
  t.assert.ok(selectedStat.isFile())
  t.assert.deepStrictEqual(events, [
    ['allowedPath', 'allowed'],
    ['allowedPath', 'allowed.html'],
    ['onFile:start', selectedPath],
    ['onFile:end', selectedPath]
  ])

  events = []
  response = await fastify.inject('/denied')
  t.assert.strictEqual(response.statusCode, 404)
  t.assert.deepStrictEqual(events, [
    ['allowedPath', 'denied'],
    ['allowedPath', 'denied.html']
  ])
})

test('allowedPath option - registration onFile and per-call overrides run after final authorization', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fastify-static-on-file-success-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  fs.writeFileSync(path.join(root, 'registration.html'), 'registration')
  fs.writeFileSync(path.join(root, 'override.html'), 'override')

  let events = []
  const fastify = Fastify()
  fastify.register(fastifyStatic, {
    serve: false,
    root,
    allowedPath (pathname) {
      events.push(['allowedPath', pathname])
      return true
    },
    onFile (selectedPath) {
      events.push(['registration onFile', selectedPath])
    }
  })
  fastify.get('/registration', (_request, reply) => {
    return reply.sendFile('registration', { extensions: ['html'] })
  })
  fastify.get('/override', (_request, reply) => {
    return reply.sendFile('override', {
      extensions: ['html'],
      onFile (selectedPath) {
        events.push(['per-call onFile', selectedPath])
      }
    })
  })
  t.after(() => fastify.close())

  let response = await fastify.inject('/registration')
  t.assert.strictEqual(response.statusCode, 200)
  t.assert.strictEqual(response.body, 'registration')
  t.assert.deepStrictEqual(events, [
    ['allowedPath', 'registration'],
    ['allowedPath', 'registration.html'],
    ['registration onFile', path.join(root, 'registration.html')]
  ])

  events = []
  response = await fastify.inject('/override')
  t.assert.strictEqual(response.statusCode, 200)
  t.assert.strictEqual(response.body, 'override')
  t.assert.deepStrictEqual(events, [
    ['allowedPath', 'override'],
    ['allowedPath', 'override.html'],
    ['per-call onFile', path.join(root, 'override.html')]
  ])
})

test('allowedPath option - sends per-call onFile errors through Fastify', { timeout: 5000 }, async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fastify-static-on-file-error-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  fs.writeFileSync(path.join(root, 'file.html'), 'file')

  const cases = [
    { route: '/send-file-thrown', helper: 'sendFile', async: false, statusCode: 551 },
    { route: '/send-file-rejected', helper: 'sendFile', async: true, statusCode: 552 },
    { route: '/download-thrown', helper: 'download', async: false, statusCode: 553 },
    { route: '/download-rejected', helper: 'download', async: true, statusCode: 554 }
  ].map(testCase => ({
    ...testCase,
    error: new Error(`${testCase.helper} ${testCase.async ? 'rejected' : 'thrown'}`),
    body: `${testCase.helper} error handled`
  }))
  const casesByRoute = new Map(cases.map(testCase => [testCase.route, testCase]))

  const fastify = Fastify()
  fastify.setErrorHandler((error, request, reply) => {
    const testCase = casesByRoute.get(request.url)
    t.assert.strictEqual(error, testCase.error)
    reply.code(testCase.statusCode).send(testCase.body)
  })
  fastify.register(fastifyStatic, {
    serve: false,
    root,
    allowedPath () {
      return true
    }
  })

  for (const testCase of cases) {
    fastify.get(testCase.route, (_request, reply) => {
      const onFile = testCase.async
        ? () => Promise.reject(testCase.error)
        : () => { throw testCase.error }
      return reply[testCase.helper]('file.html', { onFile })
    })
  }
  t.after(() => fastify.close())

  for (const testCase of cases) {
    const response = await fastify.inject(testCase.route)
    t.assert.strictEqual(response.statusCode, testCase.statusCode)
    t.assert.strictEqual(response.body, testCase.body)
  }
})

test('registration onFile errors from wildcard routes use the Fastify error pipeline', { timeout: 5000 }, async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fastify-static-wildcard-on-file-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  fs.writeFileSync(path.join(root, 'file.html'), 'file')

  const callbackError = new Error('registration onFile error')
  const fastify = Fastify()
  fastify.setErrorHandler((error, _request, reply) => {
    t.assert.strictEqual(error, callbackError)
    reply.code(555).send('wildcard error handled')
  })
  fastify.register(fastifyStatic, {
    root,
    async onFile () {
      throw callbackError
    }
  })
  t.after(() => fastify.close())

  const response = await fastify.inject('/file.html')
  t.assert.strictEqual(response.statusCode, 555)
  t.assert.strictEqual(response.body, 'wildcard error handled')
})

test('onFile must be a function after registration and per-call options are merged', { timeout: 5000 }, async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fastify-static-invalid-on-file-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  fs.writeFileSync(path.join(root, 'file.html'), 'file')

  for (const testCase of [
    { registrationOnFile: null, perCallOnFile: undefined },
    { registrationOnFile: () => {}, perCallOnFile: 'invalid' }
  ]) {
    const fastify = Fastify()
    fastify.setErrorHandler((error, _request, reply) => {
      t.assert.ok(error instanceof TypeError)
      t.assert.strictEqual(error.message, 'onFile option must be a function')
      reply.code(556).send('invalid onFile')
    })
    fastify.register(fastifyStatic, {
      serve: false,
      root,
      allowedPath () {
        return true
      },
      onFile: testCase.registrationOnFile
    })
    fastify.get('/', (_request, reply) => {
      const options = testCase.perCallOnFile === undefined
        ? undefined
        : { onFile: testCase.perCallOnFile }
      return reply.sendFile('file.html', options)
    })

    const response = await fastify.inject('/')
    t.assert.strictEqual(response.statusCode, 556)
    t.assert.strictEqual(response.body, 'invalid onFile')
    await fastify.close()
  }
})

test('invalid onFile is hidden by early denials', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fastify-static-invalid-on-file-denied-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  fs.writeFileSync(path.join(root, 'file.html'), 'file')

  const deniedFastify = Fastify()
  deniedFastify.register(fastifyStatic, {
    serve: false,
    root,
    allowedPath () {
      return false
    },
    onFile: 'invalid'
  })
  deniedFastify.get('/', (_request, reply) => reply.sendFile('file.html'))
  t.after(() => deniedFastify.close())

  let response = await deniedFastify.inject('/')
  t.assert.strictEqual(response.statusCode, 404)

  const rootlessFastify = Fastify()
  rootlessFastify.register(fastifyStatic, {
    serve: false,
    onFile: 'invalid'
  })
  rootlessFastify.get('/', (_request, reply) => reply.sendFile('relative.html'))
  t.after(() => rootlessFastify.close())

  response = await rootlessFastify.inject('/')
  t.assert.strictEqual(response.statusCode, 404)
})

test('allowedPath option - rootless sendFile preserves absolute alias paths', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fastify-static-rootless-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const requestedPath = path.join(root, 'rootless')
  const finalPath = requestedPath + '.html'
  fs.writeFileSync(finalPath, 'rootless')

  const calls = []
  const fastify = Fastify()
  fastify.register(fastifyStatic, {
    serve: false,
    allowedPath (pathname, selectedRoot) {
      calls.push([pathname, selectedRoot])
      return true
    }
  })
  fastify.get('/', (_request, reply) => reply.sendFile(requestedPath, { extensions: ['html'] }))
  t.after(() => fastify.close())

  const response = await fastify.inject('/')
  t.assert.strictEqual(response.statusCode, 200)
  t.assert.strictEqual(response.body, 'rootless')
  t.assert.deepStrictEqual(calls, [
    [requestedPath, undefined],
    [finalPath, undefined]
  ])
})

test('allowedPath option - precompressed indexes use logical paths and selecting roots', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fastify-static-compressed-index-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))

  const cases = [
    { directory: 'brotli', suffix: '.br' },
    { directory: 'gzip', suffix: '.gz' },
    { directory: 'deflate', suffix: '.deflate' },
    { directory: 'uncompressed', suffix: '' }
  ]
  for (const testCase of cases) {
    const directory = path.join(root, testCase.directory)
    fs.mkdirSync(directory)
    fs.writeFileSync(path.join(directory, 'index.html'), 'index')
    if (testCase.suffix) {
      fs.writeFileSync(path.join(directory, 'index.html' + testCase.suffix), 'compressed index')
    }
  }

  let calls = []
  const fastify = Fastify()
  fastify.register(fastifyStatic, {
    root,
    preCompressed: true,
    allowedPath (pathname, selectedRoot) {
      calls.push([pathname, selectedRoot])
      return !pathname.endsWith('/index.html')
    }
  })
  t.after(() => fastify.close())

  for (const testCase of cases) {
    calls = []
    const requestedPath = `/${testCase.directory}/`
    const finalPath = `${requestedPath}index.html`
    const response = await fastify.inject({
      url: requestedPath,
      headers: { 'accept-encoding': 'br, gzip, deflate' }
    })

    t.assert.strictEqual(response.statusCode, 404)
    t.assert.ok(calls.length > 1)
    t.assert.ok(calls.slice(0, -1).every(([pathname, selectedRoot]) => {
      return pathname === requestedPath && selectedRoot === root
    }))
    t.assert.deepStrictEqual(calls.at(-1), [finalPath, root])
    t.assert.ok(calls.every(([pathname]) => !/\.(?:br|gz|deflate)$/u.test(pathname)))
  }
})

test('allowedPath option - errors for final paths are preserved', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fastify-static-error-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  fs.mkdirSync(path.join(root, 'alias'))
  fs.writeFileSync(path.join(root, 'alias', 'index.custom'), 'alias')

  const callbackError = new Error('allowedPath final error')
  const fastify = Fastify()
  fastify.setErrorHandler((error, _request, reply) => {
    t.assert.strictEqual(error, callbackError)
    reply.code(555).send('preserved')
  })
  fastify.register(fastifyStatic, {
    root,
    wildcard: false,
    index: ['index.custom'],
    allowedPath (pathname) {
      if (pathname === '/alias/index.custom') {
        throw callbackError
      }
      return true
    }
  })
  t.after(() => fastify.close())

  const response = await fastify.inject('/alias/')
  t.assert.strictEqual(response.statusCode, 555)
  t.assert.strictEqual(response.body, 'preserved')
})

test('allowedPath option - selected paths outside the root fail closed', async (t) => {
  const root = path.join(__dirname, 'static')
  const outsidePath = path.join(__dirname, 'static2', 'bar.html')
  const sendStub = async function sendStub (_request, _pathname, options) {
    await options.onFile(outsidePath, fs.statSync(outsidePath))
  }
  const fastifyStaticWithOutsideSelection = proxyquire('../', {
    '@fastify/send': sendStub
  })

  let allowedPathCalls = 0
  const fastify = Fastify()
  fastify.register(fastifyStaticWithOutsideSelection, {
    root,
    allowedPath () {
      allowedPathCalls++
      return true
    }
  })
  t.after(() => fastify.close())

  const response = await fastify.inject('/index.html')
  t.assert.strictEqual(response.statusCode, 404)
  t.assert.strictEqual(allowedPathCalls, 1)
})

test('allowedPath option - request', async (t) => {
  t.plan(2)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    allowedPath: (_pathName, _root, request) => request.query.key === 'temporaryKey'
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/foobar.html not found', async (t) => {
    t.plan(2 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/foobar.html')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    genericErrorResponseChecks(t, response)
  })

  await t.test('/index.css found', async (t) => {
    t.plan(2)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/index.css?key=temporaryKey')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
  })
})

test('download', async (t) => {
  t.plan(7)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static'
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  fastify.get('/foo/bar', function (_req, reply) {
    reply.download('/index.html')
  })

  fastify.get('/foo/bar/relative', function (_req, reply) {
    reply.download('index.html')
  })

  fastify.get('/foo/bar/change', function (_req, reply) {
    reply.download('/index.html', 'hello-world.html')
  })

  fastify.get('/foo/bar/override', function (_req, reply) {
    reply.download('/index.html', 'hello-world.html', {
      maxAge: '2 hours',
      immutable: true
    })
  })

  fastify.get('/foo/bar/override/2', function (_req, reply) {
    reply.download('/index.html', { acceptRanges: false })
  })

  fastify.get('/root/path/override/test', (_request, reply) => {
    reply.download('/foo.html', {
      root: path.join(
        __dirname,
        'static',
        'deep',
        'path',
        'for',
        'test',
        'purpose'
      )
    })
  })

  fastify.get('/root/path/override/test/change', (_request, reply) => {
    reply.download('/foo.html', 'hello-world.html', {
      root: path.join(
        __dirname,
        'static',
        'deep',
        'path',
        'for',
        'test',
        'purpose'
      )
    })
  })

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('reply.download()', async (t) => {
    t.plan(4 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/foo/bar')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.headers.get('content-disposition'), 'attachment; filename=index.html')
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('reply.download() with a relative file path uses the registered root', async t => {
    t.plan(4 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/foo/bar/relative')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(response.headers.get('content-disposition'), 'attachment; filename=index.html')
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('reply.download() with fileName', async t => {
    t.plan(4 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/foo/bar/change')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(response.headers.get('content-disposition'), 'attachment; filename=hello-world.html')
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('reply.download() with fileName - override', async (t) => {
    t.plan(4 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/root/path/override/test')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(response.headers.get('content-disposition'), 'attachment; filename=foo.html')
    t.assert.deepStrictEqual(await response.text(), deepContent)
    genericResponseChecks(t, response)
  })

  await t.test('reply.download() with custom opts', async (t) => {
    t.plan(5 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/foo/bar/override')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(response.headers.get('content-disposition'), 'attachment; filename=hello-world.html')
    t.assert.deepStrictEqual(response.headers.get('cache-control'), 'public, max-age=7200, immutable')
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('reply.download() with custom opts (2)', async (t) => {
    t.plan(5 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/foo/bar/override/2')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(response.headers.get('content-disposition'), 'attachment; filename=index.html')
    t.assert.deepStrictEqual(response.headers.get('accept-ranges'), null)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('reply.download() with rootPath and fileName', async (t) => {
    t.plan(4 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/root/path/override/test/change')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(response.headers.get('content-disposition'), 'attachment; filename=hello-world.html')
    t.assert.deepStrictEqual(await response.text(), deepContent)
    genericResponseChecks(t, response)
  })
})

test('download disabled', async (t) => {
  t.plan(2)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static',
    decorateReply: false
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  fastify.get('/foo/bar', function (_req, reply) {
    if (reply.download === undefined) {
      t.assert.deepStrictEqual(reply.download, undefined)
      reply.send('pass')
    } else {
      reply.send('fail')
    }
  })

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('reply.sendFile undefined', async (t) => {
    t.plan(3)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/foo/bar')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), 'pass')
  })
})

test('prefix default', (t) => {
  t.plan(1)
  const pluginOptions = { root: path.join(__dirname, 'static') }
  const fastify = Fastify({ logger: false })
  t.assert.doesNotThrow(() => fastify.register(fastifyStatic, pluginOptions))
})

test('root not found warning', async (t) => {
  t.plan(1)
  const rootPath = path.join(__dirname, 'does-not-exist')
  const pluginOptions = { root: rootPath }
  const destination = concat((data) => {
    t.assert.deepStrictEqual(JSON.parse(data).msg, `"root" path "${rootPath}" must exist`)
  })
  const loggerInstance = pino(
    {
      level: 'warn'
    },
    destination
  )
  const fastify = Fastify({ loggerInstance })
  fastify.register(fastifyStatic, pluginOptions)

  await fastify.listen({ port: 0 })
  fastify.server.unref()
  destination.end()
})

test('suppress root not found warning', async (t) => {
  t.plan(1)
  const rootPath = path.join(__dirname, 'does-not-exist')
  const pluginOptions = { root: rootPath, suppressWarning: true }
  const destination = concat((data) => {
    t.assert.deepStrictEqual(data, [])
  })
  const loggerInstance = pino(
    {
      level: 'warn'
    },
    destination
  )
  const fastify = Fastify({ loggerInstance })
  fastify.register(fastifyStatic, pluginOptions)

  await fastify.listen({ port: 0 })
  fastify.server.unref()
  destination.end()
})

test('send options', (t) => {
  t.plan(12)
  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    acceptRanges: 'acceptRanges',
    contentType: 'contentType',
    cacheControl: 'cacheControl',
    dotfiles: 'dotfiles',
    etag: 'etag',
    extensions: 'extensions',
    immutable: 'immutable',
    index: 'index',
    lastModified: 'lastModified',
    maxAge: 'maxAge'
  }
  const fastify = Fastify({ logger: false })
  const { resolve, promise } = Promise.withResolvers()
  const fastifyStatic = require('proxyquire')('../', {
    '@fastify/send': function sendStub (_req, pathName, options) {
      t.assert.deepStrictEqual(pathName, '/index.html')
      t.assert.deepStrictEqual(options.root, path.join(__dirname, '/static'))
      t.assert.deepStrictEqual(options.acceptRanges, 'acceptRanges')
      t.assert.deepStrictEqual(options.contentType, 'contentType')
      t.assert.deepStrictEqual(options.cacheControl, 'cacheControl')
      t.assert.deepStrictEqual(options.dotfiles, 'dotfiles')
      t.assert.deepStrictEqual(options.etag, 'etag')
      t.assert.deepStrictEqual(options.extensions, 'extensions')
      t.assert.deepStrictEqual(options.immutable, 'immutable')
      t.assert.deepStrictEqual(options.index, 'index')
      t.assert.deepStrictEqual(options.lastModified, 'lastModified')
      t.assert.deepStrictEqual(options.maxAge, 'maxAge')
      resolve()
      return { on: () => { }, pipe: () => { } }
    }
  })
  fastify.register(fastifyStatic, pluginOptions)
  fastify.inject({ url: '/index.html' })

  return promise
})

test('setHeaders option', async (t) => {
  t.plan(6 + GENERIC_RESPONSE_CHECK_COUNT)

  const pluginOptions = {
    root: path.join(__dirname, 'static'),
    setHeaders: function (reply, pathName) {
      t.assert.deepStrictEqual(pathName, path.join(__dirname, 'static/index.html'))
      reply.header('X-Test-Header', 'test')
      reply.header('Cache-Control', 'public, immutable, max-age=2592000')
    }
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  const response = await fetch('http://localhost:' + fastify.server.address().port + '/index.html')
  t.assert.ok(response.ok)
  t.assert.deepStrictEqual(response.status, 200)
  t.assert.deepStrictEqual(response.headers.get('x-test-header'), 'test')
  t.assert.deepStrictEqual(response.headers.get('cache-control'), 'public, immutable, max-age=2592000')
  t.assert.deepStrictEqual(await response.text(), indexContent)
  genericResponseChecks(t, response)
})

test('maxAge option', async (t) => {
  t.plan(4 + GENERIC_RESPONSE_CHECK_COUNT)

  const pluginOptions = {
    root: path.join(__dirname, 'static'),
    maxAge: 3600000
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  const response = await fetch('http://localhost:' + fastify.server.address().port + '/index.html')
  t.assert.ok(response.ok)
  t.assert.deepStrictEqual(response.status, 200)
  t.assert.deepStrictEqual(response.headers.get('cache-control'), 'public, max-age=3600')
  t.assert.deepStrictEqual(await response.text(), indexContent)
  genericResponseChecks(t, response)
})

test('errors', async (t) => {
  t.plan(12)

  await t.test('no root', async (t) => {
    t.plan(1)
    const pluginOptions = {}
    const fastify = Fastify({ logger: false })
    await t.assert.rejects(async () => await fastify.register(fastifyStatic, pluginOptions))
  })

  await t.test('root is not a string', async (t) => {
    t.plan(1)
    const pluginOptions = { root: 42 }
    const fastify = Fastify({ logger: false })
    await t.assert.rejects(async () => await fastify.register(fastifyStatic, pluginOptions))
  })

  await t.test('root is not an absolute path', async (t) => {
    t.plan(1)
    const pluginOptions = { root: './my/path' }
    const fastify = Fastify({ logger: false })
    await t.assert.rejects(async () => await fastify.register(fastifyStatic, pluginOptions))
  })

  await t.test('root is not a directory', async (t) => {
    t.plan(1)
    const pluginOptions = { root: __filename }
    const fastify = Fastify({ logger: false })
    await t.assert.rejects(async () => await fastify.register(fastifyStatic, pluginOptions))
  })

  await t.test('root is an empty array', async (t) => {
    t.plan(1)
    const pluginOptions = { root: [] }
    const fastify = Fastify({ logger: false })
    await t.assert.rejects(async () => await fastify.register(fastifyStatic, pluginOptions))
  })

  await t.test('root array does not contain strings', async (t) => {
    t.plan(1)
    const pluginOptions = { root: [1] }
    const fastify = Fastify({ logger: false })
    await t.assert.rejects(async () => await fastify.register(fastifyStatic, pluginOptions))
  })

  await t.test('root array does not contain an absolute path', async (t) => {
    t.plan(1)
    const pluginOptions = { root: ['./my/path'] }
    const fastify = Fastify({ logger: false })
    await t.assert.rejects(async () => await fastify.register(fastifyStatic, pluginOptions))
  })

  await t.test('root array path is not a directory', async (t) => {
    t.plan(1)
    const pluginOptions = { root: [__filename] }
    const fastify = Fastify({ logger: false })
    await t.assert.rejects(async () => await fastify.register(fastifyStatic, pluginOptions))
  })

  await t.test('all root array paths must be valid', async (t) => {
    t.plan(1)
    const pluginOptions = { root: [path.join(__dirname, '/static'), 1] }
    const fastify = Fastify({ logger: false })
    await t.assert.rejects(async () => await fastify.register(fastifyStatic, pluginOptions))
  })

  await t.test('no root and serve: false', async (t) => {
    t.plan(1)
    const pluginOptions = {
      serve: false,
      root: []
    }
    const fastify = Fastify({ logger: false })
    await t.assert.rejects(async () => await fastify.register(fastifyStatic, pluginOptions))
  })

  await t.test('duplicate root paths are not allowed', async (t) => {
    t.plan(1)
    const pluginOptions = {
      root: [path.join(__dirname, '/static'), path.join(__dirname, '/static')]
    }
    const fastify = Fastify({ logger: false })
    await t.assert.rejects(async () => await fastify.register(fastifyStatic, pluginOptions))
  })

  await t.test('setHeaders is not a function', async (t) => {
    t.plan(1)
    const pluginOptions = { root: __dirname, setHeaders: 'headers' }
    const fastify = Fastify({ logger: false })
    await t.assert.rejects(async () => await fastify.register(fastifyStatic, pluginOptions))
  })
})

test('register no prefix', async (t) => {
  t.plan(7)

  const pluginOptions = {
    root: path.join(__dirname, '/static')
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  fastify.get('/', (_request, reply) => {
    reply.send({ hello: 'world' })
  })

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/index.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/index.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/index.css', async (t) => {
    t.plan(2 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/index.css')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    genericResponseChecks(t, response)
  })

  await t.test('/', async (t) => {
    t.plan(3)

    const response = await fetch('http://localhost:' + fastify.server.address().port)
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.json(), { hello: 'world' })
  })

  await t.test('/deep/path/for/test/purpose/foo.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/deep/path/for/test/purpose/foo.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), deepContent)
    genericResponseChecks(t, response)
  })

  await t.test('/deep/path/for/test/', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/deep/path/for/test/')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), innerIndex)
    genericResponseChecks(t, response)
  })

  await t.test('/this/path/doesnt/exist.html', async (t) => {
    t.plan(2 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/this/path/doesnt/exist.html')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    genericErrorResponseChecks(t, response)
  })

  await t.test('/../index.js', async (t) => {
    t.plan(2 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/../index.js')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    genericErrorResponseChecks(t, response)
  })
})

test('with fastify-compress', { timeout: 60000 }, async t => {
  t.plan(2)

  const pluginOptions = {
    root: path.join(__dirname, '/static')
  }
  const fastify = Fastify()
  fastify.register(compress, { threshold: 0 })
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  await t.test('deflate', async function (t) {
    t.plan(4 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/index.html', {
      headers: {
        'accept-encoding': ['deflate']
      }
    })
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(response.headers.get('content-encoding'), 'deflate')
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('gzip', async function (t) {
    t.plan(4 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/index.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(response.headers.get('content-encoding'), 'gzip')
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })
})

test('register /static/ with schemaHide true', async t => {
  t.plan(2)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static/',
    schemaHide: true
  }

  const fastify = Fastify()

  fastify.addHook('onRoute', function (routeOptions) {
    t.assert.deepStrictEqual(routeOptions.schema, { hide: true })
  })

  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/static/index.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(response.headers.get('content-type'), 'text/html; charset=utf-8')
    genericResponseChecks(t, response)
  })
})

test('register /static/ with schemaHide false', async t => {
  t.plan(2)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static/',
    schemaHide: false
  }

  const fastify = Fastify()

  fastify.addHook('onRoute', function (routeOptions) {
    t.assert.deepStrictEqual(routeOptions.schema, { hide: false })
  })

  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/static/index.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(response.headers.get('content-type'), 'text/html; charset=utf-8')
    genericResponseChecks(t, response)
  })
})

test('register /static/ without schemaHide', async t => {
  t.plan(2)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static/'
  }

  const fastify = Fastify()

  fastify.addHook('onRoute', function (routeOptions) {
    t.assert.deepStrictEqual(routeOptions.schema, { hide: true })
  })

  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/static/index.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(response.headers.get('content-type'), 'text/html; charset=utf-8')
    genericResponseChecks(t, response)
  })
})

test('fastify with exposeHeadRoutes', async t => {
  t.plan(1)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    wildcard: false
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/index.html', async t => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/index.html', { method: 'HEAD' })
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), '')
    genericResponseChecks(t, response)
  })
})

test('register with wildcard false', async t => {
  t.plan(8)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    wildcard: false
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  fastify.get('/*', (_request, reply) => {
    reply.send({ hello: 'world' })
  })

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/index.html', async t => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/index.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/index.css', async (t) => {
    t.plan(2 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/index.css')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    genericResponseChecks(t, response)
  })

  await t.test('/', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port)
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/not-defined', async (t) => {
    t.plan(3)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/not-defined')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.json(), { hello: 'world' })
  })

  await t.test('/deep/path/for/test/purpose/foo.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/deep/path/for/test/purpose/foo.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), deepContent)
    genericResponseChecks(t, response)
  })

  await t.test('/deep/path/for/test/', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/deep/path/for/test/')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), innerIndex)
    genericResponseChecks(t, response)
  })

  await t.test('/../index.js', async (t) => {
    t.plan(3)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/../index.js')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.json(), { hello: 'world' })
  })

  await t.test('/index.css', async t => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/index.css')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), '')
    genericResponseChecks(t, response)
  })
})

test('register with wildcard false (trailing slash in the root)', async t => {
  t.plan(5)

  const pluginOptions = {
    root: path.join(__dirname, '/static/'),
    prefix: '/assets/',
    index: false,
    wildcard: false
  }
  const fastify = Fastify({
    routerOptions: {
      ignoreTrailingSlash: true
    }
  })
  fastify.register(fastifyStatic, pluginOptions)

  fastify.get('/*', (_request, reply) => {
    reply.send({ hello: 'world' })
  })

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/index.css', async (t) => {
    t.plan(2 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/assets/index.css')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    genericResponseChecks(t, response)
  })

  await t.test('/not-defined', async (t) => {
    t.plan(3)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/assets/not-defined')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.json(), { hello: 'world' })
  })

  await t.test('/deep/path/for/test/purpose/foo.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/assets/deep/path/for/test/purpose/foo.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), deepContent)
    genericResponseChecks(t, response)
  })

  await t.test('/../index.js', async (t) => {
    t.plan(3)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/assets/../index.js')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.json(), { hello: 'world' })
  })

  await t.test('/index.css', async t => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/assets/index.css')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), '')
    genericResponseChecks(t, response)
  })
})

test('register with wildcard string', async (t) => {
  t.plan(1)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    wildcard: '**/index.html'
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  fastify.get('/*', (_request, reply) => {
    reply.send({ hello: 'world' })
  })

  await t.assert.rejects(fastify.ready())
})

test('register with wildcard string on multiple root paths', async (t) => {
  t.plan(1)

  const pluginOptions = {
    root: [path.join(__dirname, '/static'), path.join(__dirname, '/static2')],
    wildcard: '**/*.js'
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  fastify.get('/*', (_request, reply) => {
    reply.send({ hello: 'world' })
  })

  t.after(() => fastify.close())

  await t.assert.rejects(fastify.listen({ port: 0 }))
})

test('register with wildcard false and alternative index', async t => {
  t.plan(10)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    wildcard: false,
    index: ['foobar.html', 'foo.html', 'index.html']
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  fastify.get('/*', (_request, reply) => {
    reply.send({ hello: 'world' })
  })

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/index.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/index.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/index.html', async t => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/index.html', { method: 'HEAD' })
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), '')
    genericResponseChecks(t, response)
  })

  await t.test('/index.css', async (t) => {
    t.plan(2 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/index.css')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    genericResponseChecks(t, response)
  })

  await t.test('/?a=b', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port)
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), foobarContent)
    genericResponseChecks(t, response)
  })

  await t.test('/?a=b', async t => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port, {
      method: 'HEAD'
    })
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), '')
    genericResponseChecks(t, response)
  })

  await t.test('/not-defined', async (t) => {
    t.plan(3)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/not-defined')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.json(), { hello: 'world' })
  })

  await t.test('/deep/path/for/test/purpose/', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/deep/path/for/test/purpose/')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), deepContent)
    genericResponseChecks(t, response)
  })

  await t.test('/deep/path/for/test/', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/deep/path/for/test/')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), innerIndex)
    genericResponseChecks(t, response)
  })

  await t.test('/deep/path/for/test/', async t => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/deep/path/for/test/', {
      method: 'HEAD'
    })
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), '')
    genericResponseChecks(t, response)
  })

  await t.test('/../index.js', async (t) => {
    t.plan(3)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/../index.js')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.json(), { hello: 'world' })
  })
})

test('register with wildcard false and multiple roots preserves directory index priority', async t => {
  t.plan(1)

  const fastify = Fastify()
  fastify.register(fastifyStatic, {
    root: [path.join(__dirname, '/static'), path.join(__dirname, '/static2')],
    wildcard: false,
    index: ['foobar.html', 'bar.html']
  })

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  const response = await fetch('http://localhost:' + fastify.server.address().port + '/')
  t.assert.deepStrictEqual(await response.text(), foobarContent)
})

test('register /static with wildcard false and alternative index', async t => {
  t.plan(10)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static',
    wildcard: false,
    index: ['foobar.html', 'foo.html', 'index.html']
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  fastify.get('/*', (_request, reply) => {
    reply.send({ hello: 'world' })
  })

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/static/index.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/static/index.html', async t => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html', {
      method: 'HEAD'
    })
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), '')
    genericResponseChecks(t, response)
  })

  await t.test('/static/index.css', async (t) => {
    t.plan(2 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.css')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    genericResponseChecks(t, response)
  })

  await t.test('/static', (t) => {
    t.plan(2)

    const { promise, resolve } = Promise.withResolvers()

    const testurl = 'http://localhost:' + fastify.server.address().port + '/static'
    const req = http.request(url.parse(testurl), res => {
      t.assert.deepStrictEqual(res.statusCode, 200)
      let body = ''
      res.on('data', (chunk) => {
        body += chunk.toString()
      })
      res.on('end', () => {
        t.assert.deepStrictEqual(JSON.parse(body.toString()), { hello: 'world' })
        resolve()
      })
    })
    req.on('error', (err) => console.error(err))
    req.end()

    return promise
  })

  await t.test('/static/', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), foobarContent)
    genericResponseChecks(t, response)
  })

  await t.test('/static/', async t => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/', {
      method: 'HEAD'
    })
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), '')
    genericResponseChecks(t, response)
  })

  await t.test('/static/not-defined', async (t) => {
    t.plan(3)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/not-defined')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.json(), { hello: 'world' })
  })

  await t.test('/static/deep/path/for/test/purpose/', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/deep/path/for/test/purpose/')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), deepContent)
    genericResponseChecks(t, response)
  })

  await t.test('/static/deep/path/for/test/', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/deep/path/for/test/')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), innerIndex)
    genericResponseChecks(t, response)
  })

  await t.test('/static/../index.js', async (t) => {
    t.plan(3)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/../index.js')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.json(), { hello: 'world' })
  })
})

test('register /static with redirect true', async t => {
  t.plan(6)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static',
    redirect: true,
    index: 'index.html'
  }

  const fastify = Fastify()

  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/static?a=b', async (t) => {
    t.plan(5 + GENERIC_RESPONSE_CHECK_COUNT)

    const { promise, resolve } = Promise.withResolvers()

    const testurl = 'http://localhost:' + fastify.server.address().port + '/static?a=b'
    const req = http.request(url.parse(testurl), res => {
      t.assert.deepStrictEqual(res.statusCode, 301)
      t.assert.deepStrictEqual(res.headers.location, '/static/?a=b')
      resolve()
    })
    req.on('error', (err) => console.error(err))
    req.end()

    await promise

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static?a=b')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/static', t => {
    t.plan(2)

    const { promise, resolve } = Promise.withResolvers()

    const testurl = 'http://localhost:' + fastify.server.address().port + '/static'
    const req = http.request(url.parse(testurl), res => {
      t.assert.deepStrictEqual(res.statusCode, 301)
      t.assert.deepStrictEqual(res.headers.location, '/static/')

      resolve()
    })
    req.on('error', err => console.error(err))
    req.end()

    return promise
  })

  await t.test('/static/', async t => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/static/deep', async (t) => {
    t.plan(2 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/deep')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    genericErrorResponseChecks(t, response)
  })

  await t.test('/static/deep/path/for/test?a=b', async (t) => {
    t.plan(5 + GENERIC_RESPONSE_CHECK_COUNT)

    const { promise, resolve } = Promise.withResolvers()

    const testurl = 'http://localhost:' + fastify.server.address().port + '/static/deep/path/for/test?a=b'
    const req = http.request(url.parse(testurl), res => {
      t.assert.deepStrictEqual(res.statusCode, 301)
      t.assert.deepStrictEqual(res.headers.location, '/static/deep/path/for/test/?a=b')
      resolve()
    })
    req.on('error', (err) => console.error(err))
    req.end()

    await promise

    // verify the redirect with query parameters works
    const response = await fetch(testurl)
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), innerIndex)
    genericResponseChecks(t, response)
  })

  await t.test('/static/deep/path/for/test', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/deep/path/for/test')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), innerIndex)
    genericResponseChecks(t, response)
  })
})

test('register /static with redirect true and wildcard false', async t => {
  t.plan(7)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static',
    redirect: true,
    wildcard: false,
    index: 'index.html'
  }

  const fastify = Fastify()

  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/static?a=b', async t => {
    t.plan(5 + GENERIC_RESPONSE_CHECK_COUNT)

    const { promise, resolve } = Promise.withResolvers()

    const testurl = 'http://localhost:' + fastify.server.address().port + '/static?a=b'
    const req = http.request(url.parse(testurl), res => {
      t.assert.deepStrictEqual(res.statusCode, 301)
      t.assert.deepStrictEqual(res.headers.location, '/static/?a=b')
      resolve()
    })
    req.on('error', err => console.error(err))
    req.end()
    await promise

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static?a=b')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/static/?a=b', async t => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/?a=b')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/static/?a=b - HEAD', async t => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/?a=b', { method: 'HEAD' })
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), '')
    genericResponseChecks(t, response)
  })

  await t.test('/static/deep', async t => {
    t.plan(2 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/deep')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    genericErrorResponseChecks(t, response)
  })

  await t.test('/static/deep/path/for/test?a=b', async t => {
    t.plan(5 + GENERIC_RESPONSE_CHECK_COUNT)

    const { promise, resolve } = Promise.withResolvers()

    const testurl = 'http://localhost:' + fastify.server.address().port + '/static/deep/path/for/test?a=b'
    const req = http.request(url.parse(testurl), res => {
      t.assert.deepStrictEqual(res.statusCode, 301)
      t.assert.deepStrictEqual(res.headers.location, '/static/deep/path/for/test/?a=b')
      resolve()
    })
    req.on('error', err => console.error(err))
    req.end()
    await promise

    const response = await fetch(testurl)
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), innerIndex)
    genericResponseChecks(t, response)
  })

  await t.test('/static/deep/path/for/test', async t => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/deep/path/for/test')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), innerIndex)
    genericResponseChecks(t, response)
  })

  await t.test('/static/deep/path/for/test', async t => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/deep/path/for/test', { method: 'HEAD' })
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), '')
    genericResponseChecks(t, response)
  })
})

test('trailing slash behavior with redirect = false', async (t) => {
  t.plan(5)

  const fastify = Fastify()
  fastify.register(fastifyStatic, {
    root: path.join(__dirname, '/static'),
    prefix: '/static',
    redirect: false
  })
  fastify.server.unref()

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  const host = 'http://localhost:' + fastify.server.address().port

  await t.test('prefix with no trailing slash => 404', async (t) => {
    t.plan(2)

    const response = await fetch(host + '/static')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
  })

  await t.test('prefix with trailing trailing slash => 200', async (t) => {
    t.plan(2)

    const response = await fetch(host + '/static/')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
  })

  await t.test('deep path with no index.html or trailing slash => 404', async (t) => {
    t.plan(2)

    const response = await fetch(host + '/static/deep/path')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
  })

  await t.test('deep path with index.html but no trailing slash => 200', async (t) => {
    t.plan(2)

    const response = await fetch(host + '/static/deep/path/for/test')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
  })

  await t.test('deep path with index.html and trailing slash => 200', async (t) => {
    t.plan(2)

    const response = await fetch(host + '/static/deep/path/for/test/')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
  })
})

test('if dotfiles are properly served according to plugin options', async (t) => {
  t.plan(3)
  const exampleContents = fs
    .readFileSync(path.join(__dirname, 'static', '.example'), {
      encoding: 'utf8'
    })
    .toString()

  await t.test('freely serve dotfiles', async (t) => {
    t.plan(3)
    const fastify = Fastify()

    const pluginOptions = {
      root: path.join(__dirname, 'static'),
      prefix: '/static/',
      dotfiles: 'allow'
    }

    fastify.register(fastifyStatic, pluginOptions)

    t.after(() => fastify.close())

    await fastify.listen({ port: 0 })
    fastify.server.unref()

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/.example')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), exampleContents)
  })

  await t.test('ignore dotfiles', async (t) => {
    t.plan(2)
    const fastify = Fastify()

    const pluginOptions = {
      root: path.join(__dirname, 'static'),
      prefix: '/static/',
      dotfiles: 'ignore'
    }

    fastify.register(fastifyStatic, pluginOptions)

    t.after(() => fastify.close())

    await fastify.listen({ port: 0 })
    fastify.server.unref()

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/.example')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
  })

  await t.test('deny requests to serve a dotfile', async (t) => {
    t.plan(2)
    const fastify = Fastify()

    const pluginOptions = {
      root: path.join(__dirname, 'static'),
      prefix: '/static/',
      dotfiles: 'deny'
    }

    fastify.register(fastifyStatic, pluginOptions)

    t.after(() => fastify.close())
    await fastify.listen({ port: 0 })
    fastify.server.unref()

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/.example')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 403)
  })
})

test('dotfiles are ignored by default', async (t) => {
  t.plan(2)
  const fastify = Fastify()

  fastify.register(fastifyStatic, {
    root: path.join(__dirname, 'static'),
    prefix: '/static/'
  })

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/.example')
  t.assert.ok(!response.ok)
  t.assert.deepStrictEqual(response.status, 404)
})

test('register with failing glob handler', async (t) => {
  const fastifyStatic = proxyquire.noCallThru()('../', {
    glob: function globStub (_pattern, _options, cb) {
      process.nextTick(function () {
        return cb(new Error('mock glob error'))
      })
    }
  })

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    serve: true,
    wildcard: false
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await t.assert.rejects(fastify.listen({ port: 0 }))
})

test(
  'register with rootpath that causes statSync to fail with non-ENOENT code',
  async (t) => {
    const fastifyStatic = proxyquire('../', {
      'node:fs': {
        statSync: function statSyncStub () {
          throw new Error({ code: 'MOCK' })
        }
      }
    })

    const pluginOptions = {
      root: path.join(__dirname, '/static'),
      wildcard: true
    }
    const fastify = Fastify()
    fastify.register(fastifyStatic, pluginOptions)

    t.after(() => fastify.close())

    await t.assert.rejects(fastify.listen({ port: 0 }))
  }
)

test('inject support', async (t) => {
  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static'
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)
  t.after(() => fastify.close())

  const response = await fastify.inject({
    method: 'GET',
    url: '/static/index.html'
  })
  t.assert.deepStrictEqual(response.statusCode, 200)
  t.assert.deepStrictEqual(response.body.toString(), indexContent)
})

test('routes should use custom errorHandler premature stream close', async t => {
  t.plan(2)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static/'
  }

  const fastify = Fastify()

  fastify.addHook('onRoute', function (routeOptions) {
    t.assert.ok(routeOptions.errorHandler instanceof Function)

    routeOptions.onRequest = (_request, _reply, done) => {
      const fakeError = new Error()
      fakeError.code = 'ERR_STREAM_PREMATURE_CLOSE'
      done(fakeError)
    }
  })

  fastify.register(fastifyStatic, pluginOptions)
  t.after(() => fastify.close())

  await t.assert.rejects(fastify.inject({ method: 'GET', url: '/static/index.html' }))
})

test('routes should fallback to default errorHandler', async t => {
  t.plan(3)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static/'
  }

  const fastify = Fastify()

  fastify.addHook('onRoute', function (routeOptions) {
    t.assert.ok(routeOptions.errorHandler instanceof Function)

    routeOptions.preHandler = (_request, _reply, done) => {
      const fakeError = new Error()
      fakeError.code = 'SOMETHING_ELSE'
      done(fakeError)
    }
  })

  fastify.register(fastifyStatic, pluginOptions)
  t.after(() => fastify.close())

  const response = await fastify.inject({ method: 'GET', url: '/static/index.html' })
  t.assert.deepStrictEqual(response.statusCode, 500)
  t.assert.deepStrictEqual(await response.json(), {
    statusCode: 500,
    code: 'SOMETHING_ELSE',
    error: 'Internal Server Error',
    message: ''
  })
})

test('routes should propagate return value from async custom errorHandler', async t => {
  t.plan(3)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static/'
  }

  const fastify = Fastify()

  // An async error handler that returns its payload (without an explicit
  // reply.send) relies on Fastify awaiting the returned promise. If
  // @fastify/static does not propagate the return value of
  // fastify.errorHandler(), the promise is dropped and the reply never
  // resolves with the customized body.
  fastify.setErrorHandler(async function (_error, _request, reply) {
    reply.code(418).type('text/plain')
    return 'handled by return value'
  })

  fastify.addHook('onRoute', function (routeOptions) {
    routeOptions.preHandler = (_request, _reply, done) => {
      const fakeError = new Error()
      fakeError.code = 'SOMETHING_ELSE'
      done(fakeError)
    }
  })

  fastify.register(fastifyStatic, pluginOptions)
  t.after(() => fastify.close())

  const response = await fastify.inject({ method: 'GET', url: '/static/index.html' })
  t.assert.deepStrictEqual(response.statusCode, 418)
  t.assert.ok(response.headers['content-type'].startsWith('text/plain'))
  t.assert.deepStrictEqual(response.body, 'handled by return value')
})

test('percent encoded URLs in glob mode', async (t) => {
  t.plan(3)

  const fastify = Fastify({})

  fastify.register(fastifyStatic, {
    root: path.join(__dirname, 'static'),
    prefix: '/static',
    wildcard: true
  })

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/a .md')
  t.assert.ok(response.ok)
  t.assert.deepStrictEqual(response.status, 200)
  t.assert.deepStrictEqual(
    fs.readFileSync(path.join(__dirname, 'static', 'a .md'), 'utf-8'),
    await response.text()
  )
})

test('register /static and /static2 without wildcard', async t => {
  t.plan(2)

  const pluginOptions = {
    root: [path.join(__dirname, '/static'), path.join(__dirname, '/static2')],
    wildcard: false
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  await t.test('/index.html', async t => {
    t.plan(4 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/index.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    const responseContent = await response.text()
    t.assert.notDeepStrictEqual(responseContent, index2Content)
    t.assert.deepStrictEqual(responseContent, indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/static/bar.html', async t => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/bar.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), barContent)
    genericResponseChecks(t, response)
  })
})

test(
  'will serve pre-compressed files with .br at the highest priority',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/all-three.html',
      headers: {
        'accept-encoding': 'gzip, deflate, br'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'br')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.rawPayload, allThreeBr)
  }
)

test(
  'sends Vary: Accept-Encoding when serving a pre-compressed file',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/all-three.html',
      headers: {
        'accept-encoding': 'gzip, deflate, br'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'br')
    t.assert.deepStrictEqual(response.headers.vary, 'accept-encoding')
    t.assert.deepStrictEqual(response.statusCode, 200)
  }
)

test(
  'sends Vary: Accept-Encoding when falling back to the uncompressed file',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/uncompressed.html',
      headers: {
        'accept-encoding': 'gzip, deflate, br'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], undefined)
    t.assert.deepStrictEqual(response.headers.vary, 'accept-encoding')
    t.assert.deepStrictEqual(response.statusCode, 200)
  }
)

test(
  'appends to an existing Vary header set via setHeaders for pre-compressed files',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true,
      setHeaders: (reply) => {
        reply.header('vary', 'Accept-Language')
      }
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/all-three.html',
      headers: {
        'accept-encoding': 'br'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'br')
    t.assert.deepStrictEqual(response.headers.vary, 'Accept-Language, accept-encoding')
    t.assert.deepStrictEqual(response.statusCode, 200)
  }
)

test(
  'does not duplicate Accept-Encoding in an existing Vary header',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true,
      setHeaders: (reply) => {
        reply.header('vary', 'Accept-Encoding')
      }
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/all-three.html',
      headers: {
        'accept-encoding': 'br'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers.vary, 'Accept-Encoding')
    t.assert.deepStrictEqual(response.statusCode, 200)
  }
)

test(
  'appends to an existing array-valued Vary header for pre-compressed files',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true,
      setHeaders: (reply) => {
        reply.header('vary', ['Accept-Language', 'Cookie'])
      }
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/all-three.html',
      headers: {
        'accept-encoding': 'br'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers.vary, 'Accept-Language, Cookie, accept-encoding')
    t.assert.deepStrictEqual(response.statusCode, 200)
  }
)

test(
  'does not append Accept-Encoding to an existing Vary: * header',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true,
      setHeaders: (reply) => {
        reply.header('vary', '*')
      }
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/all-three.html',
      headers: {
        'accept-encoding': 'br'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers.vary, '*')
    t.assert.deepStrictEqual(response.statusCode, 200)
  }
)

test(
  'does not send Vary: Accept-Encoding when preCompressed is disabled',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/'
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/uncompressed.html',
      headers: {
        'accept-encoding': 'gzip, deflate, br'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers.vary, undefined)
    t.assert.deepStrictEqual(response.statusCode, 200)
  }
)

test(
  'will serve pre-compressed files and fallback to .gz if .br is not on disk',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/gzip-only.html',
      headers: {
        'accept-encoding': 'gzip, deflate, br'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'gzip')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.rawPayload, gzipOnly)
  }
)

test(
  'will serve pre-compressed files with .gzip if * directive used',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/all-three.html',
      headers: {
        'accept-encoding': '*'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'gzip')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.rawPayload, allThreeGzip)
  }
)

test(
  'will serve pre-compressed files with .gzip if multiple * directives used',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/all-three.html',
      headers: {
        'accept-encoding': '*, *'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'gzip')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.rawPayload, allThreeGzip)
  }
)

test(
  'will negotiate deflate when preCompressed is enabled',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/all-three.html',
      headers: {
        'accept-encoding': 'deflate;q=1, gzip;q=0.5'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'deflate')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.rawPayload, allThreeDeflate)
  }
)

test(
  'will not serve pre-compressed files with .gz if gzip;q=0 and * directives used',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/all-three.html',
      headers: {
        'accept-encoding': 'gzip;q=0, *'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'br')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.rawPayload, allThreeBr)
  }
)

test(
  'will serve uncompressed files if gzip;q=0 and * directives used and no other variant is on disk',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/gzip-only.html',
      headers: {
        'accept-encoding': 'gzip;q=0, *'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], undefined)
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.body, gzipOnlyUncompressed)
  }
)

test(
  'will serve pre-compressed files with .deflate if br;q=0, gzip;q=0 and * directives used',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/all-three.html',
      headers: {
        'accept-encoding': 'br;q=0, gzip;q=0, *'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'deflate')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.rawPayload, allThreeDeflate)
  }
)

test(
  'will serve pre-compressed files with .deflate if a tab precedes gzip;q=0 and * directives used',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/all-three.html',
      headers: {
        'accept-encoding': 'br;q=0,\tgzip;q=0, *'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'deflate')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.rawPayload, allThreeDeflate)
  }
)

test(
  'will not serve pre-compressed files with .gz if x-gzip;q=0 and * directives used',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/all-three.html',
      headers: {
        'accept-encoding': 'x-gzip;q=0, *'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'br')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.rawPayload, allThreeBr)
  }
)

test(
  'will serve uncompressed files if x-gzip;q=0 and * directives used and no other variant is on disk',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/gzip-only.html',
      headers: {
        'accept-encoding': 'x-gzip;q=0, *'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], undefined)
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.body, gzipOnlyUncompressed)
  }
)

test(
  'will serve pre-compressed files with .gzip if * directive used and only gzip-like tokens are listed',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/all-three.html',
      headers: {
        'accept-encoding': 'xgzip;q=0, gzip2;q=0, *'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'gzip')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.rawPayload, allThreeGzip)
  }
)

test(
  'will serve pre-compressed files with .gzip if x-gzip directive used',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/all-three.html',
      headers: {
        'accept-encoding': 'x-gzip'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'gzip')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.rawPayload, allThreeGzip)
  }
)

test(
  'will serve pre-compressed files with .br if gzip;q=0.5 and * directives used',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/all-three.html',
      headers: {
        'accept-encoding': 'gzip;q=0.5, *'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'br')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.rawPayload, allThreeBr)
  }
)

test(
  'will serve uncompressed files if there are no compressed variants on disk',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/uncompressed.html',
      headers: {
        'accept-encoding': 'gzip, deflate, br'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], undefined)
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.body, uncompressedStatic)
  }
)

test(
  'will serve pre-compressed files with .br at the highest priority (with wildcard: false)',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true,
      wildcard: false
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/all-three.html',
      headers: {
        'accept-encoding': 'gzip, deflate, br'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'br')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.rawPayload, allThreeBr)
  }
)

test(
  'will serve pre-compressed files and fallback to .gz if .br is not on disk (with wildcard: false)',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true,
      wildcard: false
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/gzip-only.html',
      headers: {
        'accept-encoding': 'gzip, deflate, br'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'gzip')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.rawPayload, gzipOnly)
  }
)

test(
  'will serve pre-compressed files with .gzip if * directive used (with wildcard: false)',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true,
      wildcard: false
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/all-three.html',
      headers: {
        'accept-encoding': '*'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'gzip')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.rawPayload, allThreeGzip)
  }
)

test(
  'will serve pre-compressed files with .gzip if multiple * directives used (with wildcard: false)',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true,
      wildcard: false
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/all-three.html',
      headers: {
        'accept-encoding': '*, *'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'gzip')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.rawPayload, allThreeGzip)
  }
)

test(
  'will serve uncompressed files if there are no compressed variants on disk (with wildcard: false)',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true,
      wildcard: false
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/uncompressed.html',
      headers: {
        'accept-encoding': 'gzip, deflate, br'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], undefined)
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.body, uncompressedStatic)
  }
)

test(
  'will serve uncompressed files the accept-encoding header is missing',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/uncompressed.html'
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], undefined)
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.body, uncompressedStatic)
  }
)

test(
  'will serve precompressed index',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/',
      headers: {
        'accept-encoding': 'gzip, deflate, br'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'br')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.rawPayload, indexBr)
  }
)

test(
  'will serve preCompressed index without trailing slash',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true,
      redirect: false
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/dir',
      headers: {
        'accept-encoding': 'gzip, deflate, br'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'br')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.rawPayload, dirIndexBr)
  }
)

test(
  'will redirect to preCompressed index without trailing slash when redirect is true',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true,
      redirect: true,
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/dir',
      headers: {
        'accept-encoding': 'gzip, deflate, br'
      }
    })

    t.assert.deepStrictEqual(response.statusCode, 301)
    t.assert.deepStrictEqual(response.headers.location, '/static-pre-compressed/dir/')
  }
)

test(
  'will serve precompressed gzip index in subdir',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/dir-gz',
      headers: {
        'accept-encoding': 'gzip, deflate, br'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'gzip')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.rawPayload, dirIndexGz)
  }
)

test(
  'will serve precompressed index with alternative index option',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true,
      index: ['all-three.html']
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/',
      headers: {
        'accept-encoding': 'gzip, deflate, br'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'br')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.rawPayload, allThreeBr)
  }
)

test(
  'will serve precompressed file without content-type charset',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/sample.jpg',
      headers: {
        'accept-encoding': 'gzip, deflate, br'
      }
    })

    t.assert.deepStrictEqual(response.headers['content-type'], 'image/jpeg')
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'br')
    t.assert.deepStrictEqual(response.statusCode, 200)
  }
)

test(
  'will not redirect but serve a file if preCompressed but no compressed file exists and redirect is true',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true,
      redirect: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/baz.json',
      headers: {
        'accept-encoding': '*'
      }
    })

    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.headers['content-type'], 'application/json; charset=utf-8')
  }
)

test(
  'nonexistent index with precompressed option',
  async (t) => {
    const pluginOptions = {
      root: path.join(__dirname, '/static-pre-compressed'),
      prefix: '/static-pre-compressed/',
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: '/static-pre-compressed/empty/',
      headers: {
        'accept-encoding': 'gzip, deflate, br'
      }
    })

    t.assert.deepStrictEqual(response.statusCode, 404)
    genericErrorResponseChecks(t, response)
  }
)

test('should not redirect to protocol-relative locations', async (t) => {
  const urls = [
    ['//^/..', null, 403],
    ['//^/.', null, 403],
    ['//:/..', null, 403],
    ['/\\\\a//google.com/%2e%2e%2f%2e%2e', null, 403],
    ['//a//youtube.com/%2e%2e%2f%2e%2e', null, 403],
    ['/^', null, 404], // it is NOT recognized as a directory by pillarjs/send
    // trailing "/." is non-canonical (also closes exact-file guard bypass)
    ['/deep/path/for/test/.', null, 403],
    ['/deep/path/for/test/%2e', null, 403],
    ['/deep/path/for/test', '/deep/path/for/test/', 301],
    ['//google.com/%2e%2e', null, 403],
    ['//users/%2e%2e', null, 403],
    ['//users', null, 403],
    ['///deep/path//for//test//index.html', null, 403]
  ]

  t.plan(urls.length * 2)
  const fastify = Fastify()
  fastify.register(fastifyStatic, {
    root: path.join(__dirname, '/static'),
    redirect: true
  })
  t.after(() => fastify.close())

  const address = await fastify.listen({ port: 0 })
  fastify.server.unref()

  const promises = urls.map(([testUrl, expected, status]) => {
    const { promise, resolve } = Promise.withResolvers()

    const req = http.request(url.parse(address + testUrl), res => {
      t.assert.deepStrictEqual(res.statusCode, status, `status ${testUrl}`)

      if (expected) {
        t.assert.deepStrictEqual(res.headers.location, expected)
      } else {
        t.assert.ok(!res.headers.location)
      }

      resolve()
    })
    req.on('error', t.assert.fail)
    req.end()
    return promise
  })

  await Promise.all(promises)
})

test('should not serve index if option is `false`', async (t) => {
  t.plan(2)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static',
    index: false
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  await t.test('/static/index.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/static', async (t) => {
    t.plan(2 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    genericErrorResponseChecks(t, response)
  })
})

test('should follow symbolic link without wildcard', async (t) => {
  t.plan(4)
  const fastify = Fastify()
  fastify.register(fastifyStatic, {
    root: path.join(__dirname, '/static-symbolic-link'),
    wildcard: false
  })
  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  const response = await fetch('http://localhost:' + fastify.server.address().port + '/origin/subdir/subdir/index.html')
  t.assert.ok(response.ok)
  t.assert.deepStrictEqual(response.status, 200)

  const response2 = await fetch('http://localhost:' + fastify.server.address().port + '/dir/symlink/subdir/subdir/index.html')
  t.assert.ok(response2.ok)
  t.assert.deepStrictEqual(response2.status, 200)
})

test('should serve files into hidden dir with wildcard `false`', async (t) => {
  t.plan(8)

  const pluginOptions = {
    root: path.join(__dirname, '/static-hidden'),
    wildcard: false,
    dotfiles: 'allow',
    serveDotFiles: true
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  const response = await fetch('http://localhost:' + fastify.server.address().port + '/.hidden/sample.json')
  t.assert.ok(response.ok)
  t.assert.deepStrictEqual(response.status, 200)
  t.assert.deepStrictEqual(await response.text(), jsonHiddenContent)
  t.assert.ok(/application\/(json)/.test(response.headers.get('content-type')))
  t.assert.ok(response.headers.get('etag'))
  t.assert.ok(response.headers.get('last-modified'))
  t.assert.ok(response.headers.get('date'))
  t.assert.ok(response.headers.get('cache-control'))
})

test('should not found hidden file with wildcard is `false`', async (t) => {
  t.plan(2)

  const pluginOptions = {
    root: path.join(__dirname, '/static-hidden'),
    wildcard: false
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())
  await fastify.listen({ port: 0 })
  fastify.server.unref()

  const response = await fetch('http://localhost:' + fastify.server.address().port + '/.hidden/sample.json')
  t.assert.ok(!response.ok)
  t.assert.deepStrictEqual(response.status, 404)
})

test('should serve files into hidden dir without wildcard option', async (t) => {
  t.plan(8)

  const pluginOptions = {
    root: path.join(__dirname, '/static-hidden'),
    dotfiles: 'allow'
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  const response = await fetch('http://localhost:' + fastify.server.address().port + '/.hidden/sample.json')
  t.assert.ok(response.ok)
  t.assert.deepStrictEqual(response.status, 200)
  t.assert.deepStrictEqual(await response.text(), jsonHiddenContent)
  t.assert.ok(/application\/(json)/.test(response.headers.get('content-type')))
  t.assert.ok(response.headers.get('etag'))
  t.assert.ok(response.headers.get('last-modified'))
  t.assert.ok(response.headers.get('date'))
  t.assert.ok(response.headers.get('cache-control'))
})

test(
  'will serve pre-compressed files with .gzip if multi-root',
  async (t) => {
    const pluginOptions = {
      root: [path.join(__dirname, '/static-pre-compressed'), path.join(__dirname, '/static')],
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: 'all-three.html',
      headers: {
        'accept-encoding': '*, *'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'gzip')
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.rawPayload, allThreeGzip)
  }
)

test(
  'will still serve un-compressed files with multi-root and preCompressed as true',
  async (t) => {
    const pluginOptions = {
      root: [path.join(__dirname, '/static-pre-compressed'), path.join(__dirname, '/static')],
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: 'foobar.html',
      headers: {
        'accept-encoding': '*, *'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.body, foobarContent)
  }
)

test(
  'will serve un-compressed files from the first root with multi-root and preCompressed as true',
  async (t) => {
    const pluginOptions = {
      root: [path.join(__dirname, '/static-pre-compressed'), path.join(__dirname, '/static')],
      preCompressed: true
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    t.after(() => fastify.close())

    const response = await fastify.inject({
      method: 'GET',
      url: 'uncompressed.html',
      headers: {
        'accept-encoding': 'gzip, deflate, br'
      }
    })

    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.headers['content-encoding'], undefined)
    t.assert.deepStrictEqual(response.body, uncompressedStatic)
  }
)

test(
  'converts URL to path',
  async (t) => {
    t.plan(2 + GENERIC_RESPONSE_CHECK_COUNT)
    const pluginOptions = {
      root: url.pathToFileURL(path.join(__dirname, '/static'))
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    const response = await fastify.inject({
      method: 'GET',
      url: 'foobar.html',
      headers: {
        'accept-encoding': '*, *'
      }
    })
    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.body, foobarContent)
  }
)

test(
  'converts array of URLs to path, contains string path',
  async (t) => {
    t.plan(2 + GENERIC_RESPONSE_CHECK_COUNT)
    const pluginOptions = {
      root: [url.pathToFileURL(path.join(__dirname, '/static')), path.join(__dirname, 'static-dotfiles'), url.pathToFileURL(path.join(__dirname, '/static-pre-compressed'))]
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    const response = await fastify.inject({
      method: 'GET',
      url: 'foobar.html',
      headers: {
        'accept-encoding': '*, *'
      }
    })
    genericResponseChecks(t, response)
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.body, foobarContent)
  }
)

test(
  'serves files with paths that have characters modified by encodeUri when wildcard is false',
  async (t) => {
    const aContent = fs.readFileSync(path.join(__dirname, 'static-encode/[...]', 'a .md'), 'utf-8')

    t.plan(4)
    const pluginOptions = {
      root: url.pathToFileURL(path.join(__dirname, '/static-encode')),
      wildcard: false
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    const response = await fastify.inject({
      method: 'GET',
      url: '[...]/a .md',
      headers: {
        'accept-encoding': '*, *'
      }
    })
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.body, aContent)

    const response2 = await fastify.inject({
      method: 'GET',
      url: '%5B...%5D/a%20.md',
      headers: {
        'accept-encoding': '*, *'
      }
    })
    t.assert.deepStrictEqual(response2.statusCode, 200)
    t.assert.deepStrictEqual(response2.body, aContent)
  }
)

test(
  'serves files with % in the filename',
  async (t) => {
    t.plan(2)

    const txtContent = fs.readFileSync(path.join(__dirname, 'static', '100%.txt'), 'utf-8')

    const pluginOptions = {
      root: url.pathToFileURL(path.join(__dirname, '/static')),
      wildcard: false
    }

    const fastify = Fastify()

    fastify.register(fastifyStatic, pluginOptions)
    const response = await fastify.inject({
      method: 'GET',
      url: '100%25.txt',
      headers: {
        'accept-encoding': '*, *'
      }
    })
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.body, txtContent)
  }
)

test('wildcard handler falls back to not found when the raw url does not match the route prefix', async (t) => {
  t.plan(2)

  const fastify = Fastify()
  let wildcardHandler

  fastify.addHook('onRoute', (route) => {
    if (route.url === '/static/*') {
      wildcardHandler = route.handler
    }
  })

  fastify.register(fastifyStatic, {
    root: path.join(__dirname, '/static'),
    prefix: '/static'
  })

  t.after(() => fastify.close())

  await fastify.ready()
  t.assert.ok(wildcardHandler)

  let notFoundCalled = false
  await wildcardHandler({
    raw: { url: '/nested/static/index.css' },
    routeOptions: { url: '/static/*' }
  }, {
    callNotFound () {
      notFoundCalled = true
    }
  })

  t.assert.deepStrictEqual(notFoundCalled, true)
})

test('wildcard handler falls back to not found when a param segment is empty', async (t) => {
  t.plan(2)

  const fastify = Fastify()
  let wildcardHandler

  fastify.addHook('onRoute', (route) => {
    if (route.url === '/app/:version/*') {
      wildcardHandler = route.handler
    }
  })

  fastify.register(fastifyStatic, {
    root: path.join(__dirname, '/static'),
    prefix: '/app/:version'
  })

  t.after(() => fastify.close())

  await fastify.ready()
  t.assert.ok(wildcardHandler)

  let notFoundCalled = false
  await wildcardHandler({
    raw: { url: '/app//index.css' },
    routeOptions: { url: '/app/:version/*' }
  }, {
    callNotFound () {
      notFoundCalled = true
    }
  })

  t.assert.deepStrictEqual(notFoundCalled, true)
})

test('wildcard handler falls back to not found when the wildcard remainder is malformed', async (t) => {
  t.plan(2)

  const fastify = Fastify()
  let wildcardHandler

  fastify.addHook('onRoute', (route) => {
    if (route.url === '/app/:version/*') {
      wildcardHandler = route.handler
    }
  })

  fastify.register(fastifyStatic, {
    root: path.join(__dirname, '/static'),
    prefix: '/app/:version'
  })

  t.after(() => fastify.close())

  await fastify.ready()
  t.assert.ok(wildcardHandler)

  let notFoundCalled = false
  await wildcardHandler({
    raw: { url: '/app/1.2.3/%E0%A4%A' },
    routeOptions: { url: '/app/:version/*' }
  }, {
    callNotFound () {
      notFoundCalled = true
    }
  })

  t.assert.deepStrictEqual(notFoundCalled, true)
})

test('wildcard handler falls back to not found when a literal segment after a param does not match', async (t) => {
  t.plan(2)

  const fastify = Fastify()
  let wildcardHandler

  fastify.addHook('onRoute', (route) => {
    if (route.url === '/app/:version/public/*') {
      wildcardHandler = route.handler
    }
  })

  fastify.register(fastifyStatic, {
    root: path.join(__dirname, '/static'),
    prefix: '/app/:version/public'
  })

  t.after(() => fastify.close())

  await fastify.ready()
  t.assert.ok(wildcardHandler)

  let notFoundCalled = false
  await wildcardHandler({
    raw: { url: '/app/1.2.3/private/index.css' },
    routeOptions: { url: '/app/:version/public/*' }
  }, {
    callNotFound () {
      notFoundCalled = true
    }
  })

  t.assert.deepStrictEqual(notFoundCalled, true)
})

test('does not serve static files with encoded path separators', async (t) => {
  t.plan(4)

  const fastify = Fastify()

  t.after(() => fastify.close())

  fastify.all('/deep/*', async (_request, reply) => {
    reply.code(401).send('Unauthorized')
  })

  fastify.register(fastifyStatic, {
    root: path.join(__dirname, '/static')
  })

  const response = await fastify.inject({
    method: 'GET',
    url: '/deep/path/for/test/purpose/foo.html'
  })
  t.assert.deepStrictEqual(response.statusCode, 401)
  t.assert.deepStrictEqual(response.body, 'Unauthorized')

  const encodedPathResponse = await fastify.inject({
    method: 'GET',
    url: '/deep%2Fpath/for/test/purpose/foo.html'
  })
  t.assert.deepStrictEqual(encodedPathResponse.statusCode, 404)
  t.assert.deepStrictEqual(encodedPathResponse.json().message, 'Route GET:/deep%2Fpath/for/test/purpose/foo.html not found')
})

test('does not serve static files with dot-dot path segments', async (t) => {
  t.plan(8)

  const fastify = Fastify()

  t.after(() => fastify.close())

  fastify.all('/deep/*', async (_request, reply) => {
    reply.code(401).send('Unauthorized')
  })

  fastify.register(fastifyStatic, {
    root: path.join(__dirname, '/static')
  })

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  const response = await rawGet(fastify.server.address().port, '/deep/path/for/test/purpose/foo.html')
  t.assert.deepStrictEqual(response.statusCode, 401)
  t.assert.deepStrictEqual(response.body, 'Unauthorized')

  for (const requestPath of [
    '/foo/../deep/path/for/test/purpose/foo.html',
    '/foo/%2e%2e/deep/path/for/test/purpose/foo.html',
    '/foo/%2E%2E/deep/path/for/test/purpose/foo.html'
  ]) {
    const dotDotResponse = await rawGet(fastify.server.address().port, requestPath)
    t.assert.deepStrictEqual(dotDotResponse.statusCode, 403)
    t.assert.match(dotDotResponse.body, /Forbidden/u)
  }
})

test('does not serve static files with non-canonical path segments that bypass route guards', async (t) => {
  t.plan(12)

  const fastify = Fastify()

  t.after(() => fastify.close())

  // Same threat model as the parent advisory: a more-specific route guard
  // must not be skippable via paths that find-my-way leaves unnormalized
  // while @fastify/send would collapse them onto the guarded file.
  fastify.all('/deep/*', async (_request, reply) => {
    reply.code(401).send('Unauthorized')
  })

  fastify.register(fastifyStatic, {
    root: path.join(__dirname, '/static')
  })

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  const port = fastify.server.address().port
  const guarded = '/deep/path/for/test/purpose/foo.html'

  const response = await rawGet(port, guarded)
  t.assert.deepStrictEqual(response.statusCode, 401)
  t.assert.deepStrictEqual(response.body, 'Unauthorized')

  // These forms miss /deep/* in find-my-way and would previously fall through
  // to the static catch-all and serve the guarded file.
  for (const requestPath of [
    '//' + guarded.slice(1),
    '/.' + guarded,
    '/%2e' + guarded,
    '/%2E' + guarded,
    '/foo/.' + guarded
  ]) {
    const bypassResponse = await rawGet(port, requestPath)
    t.assert.deepStrictEqual(
      bypassResponse.statusCode,
      403,
      `expected 403 for ${requestPath}, got ${bypassResponse.statusCode}: ${bypassResponse.body}`
    )
    t.assert.match(bypassResponse.body, /Forbidden/u)
  }
})

test('rejects case-folded paths on a native case-insensitive filesystem', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fastify-static-case-fold-'))
  fs.mkdirSync(path.join(root, 'deep'), { recursive: true })
  fs.mkdirSync(path.join(root, 'private'), { recursive: true })
  fs.writeFileSync(path.join(root, 'deep', 'secret.txt'), 'route secret')
  fs.writeFileSync(path.join(root, 'private', 'secret.txt'), 'allowedPath secret')
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))

  if (!fs.existsSync(path.join(root, 'DEEP'))) {
    t.skip('requires a native case-insensitive filesystem')
    return
  }

  const allowedPathCalls = []
  const fastify = Fastify()
  t.after(() => fastify.close())

  fastify.all('/deep/*', async (_request, reply) => {
    reply.code(401).send('Unauthorized')
  })
  fastify.register(fastifyStatic, {
    root,
    allowedPath (pathname) {
      allowedPathCalls.push(pathname)
      return !pathname.startsWith('/private/')
    }
  })

  const guarded = await fastify.inject('/deep/secret.txt')
  t.assert.deepStrictEqual(guarded.statusCode, 401)

  const routeAlias = await fastify.inject('/DEEP/secret.txt')
  t.assert.deepStrictEqual(routeAlias.statusCode, 403)

  const denied = await fastify.inject('/private/secret.txt')
  t.assert.deepStrictEqual(denied.statusCode, 404)

  const allowedPathAlias = await fastify.inject('/PRIVATE/secret.txt')
  t.assert.deepStrictEqual(allowedPathAlias.statusCode, 403)
  t.assert.deepStrictEqual(allowedPathCalls, ['/private/secret.txt'])
})

test('serves distinct exact-case paths on a case-sensitive filesystem', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fastify-static-case-distinct-'))
  fs.mkdirSync(path.join(root, 'deep'), { recursive: true })
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))

  if (fs.existsSync(path.join(root, 'DEEP'))) {
    t.skip('requires a case-sensitive filesystem')
    return
  }

  fs.mkdirSync(path.join(root, 'DEEP'))
  fs.writeFileSync(path.join(root, 'deep', 'secret.txt'), 'lowercase')
  fs.writeFileSync(path.join(root, 'DEEP', 'secret.txt'), 'uppercase')

  const fastify = Fastify()
  t.after(() => fastify.close())
  fastify.register(fastifyStatic, { root })

  const lowercase = await fastify.inject('/deep/secret.txt')
  t.assert.deepStrictEqual(lowercase.statusCode, 200)
  t.assert.deepStrictEqual(lowercase.body, 'lowercase')

  const uppercase = await fastify.inject('/DEEP/secret.txt')
  t.assert.deepStrictEqual(uppercase.statusCode, 200)
  t.assert.deepStrictEqual(uppercase.body, 'uppercase')
})

test('rejects emulated filesystem case aliases', async (t) => {
  const realPromises = fs.promises
  const segmentAliases = new Map([
    ['DEEP', 'deep'],
    ['INDEX.CSS', 'index.css'],
    ['FOO.html', 'foo.html'],
    ['ALL-THREE.html.br', 'all-three.html.br'],
    ['GZIP-ONLY.html.gz', 'gzip-only.html.gz']
  ])
  const emulateCaseFold = (candidate) => {
    const parsed = path.parse(candidate)
    const segments = candidate.slice(parsed.root.length).split(path.sep)
    return path.join(parsed.root, ...segments.map(segment => segmentAliases.get(segment) ?? segment))
  }

  // This stat stub emulates only the case-folding lookup of a
  // case-insensitive filesystem. It is not a native platform reproduction.
  const fastifyStaticWithCaseFold = proxyquire('../', {
    'node:fs/promises': {
      stat: candidate => realPromises.stat(emulateCaseFold(candidate)),
      readdir: realPromises.readdir
    }
  })

  await t.test('intermediate and final aliases', async (t) => {
    let allowedPathCalls = 0
    const fastify = Fastify()
    t.after(() => fastify.close())
    fastify.all('/deep/*', async (_request, reply) => reply.code(401).send('Unauthorized'))
    fastify.register(fastifyStaticWithCaseFold, {
      root: path.join(__dirname, 'static'),
      allowedPath () {
        allowedPathCalls++
        return true
      }
    })

    const intermediate = await fastify.inject('/DEEP/path/for/test/purpose/foo.html')
    t.assert.deepStrictEqual(intermediate.statusCode, 403)

    const final = await fastify.inject('/INDEX.CSS')
    t.assert.deepStrictEqual(final.statusCode, 403)
    t.assert.deepStrictEqual(allowedPathCalls, 0)
  })

  await t.test('relative sendFile alias is rejected before its allowedPath call', async (t) => {
    let allowedPathCalls = 0
    const fastify = Fastify()
    t.after(() => fastify.close())
    fastify.register(fastifyStaticWithCaseFold, {
      root: path.join(__dirname, 'static'),
      serve: false,
      allowedPath () {
        allowedPathCalls++
        return true
      }
    })
    fastify.get('/send-file', (_request, reply) => reply.sendFile('INDEX.CSS'))

    const response = await fastify.inject('/send-file')
    t.assert.deepStrictEqual(response.statusCode, 403)
    t.assert.deepStrictEqual(allowedPathCalls, 0)
  })

  await t.test('relative download alias is rejected before its allowedPath call', async (t) => {
    const root = path.join(__dirname, 'static')
    let allowedPathCalls = 0
    const fastify = Fastify()
    t.after(() => fastify.close())
    fastify.register(fastifyStaticWithCaseFold, {
      root,
      serve: false,
      allowedPath () {
        allowedPathCalls++
        return true
      }
    })
    fastify.get('/download', (_request, reply) => reply.download('INDEX.CSS', { root }))

    const response = await fastify.inject('/download')
    t.assert.deepStrictEqual(response.statusCode, 403)
    t.assert.deepStrictEqual(allowedPathCalls, 0)
  })

  await t.test('extension fallback alias', async (t) => {
    const fastify = Fastify()
    t.after(() => fastify.close())
    fastify.register(fastifyStaticWithCaseFold, {
      root: path.join(__dirname, 'static'),
      extensions: ['html']
    })

    const response = await fastify.inject('/FOO')
    t.assert.deepStrictEqual(response.statusCode, 403)

    const missing = await fastify.inject('/NOT-THERE')
    t.assert.deepStrictEqual(missing.statusCode, 404)
  })

  await t.test('string extension fallback remains supported', async (t) => {
    const fastify = Fastify()
    t.after(() => fastify.close())
    fastify.register(fastifyStaticWithCaseFold, {
      root: path.join(__dirname, 'static'),
      extensions: 'html'
    })

    const response = await fastify.inject('/foo')
    t.assert.deepStrictEqual(response.statusCode, 200)
  })

  await t.test('exact base skips spelling validation for internally selected compressed siblings', async (t) => {
    const realPromises = fs.promises
    const fastifyStaticWithCompressedSiblingAlias = proxyquire('../', {
      'node:fs/promises': {
        stat: realPromises.stat,
        async readdir (parent) {
          const entries = await realPromises.readdir(parent)
          return entries.map(entry => entry === 'all-three.html.br' ? 'ALL-THREE.html.br' : entry)
        }
      }
    })
    const fastify = Fastify()
    t.after(() => fastify.close())
    fastify.register(fastifyStaticWithCompressedSiblingAlias, {
      root: path.join(__dirname, 'static-pre-compressed'),
      preCompressed: true
    })

    const response = await fastify.inject({
      url: '/all-three.html',
      headers: { 'accept-encoding': 'br' }
    })
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.headers['content-encoding'], 'br')
  })

  await t.test('pre-compressed alias and encoding fallback', async (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fastify-static-case-fold-compressed-'))
    // Keep the uncompressed siblings absent so native case-insensitive filesystems
    // exercise the same pre-compressed fallback path as the case-folding stub.
    fs.writeFileSync(path.join(root, 'all-three.html.br'), 'brotli')
    fs.writeFileSync(path.join(root, 'gzip-only.html.gz'), 'gzip')
    t.after(() => fs.rmSync(root, { recursive: true, force: true }))

    let allowedPathCalls = 0
    const fastify = Fastify()
    t.after(() => fastify.close())
    fastify.register(fastifyStaticWithCaseFold, {
      root,
      preCompressed: true,
      allowedPath () {
        allowedPathCalls++
        return true
      }
    })

    const response = await fastify.inject({
      url: '/ALL-THREE.html',
      headers: { 'accept-encoding': 'br' }
    })
    t.assert.deepStrictEqual(response.statusCode, 403)
    t.assert.deepStrictEqual(allowedPathCalls, 0)

    const fallback = await fastify.inject({
      url: '/GZIP-ONLY.html',
      headers: { 'accept-encoding': 'br, gzip' }
    })
    t.assert.deepStrictEqual(fallback.statusCode, 403)
    t.assert.deepStrictEqual(allowedPathCalls, 1)
  })

  await t.test('multi-root fallback validates the root that resolves the alias', async (t) => {
    let allowedPathCalls = 0
    const fastify = Fastify()
    t.after(() => fastify.close())
    fastify.register(fastifyStaticWithCaseFold, {
      root: [path.join(__dirname, 'static2'), path.join(__dirname, 'static')],
      allowedPath () {
        allowedPathCalls++
        return true
      }
    })

    const response = await fastify.inject('/DEEP/path/for/test/purpose/foo.html')
    t.assert.deepStrictEqual(response.statusCode, 403)
    t.assert.deepStrictEqual(allowedPathCalls, 1)
  })
})

test('extension fallback skips exact-spelled directories', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fastify-static-extensions-'))
  fs.mkdirSync(path.join(root, 'asset.one'))
  fs.writeFileSync(path.join(root, 'asset.two'), 'fallback file')
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))

  const fastify = Fastify()
  t.after(() => fastify.close())
  fastify.register(fastifyStatic, {
    root,
    extensions: ['one', 'two']
  })

  const response = await fastify.inject('/asset')
  t.assert.deepStrictEqual(response.statusCode, 200)
  t.assert.deepStrictEqual(response.body, 'fallback file')
})

test('extension spelling verification handles candidate status races', async (t) => {
  const root = path.join(__dirname, 'static')

  function pluginWithExtensionStatError (code) {
    return proxyquire('../', {
      'node:fs/promises': {
        async stat (candidate) {
          if (candidate === path.join(root, 'foo.html')) {
            const error = new Error('extension status failed')
            error.code = code
            throw error
          }
          return fs.promises.stat(candidate)
        },
        readdir: fs.promises.readdir
      }
    })
  }

  await t.test('a disappeared candidate is left for send to resolve', async (t) => {
    const fastify = Fastify()
    t.after(() => fastify.close())
    fastify.register(pluginWithExtensionStatError('ENOENT'), {
      root,
      extensions: ['html']
    })

    const response = await fastify.inject('/foo')
    t.assert.deepStrictEqual(response.statusCode, 200)
  })

  await t.test('an unverifiable candidate fails closed', async (t) => {
    const fastify = Fastify()
    t.after(() => fastify.close())
    fastify.register(pluginWithExtensionStatError('EACCES'), {
      root,
      extensions: ['html']
    })

    const response = await fastify.inject('/foo')
    t.assert.deepStrictEqual(response.statusCode, 403)
  })
})

test('a missing static root remains not found during spelling validation', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fastify-static-missing-root-'))
  fs.rmSync(root, { recursive: true, force: true })

  const fastify = Fastify()
  t.after(() => fastify.close())
  fastify.register(fastifyStatic, {
    root,
    suppressWarning: true
  })

  const response = await fastify.inject('/index.css')
  t.assert.deepStrictEqual(response.statusCode, 404)
})

test('fails closed when candidate filesystem status cannot be read', async (t) => {
  const root = path.join(__dirname, 'static')
  let allowedPathCalls = 0
  const fastifyStaticWithStatFailure = proxyquire('../', {
    'node:fs/promises': {
      async stat () {
        const error = new Error('file status failed')
        error.code = 'EACCES'
        throw error
      },
      async readdir (parent) {
        const entries = await fs.promises.readdir(parent)
        return entries.filter(entry => entry !== 'index.css')
      }
    }
  })

  const fastify = Fastify()
  t.after(() => fastify.close())
  fastify.register(fastifyStaticWithStatFailure, {
    root,
    allowedPath () {
      allowedPathCalls++
      return true
    }
  })

  const response = await fastify.inject('/index.css')
  t.assert.deepStrictEqual(response.statusCode, 403)
  t.assert.deepStrictEqual(allowedPathCalls, 0)
})

test('fails closed when exact filesystem spelling cannot be verified', async (t) => {
  const root = path.join(__dirname, 'static')
  let allowedPathCalls = 0
  const fastifyStaticWithReadFailure = proxyquire('../', {
    'node:fs/promises': {
      async readdir (parent) {
        if (parent === root) {
          const error = new Error('directory read failed')
          error.code = 'EACCES'
          throw error
        }
        return fs.promises.readdir(parent)
      },
      stat: fs.promises.stat
    }
  })

  const fastify = Fastify()
  t.after(() => fastify.close())
  fastify.register(fastifyStaticWithReadFailure, {
    root,
    allowedPath () {
      allowedPathCalls++
      return true
    }
  })

  const response = await fastify.inject('/index.css')
  t.assert.deepStrictEqual(response.statusCode, 403)
  t.assert.deepStrictEqual(allowedPathCalls, 0)
})

test('allowedPath validates a POSIX-style absolute sendFile path without a configured root on Windows', {
  skip: process.platform !== 'win32'
}, async (t) => {
  let allowedPathCalls = 0
  const fastify = Fastify()
  t.after(() => fastify.close())
  fastify.register(fastifyStatic, {
    serve: false,
    allowedPath () {
      allowedPathCalls++
      return true
    }
  })
  fastify.get('/send-file', (_request, reply) => reply.sendFile('/not-found.css'))

  const response = await fastify.inject('/send-file')
  t.assert.deepStrictEqual(response.statusCode, 404)
  t.assert.deepStrictEqual(allowedPathCalls, 1)
})

test('allowedPath preserves an absolute sendFile path without a configured root', async (t) => {
  let allowedPathCalls = 0
  const fastify = Fastify()
  t.after(() => fastify.close())
  fastify.register(fastifyStatic, {
    serve: false,
    allowedPath () {
      allowedPathCalls++
      return true
    }
  })
  fastify.get('/send-file', (_request, reply) => {
    reply.sendFile(path.join(__dirname, 'static', 'index.css'))
  })

  const response = await fastify.inject('/send-file')
  t.assert.deepStrictEqual(response.statusCode, 200)
  t.assert.deepStrictEqual(allowedPathCalls, 1)
})

test('skips spelling validation outside route-guard and allowedPath boundaries', async (t) => {
  const fastifyStaticWithUnexpectedValidation = proxyquire('../', {
    'node:fs/promises': {
      async readdir () {
        throw new Error('path spelling validation should not run')
      },
      async stat () {
        throw new Error('path spelling validation should not run')
      }
    }
  })

  await t.test('wildcard false fixed routes', async (t) => {
    const fastify = Fastify()
    t.after(() => fastify.close())
    fastify.register(fastifyStaticWithUnexpectedValidation, {
      root: path.join(__dirname, 'static'),
      wildcard: false
    })

    const response = await fastify.inject('/index.css')
    t.assert.deepStrictEqual(response.statusCode, 200)
  })

  await t.test('sendFile without allowedPath', async (t) => {
    const fastify = Fastify()
    t.after(() => fastify.close())
    fastify.register(fastifyStaticWithUnexpectedValidation, {
      root: path.join(__dirname, 'static'),
      serve: false
    })
    fastify.get('/send-file', (_request, reply) => reply.sendFile('index.css'))

    const response = await fastify.inject('/send-file')
    t.assert.deepStrictEqual(response.statusCode, 200)
  })
})

test('serves an exact-spelled symbolic-link path with wildcard routing', async (t) => {
  const fastify = Fastify()
  t.after(() => fastify.close())
  fastify.register(fastifyStatic, {
    root: path.join(__dirname, 'static-symbolic-link')
  })

  const response = await fastify.inject('/dir/symlink/subdir/subdir/index.html')
  t.assert.deepStrictEqual(response.statusCode, 200)
})

test('does not serve static files with backslash separators that bypass route guards on Windows', async (t) => {
  t.plan(8)

  const fastify = Fastify()

  t.after(() => fastify.close())

  // On Windows "\" is a separator for @fastify/send but not for posix.normalize
  // or find-my-way, so a "\" path can skip the /deep/* guard and still be served.
  fastify.all('/deep/*', async (_request, reply) => {
    reply.code(401).send('Unauthorized')
  })

  fastify.register(fastifyStatic, {
    root: path.join(__dirname, '/static')
  })

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  const port = fastify.server.address().port
  const guarded = '/deep/path/for/test/purpose/foo.html'
  const backslashed = guarded.replace(/\//g, '\\')

  const response = await rawGet(port, guarded)
  t.assert.deepStrictEqual(response.statusCode, 401)
  t.assert.deepStrictEqual(response.body, 'Unauthorized')

  for (const requestPath of [
    '/.' + backslashed,
    '/%2e%5cdeep%5cpath%5cfor%5ctest%5cpurpose%5cfoo.html',
    '/foo' + backslashed
  ]) {
    const bypassResponse = await rawGet(port, requestPath)
    t.assert.deepStrictEqual(
      bypassResponse.statusCode,
      403,
      `expected 403 for ${requestPath}, got ${bypassResponse.statusCode}: ${bypassResponse.body}`
    )
    t.assert.match(bypassResponse.body, /Forbidden/u)
  }
})

test('does not serve static files with trailing dot segments that bypass exact route guards', async (t) => {
  t.plan(10)

  const fastify = Fastify()

  t.after(() => fastify.close())

  // Exact-path guards are a different route key from "/file/." in find-my-way.
  // Trailing "/." / "/%2e" must not fall through to static and serve the file.
  const guarded = '/deep/path/for/test/purpose/foo.html'
  fastify.all(guarded, async (_request, reply) => {
    reply.code(401).send('Unauthorized')
  })

  fastify.register(fastifyStatic, {
    root: path.join(__dirname, '/static')
  })

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  const port = fastify.server.address().port

  const response = await rawGet(port, guarded)
  t.assert.deepStrictEqual(response.statusCode, 401)
  t.assert.deepStrictEqual(response.body, 'Unauthorized')

  for (const requestPath of [
    guarded + '/.',
    guarded + '/%2e',
    guarded + '/%2E',
    guarded + '/./'
  ]) {
    const bypassResponse = await rawGet(port, requestPath)
    t.assert.deepStrictEqual(
      bypassResponse.statusCode,
      403,
      `expected 403 for ${requestPath}, got ${bypassResponse.statusCode}: ${bypassResponse.body}`
    )
    t.assert.match(bypassResponse.body, /Forbidden/u)
  }
})

test('rejects non-canonical pathnames for ordinary static requests', async (t) => {
  t.plan(19)

  const fastify = Fastify()

  t.after(() => fastify.close())

  fastify.register(fastifyStatic, {
    root: path.join(__dirname, '/static')
  })

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  const port = fastify.server.address().port

  const ok = await rawGet(port, '/index.css')
  t.assert.deepStrictEqual(ok.statusCode, 200)

  for (const requestPath of [
    '//index.css',
    '/./index.css',
    '/%2e/index.css',
    '/foo/../index.css',
    '/deep//path/for/test/purpose/foo.html',
    '/deep/./path/for/test/purpose/foo.html',
    '/index.css/.',
    '/index.css/%2e',
    '/deep/path/for/test/.'
  ]) {
    const response = await rawGet(port, requestPath)
    t.assert.deepStrictEqual(
      response.statusCode,
      403,
      `expected 403 for ${requestPath}, got ${response.statusCode}`
    )
    t.assert.match(response.body, /Forbidden/u)
  }
})

test('does not serve static files when dot-dot path segments are consumed by a route param', async (t) => {
  t.plan(8)

  const fastify = Fastify()

  t.after(() => fastify.close())

  fastify.all('/deep/*', async (_request, reply) => {
    reply.code(401).send('Unauthorized')
  })

  fastify.register(fastifyStatic, {
    root: path.join(__dirname, '/static'),
    prefix: '/app/:version',
    decorateReply: false
  })

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  const response = await rawGet(fastify.server.address().port, '/deep/path/for/test/purpose/foo.html')
  t.assert.deepStrictEqual(response.statusCode, 401)
  t.assert.deepStrictEqual(response.body, 'Unauthorized')

  for (const requestPath of [
    '/app/../deep/path/for/test/purpose/foo.html',
    '/app/%2e%2e/deep/path/for/test/purpose/foo.html',
    '/app/%2E%2E/deep/path/for/test/purpose/foo.html'
  ]) {
    const dotDotResponse = await rawGet(fastify.server.address().port, requestPath)
    t.assert.deepStrictEqual(dotDotResponse.statusCode, 403)
    t.assert.match(dotDotResponse.body, /Forbidden/u)
  }
})

test('sendFile rejects non-leading dot-dot path segments', async (t) => {
  t.plan(2)

  const fastify = Fastify()

  t.after(() => fastify.close())

  fastify.register(fastifyStatic, {
    root: path.join(__dirname, '/static')
  })

  fastify.get('/dot-dot', (_request, reply) => {
    reply.sendFile('foo/../index.html')
  })

  const response = await fastify.inject({
    method: 'GET',
    url: '/dot-dot'
  })

  t.assert.deepStrictEqual(response.statusCode, 403)
  t.assert.match(response.body, /Forbidden/u)
})

test('sendFile rejects non-canonical path segments', async (t) => {
  t.plan(6)

  const fastify = Fastify()

  t.after(() => fastify.close())

  fastify.register(fastifyStatic, {
    root: path.join(__dirname, '/static')
  })

  fastify.get('/dot-segment', (_request, reply) => {
    reply.sendFile('foo/./index.html')
  })

  fastify.get('/double-slash', (_request, reply) => {
    reply.sendFile('foo//index.html')
  })

  fastify.get('/trailing-dot', (_request, reply) => {
    reply.sendFile('deep/path/for/test/purpose/foo.html/.')
  })

  for (const url of ['/dot-segment', '/double-slash', '/trailing-dot']) {
    const response = await fastify.inject({
      method: 'GET',
      url
    })

    t.assert.deepStrictEqual(response.statusCode, 403)
    t.assert.match(response.body, /Forbidden/u)
  }
})

test('serves wildcard files when registered in an encapsulated context', async (t) => {
  t.plan(3)

  const fastify = Fastify()

  t.after(() => fastify.close())

  fastify.register(async function (childContext) {
    childContext.register(fastifyStatic, {
      root: path.join(__dirname, '/static'),
      prefix: '/public',
      decorateReply: false
    })
  }, { prefix: '/nested' })

  const response = await fastify.inject({
    method: 'GET',
    url: '/nested/public/index.css'
  })

  t.assert.deepStrictEqual(response.statusCode, 200)
  t.assert.deepStrictEqual(response.headers['content-type'], 'text/css; charset=utf-8')
  t.assert.deepStrictEqual(response.body, fs.readFileSync(path.join(__dirname, '/static/index.css'), 'utf8'))
})

test('serves wildcard files when prefix contains a route param', async (t) => {
  t.plan(3)

  const fastify = Fastify()

  t.after(() => fastify.close())

  fastify.register(fastifyStatic, {
    root: path.join(__dirname, '/static'),
    prefix: '/app/:version',
    decorateReply: false
  })

  const response = await fastify.inject({
    method: 'GET',
    url: '/app/1.2.3/index.css'
  })

  t.assert.deepStrictEqual(response.statusCode, 200)
  t.assert.deepStrictEqual(response.headers['content-type'], 'text/css; charset=utf-8')
  t.assert.deepStrictEqual(response.body, fs.readFileSync(path.join(__dirname, '/static/index.css'), 'utf8'))
})

test('serves wildcard index files when a param prefix uses prefixAvoidTrailingSlash', async (t) => {
  t.plan(3)

  const fastify = Fastify()

  t.after(() => fastify.close())

  fastify.register(fastifyStatic, {
    root: path.join(__dirname, '/static'),
    prefix: '/app/:version',
    prefixAvoidTrailingSlash: true,
    decorateReply: false
  })

  const response = await fastify.inject({
    method: 'GET',
    url: '/app/1.2.3'
  })

  t.assert.deepStrictEqual(response.statusCode, 200)
  t.assert.deepStrictEqual(response.headers['content-type'], 'text/html; charset=utf-8')
  t.assert.deepStrictEqual(response.body, fs.readFileSync(path.join(__dirname, '/static/index.html'), 'utf8'))
})

test('content-length in head route should not return zero when using wildcard', async t => {
  t.plan(5)

  const pluginOptions = {
    root: path.join(__dirname, '/static')
  }
  const fastify = Fastify()

  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  const file = fs.readFileSync(path.join(__dirname, '/static/index.html'))
  const contentLength = Buffer.byteLength(file).toString()

  const response = await fetch('http://localhost:' + fastify.server.address().port + '/index.html', { method: 'HEAD' })
  t.assert.ok(response.ok)
  t.assert.deepStrictEqual(response.status, 200)
  t.assert.deepStrictEqual(response.headers.get('content-type'), 'text/html; charset=utf-8')
  t.assert.deepStrictEqual(response.headers.get('content-length'), contentLength)
  t.assert.deepStrictEqual(await response.text(), '')
})

test('respect the .code when using with sendFile', async t => {
  t.plan(5)

  const pluginOptions = {
    root: path.join(__dirname, '/static')
  }
  const fastify = Fastify()

  fastify.register(fastifyStatic, pluginOptions)

  fastify.get('/custom', (_, reply) => {
    return reply.code(404).type('text/html').sendFile('foo.html')
  })

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  const file = fs.readFileSync(path.join(__dirname, '/static/foo.html'))
  const contentLength = Buffer.byteLength(file).toString()

  const response = await fetch('http://localhost:' + fastify.server.address().port + '/custom', { method: 'HEAD' })
  t.assert.ok(!response.ok)
  t.assert.deepStrictEqual(response.status, 404)
  t.assert.deepStrictEqual(response.headers.get('content-type'), 'text/html; charset=utf-8')
  t.assert.deepStrictEqual(response.headers.get('content-length'), contentLength)
  t.assert.deepStrictEqual(await response.text(), '')
})

test('respect the .type when using with sendFile with contentType disabled', async t => {
  t.plan(5)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    contentType: false
  }
  const fastify = Fastify()

  fastify.register(fastifyStatic, pluginOptions)

  fastify.get('/custom', (_, reply) => {
    return reply.type('text/html; charset=windows-1252').sendFile('foo.html')
  })

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  const file = fs.readFileSync(path.join(__dirname, '/static/foo.html'))
  const contentLength = Buffer.byteLength(file).toString()

  const response = await fetch('http://localhost:' + fastify.server.address().port + '/custom')
  t.assert.ok(response.ok)
  t.assert.deepStrictEqual(response.status, 200)
  t.assert.deepStrictEqual(response.headers.get('content-type'), 'text/html; charset=windows-1252')
  t.assert.deepStrictEqual(response.headers.get('content-length'), contentLength)
  t.assert.deepStrictEqual(await response.text(), fooContent)
})

test('register /static/ with custom log level', async t => {
  t.plan(9)

  const pluginOptions = {
    root: path.join(__dirname, '/static'),
    prefix: '/static/',
    logLevel: 'warn'
  }
  const fastify = Fastify({
    logger: {
      stream: {
        write: (logLine) => {
          if (logLine.includes('"msg":"incoming request"')) {
            console.warn(logLine)
            throw new Error('Should never reach this point since log level is set at WARN!! Unexpected log line: ' + logLine)
          }
        },
      },
    },
  })
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })
  fastify.server.unref()

  await t.test('/static/index.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/static/index.html', async t => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)
    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html', { method: 'HEAD' })
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), '')
    genericResponseChecks(t, response)
  })

  await t.test('/static/index.css', async (t) => {
    t.plan(2 + GENERIC_RESPONSE_CHECK_COUNT)
    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.css')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    genericResponseChecks(t, response)
  })

  await t.test('/static/', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)
    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/')

    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/static/deep/path/for/test/purpose/foo.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)
    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/deep/path/for/test/purpose/foo.html')

    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), deepContent)
    genericResponseChecks(t, response)
  })
  await t.test('/static/deep/path/for/test/', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)
    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/deep/path/for/test/')

    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), innerIndex)
    genericResponseChecks(t, response)
  })

  await t.test('/static/this/path/for/test', async (t) => {
    t.plan(2 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)
    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/this/path/for/test')

    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    genericErrorResponseChecks(t, response)
  })

  await t.test('/static/this/path/doesnt/exist.html', async (t) => {
    t.plan(2 + GENERIC_ERROR_RESPONSE_CHECK_COUNT)
    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/this/path/doesnt/exist.html')

    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    genericErrorResponseChecks(t, response)
  })

  await t.test('304', async t => {
    t.plan(5 + GENERIC_RESPONSE_CHECK_COUNT)
    const response = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html')

    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)

    const response2 = await fetch('http://localhost:' + fastify.server.address().port + '/static/index.html', {
      headers: {
        'if-none-match': response.headers.get('etag')
      },
      cache: 'no-cache'
    })
    t.assert.ok(!response2.ok)
    t.assert.deepStrictEqual(response2.status, 304)
  })
})

test('register with wildcard false and globIgnore', async t => {
  t.plan(5)

  const indexContent = fs
    .readFileSync('./test/static-filtered/index.html')
    .toString('utf8')

  const deepContent = fs
    .readFileSync('./test/static-filtered/deep/path/to/baz.html')
    .toString('utf8')

  const pluginOptions = {
    root: path.join(__dirname, '/static-filtered'),
    wildcard: false,
    globIgnore: ['**/*.private']
  }
  const fastify = Fastify()
  fastify.register(fastifyStatic, pluginOptions)

  t.after(() => fastify.close())

  await fastify.listen({ port: 0 })

  fastify.server.unref()

  await t.test('/index.html', async t => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/index.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/bar.private', async t => {
    t.plan(2)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/bar.private')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    await response.text()
  })

  await t.test('/', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port)
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), indexContent)
    genericResponseChecks(t, response)
  })

  await t.test('/deep/path/to/baz.html', async (t) => {
    t.plan(3 + GENERIC_RESPONSE_CHECK_COUNT)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/deep/path/to/baz.html')
    t.assert.ok(response.ok)
    t.assert.deepStrictEqual(response.status, 200)
    t.assert.deepStrictEqual(await response.text(), deepContent)
    genericResponseChecks(t, response)
  })

  await t.test('/deep/path/to/baz.private', async (t) => {
    t.plan(2)

    const response = await fetch('http://localhost:' + fastify.server.address().port + '/deep/path/to/baz.private')
    t.assert.ok(!response.ok)
    t.assert.deepStrictEqual(response.status, 404)
    await response.text()
  })
})

test('serves files with # or ? in their names', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fastify-static-reserved-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const files = { 'a#b.txt': '/a%23b.txt', '100%#.txt': '/100%25%23.txt' }
  // `?` is not allowed in Windows file names
  if (process.platform !== 'win32') {
    files['a?b.txt'] = '/a%3Fb.txt'
  }
  for (const name of Object.keys(files)) {
    fs.writeFileSync(path.join(root, name), name)
  }
  fs.writeFileSync(path.join(root, 'a%23b.txt'), 'literal')

  const fastify = Fastify()
  t.after(() => fastify.close())
  fastify.register(fastifyStatic, { root, prefix: '/public' })

  for (const [name, urlPath] of Object.entries(files)) {
    const response = await fastify.inject('/public' + urlPath)
    t.assert.deepStrictEqual(response.statusCode, 200)
    t.assert.deepStrictEqual(response.body, name)
  }

  // `%25` still decodes to a literal `%`, and only once
  const literal = await fastify.inject('/public/a%2523b.txt')
  t.assert.deepStrictEqual(literal.statusCode, 200)
  t.assert.deepStrictEqual(literal.body, 'literal')
})
