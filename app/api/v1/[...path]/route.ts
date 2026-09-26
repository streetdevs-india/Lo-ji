import { NextRequest } from 'next/server';
import { dispatchApi } from '@/lib/server/api/dispatch';

type RouteCtx = { params: Promise<{ path: string[] }> };

async function handle(req: NextRequest, ctx: RouteCtx) {
  const { path } = await ctx.params;
  return dispatchApi(req, { params: path ?? [] });
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
