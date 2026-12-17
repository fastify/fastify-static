import { FastifyPluginAsync, FastifyReply, FastifyRequest, RouteOptions } from 'fastify'
import { Stats } from 'node:fs'

declare module 'fastify' {
  interface FastifyReply {
    sendFile(filename: string, rootPath?: string): FastifyReply;
    sendFile(filename: string, options?: fastifyStatic.SendOptions): FastifyReply;
    sendFile(filename: string, rootPath?: string, options?: fastifyStatic.SendOptions): FastifyReply;
    download(filepath: string, options?: fastifyStatic.SendOptions): FastifyReply;
    download(filepath: string, filename?: string): FastifyReply;
    download(filepath: string, filename?: string, options?: fastifyStatic.SendOptions): FastifyReply;
  }
}

type FastifyStaticPlugin = FastifyPluginAsync<NonNullable<fastifyStatic.FastifyStaticOptions>>

declare namespace fastifyStatic {
  export interface ExtendedInformation {
    fileCount: number;
    totalFileCount: number;
    folderCount: number;
    totalFolderCount: number;
    totalSize: number;
    lastModified: number;
  }

  export interface ListDir {
    href: string;
    name: string;
    stats: Stats;
    extendedInfo?: ExtendedInformation;
  }

  export interface ListFile {
    href: string;
    name: string;
    stats: Stats;
  }

  export interface ListRender {
    (dirs: ListDir[], files: ListFile[]): string;
  }

  export interface ListJsonRender {
    (dirs: ListDir[], files: ListFile[]): unknown;
  }

  export interface ListOptions {
    names?: string[];
    extendedFolderInfo?: boolean;
    jsonFormat?: 'names' | 'extended';
    renderJson?: ListJsonRender;
  }

  export interface ListOptionsJsonFormat extends ListOptions {
    format: 'json';
    // Required when the URL parameter `format=html` exists
    render?: ListRender;
    renderJson?: ListJsonRender;
  }

  export interface ListOptionsHtmlFormat extends ListOptions {
    format: 'html';
    render: ListRender;
    renderJson?: ListJsonRender;
  }

  // Passed on to `send`
  export interface SendOptions {
    acceptRanges?: boolean;
    contentType?: boolean;
    cacheControl?: boolean;
    dotfiles?: 'allow' | 'deny' | 'ignore';
    etag?: boolean;
    extensions?: string[];
    immutable?: boolean;
    index?: string[] | string | false;
    lastModified?: boolean;
    maxAge?: string | number;
    onFile?: (path: string, stat: Stats) => void | Promise<void>;
    serveDotFiles?: boolean;
  }

  type Root = string | string[] | URL | URL[]

  type RootOptions =
    | {
      serve: true;
      root: Root;
    }
    | {
      serve?: false;
      root?: Root;
    }

  export type FastifyStaticOptions = SendOptions &
    RootOptions &
    Omit<import('fastify').RegisterOptions, 'logLevel'> & {
      // Added by this plugin
      prefix?: string;
      prefixAvoidTrailingSlash?: boolean;
      decorateReply?: boolean;
      schemaHide?: boolean;
      setHeaders?: (reply: FastifyReply, path: string, stat: Stats) => void;
      redirect?: boolean;
      wildcard?: boolean;
      globPattern?: string;
      globIgnore?: string[];
      list?: boolean | ListOptionsJsonFormat | ListOptionsHtmlFormat;
      allowedPath?: (
        pathName: string,
        root: string | undefined,
        request: FastifyRequest
      ) => boolean;
      /**
       * @description
       * Opt-in to looking for pre-compressed files
       */
      preCompressed?: boolean;
      suppressWarning?: boolean;

      // Passed on to `send`
      acceptRanges?: boolean;
      contentType?: boolean;
      cacheControl?: boolean;
      dotfiles?: 'allow' | 'deny' | 'ignore';
      etag?: boolean;
      extensions?: string[];
      immutable?: boolean;
      index?: string[] | string | false;
      lastModified?: boolean;
      maxAge?: string | number;
      constraints?: RouteOptions['constraints'];
      logLevel?: NonNullable<RouteOptions['logLevel']>;
    }

  export const fastifyStatic: FastifyStaticPlugin

  export { fastifyStatic as default }
}

declare function fastifyStatic (...params: Parameters<FastifyStaticPlugin>): ReturnType<FastifyStaticPlugin>

export = fastifyStatic
